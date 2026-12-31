// ─────────────────────────────────────────────────────────────────────────────
// Ferramentas de LEITURA do conector Genesy: o que o Gideon, o Alfred e o Bruce
// usam para ler os dados da plataforma. Só leem, nunca gravam.
//
//   ler_site / ler_trafego → "ler os dados" de uma tela: o código calcula os
//   números, compara com o período anterior e aponta o que fugiu do normal;
//   o pacote já traz o formato da resposta (resumo, atenção, o que fazer).
// ─────────────────────────────────────────────────────────────────────────────

import { createAdminSupabaseClient, createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { todayInFortaleza } from "@/lib/crm/sale";
import { GIDEON_METRICAS } from "@/lib/gideon/metricas";
import { shiftDate, sugerirTipoEtapa, type StageRow } from "@/lib/gideon/regras";
import { lerSite } from "@/lib/gideon/leitura/site";
import { lerTrafego } from "@/lib/gideon/leitura/trafego";
import { lerCrm } from "@/lib/gideon/leitura/crm";
import { DIAS_OBRA, lerObra } from "@/lib/gideon/leitura/obra";
import { DEFAULT_SITE_KEY } from "@/lib/site-analytics";
import { ErroFerramenta, type McpFerramenta } from "./protocol";

const r2 = (v: number) => Math.round(v * 100) / 100;

function dias(args: Record<string, unknown>, padrao = 30) {
  const n = Number(args.dias ?? padrao);
  return Number.isFinite(n) ? Math.min(180, Math.max(1, Math.round(n))) : padrao;
}

function desde(n: number) {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}

function mediana(xs: number[]) {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

async function emLotes<T>(ids: string[], fn: (lote: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 200) out.push(...await fn(ids.slice(i, i + 200)));
  return out;
}

interface OrigemRow {
  lead_id: string; pipeline_id: string | null; stage_id: string | null; created_at: string; canal: string; campanha: string | null;
  is_won: boolean; deal_value: number | null; campaign_id: string | null; receita_total: number | null;
}

async function origens(ownerId: string, n: number): Promise<OrigemRow[]> {
  const db = createAdminSupabaseClient();
  const out: OrigemRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("gideon_lead_origem")
      .select("lead_id,pipeline_id,stage_id,created_at,canal,campanha,is_won,deal_value,campaign_id,receita_total")
      .eq("owner_id", ownerId).gte("created_at", desde(n)).order("created_at").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as OrigemRow[]));
    if (!data || data.length < 1000) return out;
  }
}

// ─── Leitura própria do Gideon ───────────────────────────────────────────────

const lerAlertas: McpFerramenta = {
  name: "ler_alertas",
  title: "Alertas abertos do Gideon",
  description: "Alertas abertos do Gideon (CRM, tráfego, financeiro), com a tarefa criada para cada um. Use para responder 'o que precisa de atenção'.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  readOnly: true,
  async handler(_args, ctx) {
    const { data, error } = await createAdminSupabaseClient().from("gideon_sinais")
      .select("module,severity,title,detail,status,first_seen_at,task_id")
      .eq("owner_id", ctx.ownerId).in("status", ["aberto", "visto"]).order("severity").limit(40);
    if (error) throw new Error(error.message);
    return { alertas: (data ?? []).map(a => ({ ...a, tem_tarefa: !!a.task_id, task_id: undefined })) };
  },
};

const resumoCrm: McpFerramenta = {
  name: "resumo_crm",
  title: "Resumo do CRM",
  description: "Resumo do CRM por pipeline no período: leads novos, vendas, valor vendido, leads por etapa (com o tipo: andamento, espera, encerrada), origens e a mediana de horas até o primeiro contato (primeira mudança de etapa).",
  inputSchema: {
    type: "object",
    properties: {
      dias: { type: "integer", minimum: 1, maximum: 180, description: "Janela em dias. Padrão: 30." },
      pipeline: { type: "string", description: "Opcional: parte do nome do pipeline." },
    },
    additionalProperties: false,
  },
  readOnly: true,
  async handler(args, ctx) {
    const n = dias(args);
    const db = createAdminSupabaseClient();
    const [{ data: pipelines }, { data: stages }] = await Promise.all([
      db.from("crm_pipelines").select("id,name").eq("user_id", ctx.ownerId).eq("is_active", true),
      db.from("crm_stages").select("id,pipeline_id,name,order_index,is_active,is_won,is_lost,stage_kind").eq("user_id", ctx.ownerId),
    ]);
    const filtro = typeof args.pipeline === "string" ? args.pipeline.toLowerCase() : "";
    const alvo = (pipelines ?? []).filter(p => !filtro || (p.name as string).toLowerCase().includes(filtro));
    const leads = (await origens(ctx.ownerId, n)).filter(l => alvo.some(p => p.id === l.pipeline_id));
    const stageById = new Map(((stages ?? []) as StageRow[]).map(s => [s.id, s]));

    const moves = await emLotes(leads.map(l => l.lead_id), async lote => {
      const { data } = await db.from("crm_lead_stage_history").select("lead_id,moved_at").in("lead_id", lote).not("from_stage_id", "is", null);
      return (data ?? []) as Array<{ lead_id: string; moved_at: string }>;
    });
    const primeiro = new Map<string, string>();
    for (const m of moves) if (!primeiro.has(m.lead_id) || m.moved_at < primeiro.get(m.lead_id)!) primeiro.set(m.lead_id, m.moved_at);

    return {
      periodo_dias: n,
      pipelines: alvo.map(p => {
        const doPipe = leads.filter(l => l.pipeline_id === p.id);
        const vendas = doPipe.filter(l => l.is_won);
        const porEtapa = new Map<string, number>();
        const porTipo = { andamento: 0, espera: 0, encerrada: 0 };
        const porCanal = new Map<string, number>();
        const horas: number[] = [];
        for (const l of doPipe) {
          const st = l.stage_id ? stageById.get(l.stage_id) : undefined;
          if (st) {
            porEtapa.set(st.name, (porEtapa.get(st.name) ?? 0) + 1);
            const tipo = st.is_won || st.is_lost ? "encerrada" : st.stage_kind ?? sugerirTipoEtapa(st);
            porTipo[tipo]++;
          }
          porCanal.set(l.canal, (porCanal.get(l.canal) ?? 0) + 1);
          const p1 = primeiro.get(l.lead_id);
          if (p1) horas.push((new Date(p1).getTime() - new Date(l.created_at).getTime()) / 3_600_000);
        }
        const med = mediana(horas);
        return {
          pipeline: p.name,
          leads_novos: doPipe.length,
          vendas: vendas.length,
          valor_vendido: r2(vendas.reduce((s, l) => s + Number(l.deal_value ?? 0), 0)),
          leads_por_tipo_de_etapa: porTipo,
          leads_por_etapa: Object.fromEntries(Array.from(porEtapa).sort((a, b) => b[1] - a[1])),
          origens: Object.fromEntries(Array.from(porCanal).sort((a, b) => b[1] - a[1]).slice(0, 6)),
          mediana_horas_ate_primeiro_contato: med === null ? null : r2(med),
          leads_sem_nenhum_contato: doPipe.length - horas.length,
        };
      }),
    };
  },
};

const resumoTrafego: McpFerramenta = {
  name: "resumo_trafego",
  title: "Resumo do tráfego pago",
  description: "Resumo do tráfego pago das contas conectadas no período: por conta e pelas campanhas que mais gastaram, com gasto, leads na plataforma, leads que chegaram ao CRM, vendas, CPL e custo por venda. Contas não conectadas não entram.",
  inputSchema: {
    type: "object",
    properties: {
      dias: { type: "integer", minimum: 1, maximum: 90, description: "Janela em dias. Padrão: 30." },
      conta: { type: "string", description: "Opcional: parte do nome da conta de anúncios." },
    },
    additionalProperties: false,
  },
  readOnly: true,
  async handler(args, ctx) {
    const n = Math.min(90, dias(args));
    const db = createAdminSupabaseClient();
    const { data: contas } = await db.from("ad_platform_accounts").select("id,account_name,last_sync_at").eq("user_id", ctx.ownerId).eq("status", "connected");
    const filtro = typeof args.conta === "string" ? args.conta.toLowerCase() : "";
    const alvo = (contas ?? []).filter(c => !filtro || (c.account_name as string).toLowerCase().includes(filtro));
    if (alvo.length === 0) return { contas: [], aviso: "Nenhuma conta conectada com esse nome." };
    const ids = alvo.map(c => c.id as string);
    const today = todayInFortaleza();
    const [{ data: campanhas }, { data: metricas }] = await Promise.all([
      db.from("campaigns").select("id,name,objective,status,platform_account_id").in("platform_account_id", ids),
      db.from("campaign_metrics").select("campaign_id,spend,leads").in("platform_account_id", ids).gte("date", shiftDate(today, -(n - 1))).limit(20000),
    ]);
    const leads = await origens(ctx.ownerId, n);
    const porCamp = new Map<string, { gasto: number; leads: number; crm: number; vendas: number }>();
    const get = (id: string) => { if (!porCamp.has(id)) porCamp.set(id, { gasto: 0, leads: 0, crm: 0, vendas: 0 }); return porCamp.get(id)!; };
    for (const m of metricas ?? []) {
      const e = get(m.campaign_id as string);
      e.gasto += Number(m.spend ?? 0);
      // `leads` já inclui as conversas iniciadas (extractLeads em meta-api).
      e.leads += Number(m.leads ?? 0);
    }
    for (const l of leads) if (l.campaign_id) { const e = get(l.campaign_id); e.crm++; if (l.is_won) e.vendas++; }
    const linha = (x: { gasto: number; leads: number; crm: number; vendas: number }) => ({
      gasto: r2(x.gasto), leads_plataforma: x.leads, leads_crm: x.crm, vendas: x.vendas,
      cpl: x.leads ? r2(x.gasto / x.leads) : null, custo_por_venda: x.vendas ? r2(x.gasto / x.vendas) : null,
    });
    return {
      periodo_dias: n,
      contas: alvo.map(c => {
        const camps = (campanhas ?? []).filter(k => k.platform_account_id === c.id);
        const tot = camps.reduce((a, k) => { const e = porCamp.get(k.id as string); if (e) { a.gasto += e.gasto; a.leads += e.leads; a.crm += e.crm; a.vendas += e.vendas; } return a; }, { gasto: 0, leads: 0, crm: 0, vendas: 0 });
        return {
          conta: c.account_name,
          ultima_sincronizacao: c.last_sync_at,
          ...linha(tot),
          campanhas: camps
            .map(k => ({ campanha: k.name, objetivo: k.objective, status: k.status, ...linha(porCamp.get(k.id as string) ?? { gasto: 0, leads: 0, crm: 0, vendas: 0 }) }))
            .filter(k => k.gasto > 0 || k.leads_crm > 0)
            .sort((a, b) => b.gasto - a.gasto)
            .slice(0, 8),
        };
      }),
    };
  },
};

const origemLeads: McpFerramenta = {
  name: "origem_leads",
  title: "Origem dos leads",
  description: "De onde vieram os leads no período (canal e campanha), quantos viraram venda e quanto de receita foi lançada para eles. Serve para comparar origens.",
  inputSchema: { type: "object", properties: { dias: { type: "integer", minimum: 1, maximum: 180, description: "Padrão: 90." } }, additionalProperties: false },
  readOnly: true,
  async handler(args, ctx) {
    const n = dias(args, 90);
    const leads = await origens(ctx.ownerId, n);
    const grupo = new Map<string, { leads: number; vendas: number; receita: number }>();
    for (const l of leads) {
      const k = `${l.canal} · ${l.campanha ?? "sem campanha"}`;
      const e = grupo.get(k) ?? { leads: 0, vendas: 0, receita: 0 };
      e.leads++; if (l.is_won) e.vendas++; e.receita += Number(l.receita_total ?? 0);
      grupo.set(k, e);
    }
    return {
      periodo_dias: n,
      total_leads: leads.length,
      origens: Array.from(grupo).map(([k, v]) => ({ origem: k, ...v, receita: r2(v.receita) })).sort((a, b) => b.leads - a.leads).slice(0, 25),
    };
  },
};

const catalogo: McpFerramenta = {
  name: "catalogo_metricas",
  title: "Catálogo de métricas",
  description: "Definição de cada métrica que o Gideon usa (fórmula e fonte). Consulte antes de explicar como um número é calculado.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  readOnly: true,
  async handler() { return { metricas: GIDEON_METRICAS }; },
};

// ─── Ler os dados de uma tela ────────────────────────────────────────────────

const PERIODO = { type: "integer", minimum: 1, maximum: 90, description: "Período em dias, até hoje. Padrão: 7. Compara com os mesmos dias imediatamente antes." };

function periodo(args: Record<string, unknown>, padrao = 7) {
  const n = Number(args.dias ?? padrao);
  return Number.isFinite(n) ? Math.min(90, Math.max(1, Math.round(n))) : padrao;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function sitesDoDono(ownerId: string) {
  const { data, error } = await createAdminSupabaseClient().from("site_analytics_settings")
    .select("site_key,name,domain,is_active").eq("user_id", ownerId).order("sort_order").order("created_at");
  if (error) throw new Error(error.message);
  const sites = (data ?? []) as Array<{ site_key: string; name: string; domain: string; is_active: boolean }>;
  if (!sites.some(s => s.site_key === DEFAULT_SITE_KEY)) sites.unshift({ site_key: DEFAULT_SITE_KEY, name: "Site Genesy", domain: "genesycompany.com", is_active: true });
  return sites;
}

const listarSites: McpFerramenta = {
  name: "listar_sites",
  title: "Sites e landing pages",
  description: "Lista os sites e landing pages acompanhados no módulo Site (nome, chave e endereço). Use a chave em ler_site.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  readOnly: true,
  async handler(_args, ctx) {
    return { sites: (await sitesDoDono(ctx.ownerId)).map(s => ({ chave: s.site_key, nome: s.name, endereco: s.domain, ativo: s.is_active })) };
  },
};

const lerSiteFerramenta: McpFerramenta = {
  name: "ler_site",
  title: "Ler os dados de um site",
  description: "Leitura pronta de um site ou landing page: acessos, leads, conversão, tempo na página, funil, por dispositivo e por origem, comparados com o período anterior, e os sinais do que fugiu do normal. Responda seguindo formato_resposta. Aceita a chave ou parte do nome do site.",
  inputSchema: {
    type: "object",
    properties: { site: { type: "string", description: "Chave ou parte do nome (ex.: 'scripts')." }, dias: PERIODO },
    required: ["site"],
    additionalProperties: false,
  },
  readOnly: true,
  async handler(args, ctx) {
    const busca = String(args.site ?? "").trim().toLowerCase();
    if (!busca) throw new ErroFerramenta('Informe "site". Use listar_sites para ver as opções.');
    const sites = await sitesDoDono(ctx.ownerId);
    const site = sites.find(s => s.site_key === busca) ?? sites.find(s => s.name.toLowerCase().includes(busca) || s.domain.toLowerCase().includes(busca));
    if (!site) throw new ErroFerramenta(`Nenhum site com "${busca}". Opções: ${sites.map(s => s.name).join(", ")}.`);
    return lerSite(createAdminSupabaseClient(), ctx.ownerId, site.site_key, periodo(args));
  },
};

const lerTrafegoFerramenta: McpFerramenta = {
  name: "ler_trafego",
  title: "Ler os dados do tráfego pago",
  description: "Leitura pronta de uma conta de anúncios (ou de uma campanha dela): gasto, resultados, custo por resultado, taxa de cliques e CPM comparados com o período anterior, campanhas e anúncios que mais gastaram, leads que chegaram ao CRM, e os sinais do que fugiu do normal (anúncio gastando sem resultado, custo subindo, criativo cansando). Responda seguindo formato_resposta. Só contas conectadas.",
  inputSchema: {
    type: "object",
    properties: {
      conta: { type: "string", description: "Id ou parte do nome da conta de anúncios." },
      campanha: { type: "string", description: "Opcional: id ou parte do nome de uma campanha, para ler só ela." },
      dias: PERIODO,
    },
    additionalProperties: false,
  },
  readOnly: true,
  async handler(args, ctx) {
    const db = createAdminSupabaseClient();
    const conta = typeof args.conta === "string" ? args.conta.trim() : "";
    const camp = typeof args.campanha === "string" ? args.campanha.trim() : "";
    if (!conta && !camp) throw new ErroFerramenta('Informe "conta" ou "campanha".');
    const { data: contas } = await db.from("ad_platform_accounts").select("id,account_name").eq("user_id", ctx.ownerId).eq("status", "connected");
    let contaId: string | undefined;
    if (conta) {
      const c = (contas ?? []).find(x => x.id === conta) ?? (contas ?? []).find(x => (x.account_name as string).toLowerCase().includes(conta.toLowerCase()));
      if (!c) throw new ErroFerramenta(`Nenhuma conta conectada com "${conta}". Conectadas: ${(contas ?? []).map(x => x.account_name).join(", ") || "nenhuma"}.`);
      contaId = c.id as string;
    }
    let campanhaId: string | undefined;
    if (camp) {
      if (UUID.test(camp)) campanhaId = camp;
      else {
        const ids = contaId ? [contaId] : (contas ?? []).map(x => x.id as string);
        const { data } = await db.from("campaigns").select("id,name").in("platform_account_id", ids).ilike("name", `%${camp.replace(/[%_]/g, "")}%`).limit(5);
        if (!data?.length) throw new ErroFerramenta(`Nenhuma campanha com "${camp}".`);
        if (data.length > 1) throw new ErroFerramenta(`Mais de uma campanha com "${camp}": ${data.map(d => d.name).join("; ")}. Seja mais específico.`);
        campanhaId = data[0].id as string;
      }
    }
    try {
      return await lerTrafego(db, ctx.ownerId, { contaId, campanhaId, dias: periodo(args) });
    } catch (e) {
      throw new ErroFerramenta(e instanceof Error ? e.message : "Não consegui ler o tráfego.");
    }
  },
};

const lerCrmFerramenta: McpFerramenta = {
  name: "ler_crm",
  title: "Ler os dados comerciais do CRM",
  description: "Leitura comercial pronta do CRM (aba Análise): leads novos, vendas e valor vendido, perdas, tempo até o primeiro contato, leads sem contato, funil por etapa, por origem e por responsável, parados há 7+ dias, comparados com o período anterior, e os sinais do que fugiu do normal. Responda seguindo formato_resposta. Aceita ids ou partes dos nomes dos pipelines; sem pipeline, lê todos os ativos.",
  inputSchema: {
    type: "object",
    properties: {
      pipelines: { type: "array", items: { type: "string" }, description: "Opcional: ids ou partes dos nomes dos pipelines." },
      dias: PERIODO,
    },
    additionalProperties: false,
  },
  readOnly: true,
  async handler(args, ctx) {
    const db = createAdminSupabaseClient();
    let pipelineIds: string[] | undefined;
    const pedidos = Array.isArray(args.pipelines) ? (args.pipelines as unknown[]).filter((p): p is string => typeof p === "string" && p.trim() !== "").slice(0, 10) : [];
    if (pedidos.length) {
      const { data } = await db.from("crm_pipelines").select("id,name").eq("user_id", ctx.ownerId).eq("is_active", true);
      const todos = (data ?? []) as Array<{ id: string; name: string }>;
      pipelineIds = todos.filter(p => pedidos.some(q => p.id === q || p.name.toLowerCase().includes(q.toLowerCase()))).map(p => p.id);
      if (!pipelineIds.length) throw new ErroFerramenta(`Nenhum pipeline com ${pedidos.join(", ")}. Ativos: ${todos.map(p => p.name).join(", ")}.`);
    }
    try {
      return await lerCrm(db, ctx.ownerId, { pipelineIds, dias: periodo(args, 30) });
    } catch (e) {
      throw new ErroFerramenta(e instanceof Error ? e.message : "Não consegui ler o CRM.");
    }
  },
};

const lerObraFerramenta: McpFerramenta = {
  name: "ler_obra",
  title: "Ler os números da Obra Digital",
  description: "Leitura pronta do conteúdo do Instagram do dono (módulo Obra Digital): posts, alcance, interação, tempo assistido e contatos no CRM comparados com o período anterior; meta da semana, fila de pautas e ideias do canteiro (com ids); melhores e piores posts e por quê; achados de formato, legenda e horário; e as ações que podem ser propostas. Use para qualquer pergunta sobre conteúdo, Instagram, o que gravar ou quando postar. Responda seguindo formato_resposta.",
  inputSchema: { type: "object", properties: { dias: { ...PERIODO, minimum: 7, description: "Período em dias, até hoje. Padrão: 28. Compara com os mesmos dias imediatamente antes." } }, additionalProperties: false },
  readOnly: true,
  async handler(args, ctx) {
    return lerObra(createAdminSupabaseClientSemCache(), ctx.ownerId, ctx.ownerId, Math.max(7, periodo(args, DIAS_OBRA)));
  },
};

export const FERRAMENTAS_LEITURA: McpFerramenta[] = [
  lerAlertas,
  resumoCrm,
  resumoTrafego,
  origemLeads,
  catalogo,
  listarSites,
  lerSiteFerramenta,
  lerTrafegoFerramenta,
  lerCrmFerramenta,
  lerObraFerramenta,
];
