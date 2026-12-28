import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { decryptToken } from "@/lib/crypto";
import { extractLeads, getInsightsPorIdade } from "@/lib/meta-api";
import { todasAsLinhas } from "@/lib/gideon/leitura/tipos";
import { chaveCampanha, montarCrm, montarCriativos, type EtapaRel, type LeadRel, type MovRel, type ResultadoLead } from "@/lib/performance-report";
import type { CrmRelatorio, EstrategiaRelatorio, PipelineOpcao, VersaoRelatorio } from "@/types/performance-report";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const erro = (mensagem: string, status: number) => NextResponse.json({ error: mensagem }, { status });
const dataValida = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const listaDeIds = (v: unknown): string[] => (Array.isArray(v) ? Array.from(new Set(v.filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)))) : []);

interface Campanha { id: string; name: string; external_id: string | null; platform_account_id: string }
interface LeadBruto extends LeadRel { campaign_name: string | null; created_at: string; is_pipeline_copy: boolean | null }

async function emLotes<T, R>(itens: T[], buscar: (lote: T[]) => Promise<R[]>, tamanho = 100): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < itens.length; i += tamanho) out.push(...await buscar(itens.slice(i, i + tamanho)));
  return out;
}

/**
 * Leads das pipelines que vieram das campanhas escolhidas, pela data de entrada (horário de Brasília).
 * 1º pelo nome da campanha gravado no lead; o que sobrar, pelo UTM do site/formulário
 * ou pelo anúncio do aviso da Meta (cobre campanha renomeada depois).
 */
async function leadsDasCampanhas(db: SupabaseClient, dono: string, pipelineIds: string[], campanhas: Campanha[], since: string, until: string): Promise<LeadRel[]> {
  if (!pipelineIds.length) return [];
  const de = new Date(`${since}T00:00:00-03:00`).getTime();
  const ate = new Date(`${until}T00:00:00-03:00`).getTime() + 86_400_000;
  const noPeriodo = (iso: string) => { const t = new Date(iso).getTime(); return t >= de && t < ate; };
  const brutos = await todasAsLinhas<LeadBruto>(d => d.from("leads")
    .select("id,canonical_lead_id,is_pipeline_copy,pipeline_id,stage_id,campaign_name,ad_name,deal_value,created_at")
    .eq("user_id", dono).in("pipeline_id", pipelineIds).gte("created_at", new Date(de).toISOString()).order("created_at").order("id"), db);

  // A cópia nasce depois do lead: vale a data de entrada do original.
  const canonico = (l: LeadBruto) => l.canonical_lead_id || l.id;
  const copias = Array.from(new Set(brutos.filter(l => l.is_pipeline_copy).map(canonico)));
  const originais = new Map((await emLotes(copias, async lote => {
    const { data, error } = await db.from("leads").select("id,created_at").eq("user_id", dono).in("id", lote);
    if (error) throw new Error(error.message);
    return (data ?? []) as Array<{ id: string; created_at: string }>;
  })).map(l => [l.id, l.created_at]));
  const candidatos = brutos.filter(l => noPeriodo(l.is_pipeline_copy ? originais.get(canonico(l)) ?? l.created_at : l.created_at));

  const nomes = new Set(campanhas.map(c => chaveCampanha(c.name)));
  const achados = candidatos.filter(l => l.campaign_name && nomes.has(chaveCampanha(l.campaign_name)));
  const vistos = new Set(achados.map(l => l.id));
  const resto = candidatos.filter(l => !vistos.has(l.id));
  if (resto.length) {
    const origem = new Map((await emLotes(Array.from(new Set(resto.map(canonico))), async lote => {
      const { data, error } = await db.from("gideon_lead_origem").select("lead_id,campanha,meta_ad_id").eq("owner_id", dono).in("lead_id", lote);
      if (error) throw new Error(error.message);
      return (data ?? []) as Array<{ lead_id: string; campanha: string | null; meta_ad_id: string | null }>;
    })).map(o => [o.lead_id, o]));
    const adIds = Array.from(new Set(Array.from(origem.values()).map(o => o.meta_ad_id).filter((x): x is string => Boolean(x))));
    const idsCampanha = new Set(campanhas.map(c => c.id));
    const anuncios = new Set((await emLotes(adIds, async lote => {
      const { data, error } = await db.from("meta_ads").select("external_id,campaign_id").eq("user_id", dono).in("external_id", lote);
      if (error) throw new Error(error.message);
      return (data ?? []) as Array<{ external_id: string; campaign_id: string | null }>;
    })).filter(a => a.campaign_id && idsCampanha.has(a.campaign_id)).map(a => a.external_id));
    for (const l of resto) {
      const o = origem.get(canonico(l));
      if (o && ((o.campanha && nomes.has(chaveCampanha(o.campanha))) || (o.meta_ad_id && anuncios.has(o.meta_ad_id)))) achados.push(l);
    }
  }
  return achados;
}

async function idades(db: SupabaseClient, dono: string, campanhas: Campanha[], since: string, until: string): Promise<EstrategiaRelatorio["idades"]> {
  const contas = Array.from(new Set(campanhas.map(c => c.platform_account_id)));
  const soma = new Map<string, { investimento: number; leads: number }>();
  for (const id of contas) {
    const externas = campanhas.filter(c => c.platform_account_id === id && c.external_id).map(c => c.external_id!);
    if (!externas.length) continue;
    const [{ data: conta }, { data: token }] = await Promise.all([
      db.from("ad_platform_accounts").select("account_id").eq("id", id).eq("user_id", dono).maybeSingle(),
      db.from("meta_tokens").select("encrypted_token").eq("platform_account_id", id).eq("user_id", dono).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (!conta?.account_id || !token?.encrypted_token) throw new Error("conta sem conexão com a Meta");
    for (const r of await getInsightsPorIdade(String(conta.account_id), decryptToken(String(token.encrypted_token)), since, until, externas)) {
      const v = soma.get(r.age) ?? { investimento: 0, leads: 0 };
      v.investimento += Number(r.spend) || 0; v.leads += extractLeads(r.actions);
      soma.set(r.age, v);
    }
  }
  return Array.from(soma.entries()).filter(([, v]) => v.investimento > 0).sort((a, b) => a[0].localeCompare(b[0])).map(([faixa, v]) => ({ faixa, ...v }));
}

// POST /api/trafego/report/completo
// acao "opcoes": pipelines ativas com quantos leads vieram das campanhas no período.
// acao "relatorio": CRM cruzado e, na versão Genesy, criativos, dias e idades.
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { acao?: "opcoes" | "relatorio"; versao?: VersaoRelatorio; campaignIds?: unknown; pipelineIds?: unknown; since?: unknown; until?: unknown } | null;
  const campaignIds = listaDeIds(body?.campaignIds);
  const since = body?.since, until = body?.until;
  if (!body || !campaignIds.length || campaignIds.length > 500 || !dataValida(since) || !dataValida(until)) return erro("Selecione as campanhas e o período", 400);
  const dias = (Date.parse(`${until}T12:00:00Z`) - Date.parse(`${since}T12:00:00Z`)) / 86_400_000;
  if (dias < 0 || dias > 366) return erro("Selecione um período de até 12 meses", 400);

  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return erro("Não autenticado", 401);

  try {
    const campanhas = await emLotes(campaignIds, async lote => {
      const { data, error } = await supabase.from("campaigns").select("id,name,external_id,platform_account_id").eq("user_id", user.id).in("id", lote);
      if (error) throw new Error(error.message);
      return (data ?? []) as Campanha[];
    });
    if (campanhas.length !== campaignIds.length) return erro("Alguma campanha não foi encontrada. Atualize as campanhas e tente de novo.", 404);

    const { data: pipes, error: erroPipes } = await supabase.from("crm_pipelines").select("id,name").eq("user_id", user.id).eq("is_active", true).order("order_index");
    if (erroPipes) throw new Error(erroPipes.message);
    const pipelines = ((pipes ?? []) as Array<{ id: string; name: string }>).map(p => ({ id: p.id, nome: p.name }));

    if (body.acao === "opcoes") {
      const leads = await leadsDasCampanhas(supabase, user.id, pipelines.map(p => p.id), campanhas, since, until);
      const { data: ganhas, error: erroGanhas } = await supabase.from("crm_stages").select("id").in("pipeline_id", pipelines.map(p => p.id)).eq("is_won", true).limit(1000);
      if (erroGanhas) throw new Error(erroGanhas.message);
      const ganho = new Set(((ganhas ?? []) as Array<{ id: string }>).map(e => e.id));
      const total = new Map<string, { leads: number; vendas: number; valorVendido: number }>();
      for (const l of leads) {
        const v = total.get(l.pipeline_id) ?? { leads: 0, vendas: 0, valorVendido: 0 };
        v.leads++;
        if (l.stage_id && ganho.has(l.stage_id)) { v.vendas++; v.valorVendido += Number(l.deal_value) || 0; }
        total.set(l.pipeline_id, v);
      }
      const opcoes: PipelineOpcao[] = pipelines.map(p => ({ ...p, ...(total.get(p.id) ?? { leads: 0, vendas: 0, valorVendido: 0 }) })).sort((a, b) => b.leads - a.leads || a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ pipelines: opcoes }, { headers: { "Cache-Control": "private, no-store" } });
    }

    const pedidas = listaDeIds(body.pipelineIds);
    const escolhidas = pipelines.filter(p => pedidas.includes(p.id));
    if (escolhidas.length !== pedidas.length) return erro("Alguma pipeline não foi encontrada ou está arquivada.", 404);

    let crm: CrmRelatorio | null = null;
    let porLead: ResultadoLead[] | null = null;
    if (escolhidas.length) {
      const ids = escolhidas.map(p => p.id);
      const [leads, { data: etapas, error: erroEtapas }] = await Promise.all([
        leadsDasCampanhas(supabase, user.id, ids, campanhas, since, until),
        supabase.from("crm_stages").select("id,pipeline_id,name,order_index,is_won,is_lost,metric_type,stage_kind").in("pipeline_id", ids).limit(1000),
      ]);
      if (erroEtapas) throw new Error(erroEtapas.message);
      const movs = await emLotes(leads.map(l => l.id), lote => todasAsLinhas<MovRel>(d => d.from("crm_lead_stage_history").select("lead_id,stage_id").in("lead_id", lote).order("id"), supabase));
      ({ crm, porLead } = montarCrm({ pipelines: escolhidas, etapas: (etapas ?? []) as EtapaRel[], leads, movs }));
    }

    const avisos: string[] = [];
    let estrategia: EstrategiaRelatorio | null = null;
    if (body.versao === "genesy") {
      const anuncios = await emLotes(campaignIds, lote => todasAsLinhas<{ id: string; name: string }>(d => d.from("meta_ads").select("id,name").eq("user_id", user.id).in("campaign_id", lote).order("id"), supabase));
      const nomeDoAnuncio = new Map(anuncios.map(a => [a.id, a.name]));
      const [metricas, diarias, porIdade] = await Promise.all([
        emLotes(anuncios.map(a => a.id), lote => todasAsLinhas<Record<string, unknown>>(d => d.from("meta_ad_metrics").select("ad_id,date,spend,leads,impressions,link_clicks").in("ad_id", lote).gte("date", since).lte("date", until).order("ad_id").order("date"), supabase)),
        emLotes(campaignIds, lote => todasAsLinhas<Record<string, unknown>>(d => d.from("campaign_metrics").select("campaign_id,date,spend,leads").in("campaign_id", lote).gte("date", since).lte("date", until).order("campaign_id").order("date"), supabase)),
        idades(supabase, user.id, campanhas, since, until).catch((e: unknown) => {
          console.error("[trafego/report/completo] idades:", e);
          avisos.push("A Meta não devolveu os dados por idade; o relatório saiu sem essa parte.");
          return [] as EstrategiaRelatorio["idades"];
        }),
      ]);
      const num = (v: unknown) => Number(v) || 0;
      const porDia = new Map<string, { investimento: number; leads: number }>();
      for (const m of diarias) {
        const v = porDia.get(String(m.date)) ?? { investimento: 0, leads: 0 };
        v.investimento += num(m.spend); v.leads += num(m.leads);
        porDia.set(String(m.date), v);
      }
      estrategia = {
        criativos: montarCriativos(metricas.map(m => ({ nome: nomeDoAnuncio.get(String(m.ad_id)) ?? "Anúncio", spend: num(m.spend), leads: num(m.leads), impressions: num(m.impressions), link_clicks: num(m.link_clicks) })), porLead),
        dias: Array.from(porDia.entries()).filter(([, v]) => v.investimento > 0 || v.leads > 0).sort((a, b) => a[0].localeCompare(b[0])).map(([data, v]) => ({ data, ...v })),
        idades: porIdade,
      };
    }
    return NextResponse.json({ crm, estrategia, avisos }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[trafego/report/completo]", e);
    return erro("Não foi possível cruzar os dados do CRM agora. Tente de novo.", 500);
  }
}
