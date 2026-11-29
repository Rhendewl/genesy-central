// ─────────────────────────────────────────────────────────────────────────────
// Leitura do tráfego pago: uma conta de anúncios inteira ou uma campanha.
// calcularLeituraTrafego é pura; lerTrafego busca no banco e chama ela.
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import { somar, statusMeta, totaisPor, type Totais } from "@/lib/trafego-gerenciador";
import { shiftDate } from "../regras";
import { todayInFortaleza } from "@/lib/crm/sale";
import {
  FORMATO_RESPOSTA, brlTxt, numero, ordenarSinais, pctTxt, r1, r2, todasAsLinhas,
  type PacoteLeitura, type SinalLeitura,
} from "./tipos";

export interface MetricaDia { date: string; spend: number; impressions: number; reach: number; link_clicks: number; leads: number; resultados: number }
export interface CampanhaT { id: string; name: string; status: string; daily_budget: number | null; total_budget: number | null }
export interface AnuncioT { id: string; name: string; campaign_id: string | null; status: string | null; effective_status: string | null }

export interface EntradaTrafego {
  titulo: string;
  dias: number;
  de: string; ate: string; deAnt: string; ateAnt: string;
  ultimaSincronizacao: string | null;
  agora?: Date;
  campanhas: CampanhaT[];
  metricas: Array<MetricaDia & { campaign_id: string }>;
  metricasAnt: Array<MetricaDia & { campaign_id: string }>;
  anuncios: AnuncioT[];
  metricasAnuncio: Array<MetricaDia & { ad_id: string }>;
  /** leads e vendas no CRM por campanha (id interno) */
  crm: Map<string, { leads: number; vendas: number }>;
}

const linha = (t: Totais) => ({
  gasto: r2(t.gasto), resultados: t.resultados, custo_por_resultado: t.cpr == null ? null : r2(t.cpr),
  ctr_pct: t.ctr == null ? null : r2(t.ctr), cpm: t.cpm == null ? null : r2(t.cpm),
});

export function calcularLeituraTrafego(e: EntradaTrafego): PacoteLeitura {
  const t = somar(e.metricas), tAnt = somar(e.metricasAnt);
  const porCamp = totaisPor(e.metricas, r => r.campaign_id);
  const porAnuncio = totaisPor(e.metricasAnuncio, r => r.ad_id);
  const sinais: SinalLeitura[] = [];
  const suficiente = t.gasto > 0 && t.impressoes >= 500;

  if (suficiente) {
    // Custo por resultado contra o período anterior
    if (t.cpr != null && tAnt.cpr != null && t.resultados >= 5 && tAnt.resultados >= 5) {
      const rel = (t.cpr - tAnt.cpr) / tAnt.cpr;
      if (rel >= 0.25) sinais.push({ nivel: "atencao", peso: 3, texto: `Custo por resultado subiu de ${brlTxt(tAnt.cpr)} para ${brlTxt(t.cpr)} (+${Math.round(rel * 100)}%).` });
      else if (rel <= -0.2) sinais.push({ nivel: "positivo", peso: 2, texto: `Custo por resultado caiu de ${brlTxt(tAnt.cpr)} para ${brlTxt(t.cpr)}.` });
    }
    // Taxa de cliques (sinal de cansaço do criativo)
    if (t.ctr != null && tAnt.ctr != null && tAnt.impressoes >= 1000) {
      const rel = (t.ctr - tAnt.ctr) / tAnt.ctr;
      if (rel <= -0.25) sinais.push({ nivel: "atencao", peso: 2, texto: `Taxa de cliques caiu de ${pctTxt(tAnt.ctr)} para ${pctTxt(t.ctr)}: os criativos podem estar cansando.` });
    }

    const media = t.cpr;
    const limiteSemResultado = Math.max(50, media != null ? media * 2 : 0);

    // Anúncios que gastam sem trazer resultado, ou muito acima da média
    const ads = e.anuncios.map(a => ({ a, t: porAnuncio.get(a.id) })).filter(x => x.t && x.t.gasto > 0) as Array<{ a: AnuncioT; t: Totais }>;
    const semResultado = ads.filter(x => x.t.resultados === 0 && x.t.gasto >= limiteSemResultado).sort((a, b) => b.t.gasto - a.t.gasto);
    if (semResultado.length) {
      const total = semResultado.reduce((s, x) => s + x.t.gasto, 0);
      sinais.push({
        nivel: "atencao", peso: 3,
        texto: semResultado.length === 1
          ? `O anúncio "${semResultado[0].a.name}" gastou ${brlTxt(semResultado[0].t.gasto)} sem nenhum resultado.`
          : `${semResultado.length} anúncios gastaram ${brlTxt(total)} sem nenhum resultado (o maior: "${semResultado[0].a.name}").`,
      });
    }
    if (media != null) {
      const caros = ads.filter(x => x.t.cpr != null && x.t.resultados >= 2 && x.t.cpr >= media * 1.8 && x.t.gasto >= t.gasto * 0.1).sort((a, b) => b.t.gasto - a.t.gasto);
      if (caros[0]) sinais.push({ nivel: "atencao", peso: 2, texto: `"${caros[0].a.name}" custa ${brlTxt(caros[0].t.cpr!)} por resultado, ${r1(caros[0].t.cpr! / media)}x a média (${brlTxt(media)}).` });
      const bons = ads.filter(x => x.t.cpr != null && x.t.resultados >= 3 && x.t.cpr <= media * 0.7).sort((a, b) => a.t.cpr! - b.t.cpr!);
      if (bons[0]) sinais.push({ nivel: "positivo", peso: 2, texto: `"${bons[0].a.name}" é o mais barato: ${brlTxt(bons[0].t.cpr!)} por resultado (${bons[0].t.resultados} resultados), abaixo da média de ${brlTxt(media)}.` });
    }

    // Campanha que gasta sem resultado (quando não há dados por anúncio)
    if (e.metricasAnuncio.length === 0) {
      const camp = e.campanhas.map(c => ({ c, t: porCamp.get(c.id) })).filter(x => x.t && x.t.resultados === 0 && x.t.gasto >= limiteSemResultado) as Array<{ c: CampanhaT; t: Totais }>;
      if (camp[0]) sinais.push({ nivel: "atencao", peso: 3, texto: `A campanha "${camp[0].c.name}" gastou ${brlTxt(camp[0].t.gasto)} sem nenhum resultado.` });
    }

    // Últimos 3 dias contra o resto do período
    if (e.dias >= 7) {
      const corte = shiftDate(e.ate, -2);
      const rec = somar(e.metricas.filter(m => m.date >= corte)), antes = somar(e.metricas.filter(m => m.date < corte));
      if (rec.cpr != null && antes.cpr != null && rec.resultados >= 3 && antes.resultados >= 3) {
        const rel = (rec.cpr - antes.cpr) / antes.cpr;
        if (rel >= 0.4) sinais.push({ nivel: "atencao", peso: 2, texto: `Nos últimos 3 dias o resultado está custando ${brlTxt(rec.cpr)}, contra ${brlTxt(antes.cpr)} antes.` });
      }
      if (rec.gasto === 0 && antes.gasto > 0) sinais.push({ nivel: "atencao", peso: 3, texto: "Os anúncios pararam de gastar nos últimos 3 dias: veja se a conta tem saldo e se algo foi pausado ou reprovado." });
    }

    // Concentração do gasto numa campanha só
    const ordenadas = Array.from(porCamp.entries()).sort((a, b) => b[1].gasto - a[1].gasto);
    if (ordenadas.length > 1 && t.gasto > 0 && ordenadas[0][1].gasto / t.gasto >= 0.7) {
      const nome = e.campanhas.find(c => c.id === ordenadas[0][0])?.name ?? "uma campanha";
      sinais.push({ nivel: "info", peso: 1, texto: `${Math.round((ordenadas[0][1].gasto / t.gasto) * 100)}% do gasto está em "${nome}".` });
    }

    // Leads que chegam ao CRM e vendas
    const crmTotal = Array.from(e.crm.values()).reduce((a, v) => ({ leads: a.leads + v.leads, vendas: a.vendas + v.vendas }), { leads: 0, vendas: 0 });
    if (t.leads >= 10 && crmTotal.leads < t.leads * 0.5) {
      sinais.push({ nivel: "atencao", peso: 2, texto: `A Meta registrou ${t.leads} leads, mas só ${crmTotal.leads} chegaram ao CRM com essa campanha como origem.` });
    }
  }

  // Sincronização atrasada
  if (e.ultimaSincronizacao) {
    const horas = ((e.agora ?? new Date()).getTime() - new Date(e.ultimaSincronizacao).getTime()) / 3_600_000;
    if (horas > 24) sinais.push({ nivel: "info", peso: 1, texto: `Os dados foram sincronizados há ${Math.round(horas)} horas.` });
  }

  const campanhas = e.campanhas
    .map(c => ({ c, t: porCamp.get(c.id) ?? somar([]) }))
    .filter(x => x.t.gasto > 0)
    .sort((a, b) => b.t.gasto - a.t.gasto)
    .slice(0, 6)
    .map(({ c, t: tc }) => ({ campanha: c.name, status: statusMeta(null, c.status).rotulo, ...linha(tc), leads_crm: e.crm.get(c.id)?.leads ?? 0, vendas_crm: e.crm.get(c.id)?.vendas ?? 0 }));
  const anuncios = e.anuncios
    .map(a => ({ a, t: porAnuncio.get(a.id) ?? somar([]) }))
    .filter(x => x.t.gasto > 0)
    .sort((a, b) => b.t.gasto - a.t.gasto)
    .slice(0, 8)
    .map(({ a, t: ta }) => ({ anuncio: a.name, status: statusMeta(a.effective_status, a.status).rotulo, ...linha(ta) }));

  return {
    tipo: "trafego",
    titulo: e.titulo,
    periodo: { de: e.de, ate: e.ate, dias: e.dias, comparado_com: { de: e.deAnt, ate: e.ateAnt } },
    dados_suficientes: suficiente,
    numeros: [
      numero("Gasto", r2(t.gasto), r2(tAnt.gasto), "brl", "maior"),
      numero("Resultados", t.resultados, tAnt.resultados, "int"),
      numero("Custo por resultado", t.cpr == null ? null : r2(t.cpr), tAnt.cpr == null ? null : r2(tAnt.cpr), "brl", "menor"),
      numero("Taxa de cliques", t.ctr == null ? null : r2(t.ctr), tAnt.ctr == null ? null : r2(tAnt.ctr), "pct"),
      numero("CPM", t.cpm == null ? null : r2(t.cpm), tAnt.cpm == null ? null : r2(tAnt.cpm), "brl", "menor"),
    ],
    sinais: ordenarSinais(sinais).slice(0, 8),
    recortes: { campanhas, anuncios },
    formato_resposta: FORMATO_RESPOSTA,
  };
}

export interface AlvoTrafego { contaId?: string; campanhaId?: string; dias: number }

/** Busca a conta (ou a campanha) no período e devolve o pacote. Só contas conectadas. */
export async function lerTrafego(db: SupabaseClient, ownerId: string, alvo: AlvoTrafego): Promise<PacoteLeitura> {
  const dias = alvo.dias;
  let contaId = alvo.contaId;
  let campanha: (CampanhaT & { platform_account_id: string }) | null = null;
  if (alvo.campanhaId) {
    const { data } = await db.from("campaigns").select("id,name,status,daily_budget,total_budget,platform_account_id").eq("user_id", ownerId).eq("id", alvo.campanhaId).maybeSingle();
    if (!data) throw new Error("Campanha não encontrada.");
    campanha = data as CampanhaT & { platform_account_id: string };
    contaId = campanha.platform_account_id;
  }
  if (!contaId) throw new Error("Informe a conta ou a campanha.");
  const { data: conta } = await db.from("ad_platform_accounts").select("id,account_name,status,last_sync_at").eq("user_id", ownerId).eq("id", contaId).maybeSingle();
  if (!conta || conta.status !== "connected") throw new Error("Conta de anúncios não encontrada ou desconectada.");

  const ate = todayInFortaleza();
  const de = shiftDate(ate, -(dias - 1));
  const ateAnt = shiftDate(de, -1);
  const deAnt = shiftDate(ateAnt, -(dias - 1));
  const campos = "campaign_id,date,spend,impressions,reach,link_clicks,leads,conversions";

  const [campanhas, mc, mcAnt, anuncios] = await Promise.all([
    campanha ? Promise.resolve([campanha]) : todasAsLinhas<CampanhaT>(d => d.from("campaigns").select("id,name,status,daily_budget,total_budget").eq("platform_account_id", contaId!).order("name"), db),
    todasAsLinhas<Record<string, unknown>>(d => {
      const q = d.from("campaign_metrics").select(campos).eq("platform_account_id", contaId!).gte("date", de).lte("date", ate);
      return (campanha ? q.eq("campaign_id", campanha.id) : q).order("date");
    }, db),
    todasAsLinhas<Record<string, unknown>>(d => {
      const q = d.from("campaign_metrics").select(campos).eq("platform_account_id", contaId!).gte("date", deAnt).lte("date", ateAnt);
      return (campanha ? q.eq("campaign_id", campanha.id) : q).order("date");
    }, db),
    todasAsLinhas<AnuncioT>(d => {
      const q = d.from("meta_ads").select("id,name,campaign_id,status,effective_status").eq("platform_account_id", contaId!);
      return (campanha ? q.eq("campaign_id", campanha.id) : q).order("name");
    }, db).catch(() => [] as AnuncioT[]),
  ]);
  const idsAnuncios = new Set(anuncios.map(a => a.id));
  const ma = await todasAsLinhas<Record<string, unknown>>(d => d.from("meta_ad_metrics").select("ad_id,date,spend,impressions,reach,link_clicks,leads,resultados").eq("platform_account_id", contaId!).gte("date", de).lte("date", ate).order("date"), db).catch(() => []);

  const idsCamp = new Set(campanhas.map(c => c.id));
  const crm = new Map<string, { leads: number; vendas: number }>();
  const { data: origem } = await db.from("gideon_lead_origem").select("campaign_id,is_won").eq("owner_id", ownerId).gte("created_at", `${de}T00:00:00-03:00`).not("campaign_id", "is", null).limit(5000);
  for (const o of origem ?? []) {
    const id = o.campaign_id as string;
    if (!idsCamp.has(id)) continue;
    const v = crm.get(id) ?? { leads: 0, vendas: 0 };
    v.leads++; if (o.is_won) v.vendas++;
    crm.set(id, v);
  }

  const paraCamp = (r: Record<string, unknown>) => ({
    campaign_id: r.campaign_id as string, date: r.date as string, spend: Number(r.spend ?? 0), impressions: Number(r.impressions ?? 0),
    reach: Number(r.reach ?? 0), link_clicks: Number(r.link_clicks ?? 0), leads: Number(r.leads ?? 0), resultados: Number(r.conversions ?? 0),
  });

  return calcularLeituraTrafego({
    titulo: campanha ? `${campanha.name} (${conta.account_name})` : (conta.account_name as string),
    dias, de, ate, deAnt, ateAnt,
    ultimaSincronizacao: (conta.last_sync_at as string | null) ?? null,
    campanhas,
    metricas: mc.map(paraCamp),
    metricasAnt: mcAnt.map(paraCamp),
    anuncios,
    metricasAnuncio: ma.filter(r => idsAnuncios.has(r.ad_id as string)).map(r => ({
      ad_id: r.ad_id as string, date: r.date as string, spend: Number(r.spend ?? 0), impressions: Number(r.impressions ?? 0),
      reach: Number(r.reach ?? 0), link_clicks: Number(r.link_clicks ?? 0), leads: Number(r.leads ?? 0), resultados: Number(r.resultados ?? 0),
    })),
    crm,
  });
}
