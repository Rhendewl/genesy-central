// ─────────────────────────────────────────────────────────────────────────────
// Ferramentas do chat do Gideon
//
// Três tipos:
//   leitura   → roda na hora e devolve dados para a IA
//   direta    → grava na hora (tarefa, nota): interno e fácil de desfazer
//   confirmar → vira um cartão para a pessoa confirmar (lançamentos financeiros)
// As ferramentas da plataforma vêm do conector da Genesy (src/lib/mcp), as
// mesmas que os agentes do Telegram usam.
// ─────────────────────────────────────────────────────────────────────────────

import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { FERRAMENTAS_GENESY } from "@/lib/mcp/ferramentas";
import { FERRAMENTAS_FINANCEIRO } from "@/lib/mcp/financeiro";
import type { McpFerramenta } from "@/lib/mcp/protocol";
import { todayInFortaleza } from "@/lib/crm/sale";
import { GIDEON_METRICAS } from "../metricas";
import { shiftDate, sugerirTipoEtapa, type StageRow } from "../regras";
import { etiquetaGideon } from "../tarefas";

export type TipoFerramenta = "leitura" | "direta" | "confirmar";

export interface FerramentaChat {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  tipo: TipoFerramenta;
  run: (args: Record<string, unknown>, ctx: { ownerId: string }) => Promise<unknown>;
  /** Frase curta do que a ação faz, para o cartão e o histórico. */
  resumo?: (args: Record<string, unknown>) => string;
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const r2 = (v: number) => Math.round(v * 100) / 100;
const dataBr = (iso?: unknown) => typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("/") : "hoje";

function dias(args: Record<string, unknown>, padrao = 30) {
  const n = Number(args.dias ?? padrao);
  return Number.isFinite(n) ? Math.min(180, Math.max(1, Math.round(n))) : padrao;
}

function desde(n: number) {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}

function mcp(name: string): McpFerramenta {
  const f = [...FERRAMENTAS_GENESY, ...FERRAMENTAS_FINANCEIRO].find(x => x.name === name);
  if (!f) throw new Error(`Ferramenta ${name} não encontrada`);
  return f;
}

function deMcp(name: string, tipo: TipoFerramenta, resumo?: FerramentaChat["resumo"]): FerramentaChat {
  const f = mcp(name);
  return { name: f.name, description: f.description, input_schema: f.inputSchema, tipo, run: (args, ctx) => f.handler(args, ctx), resumo };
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

const lerAlertas: FerramentaChat = {
  name: "ler_alertas",
  description: "Alertas abertos do Gideon (CRM, tráfego, financeiro), com a tarefa criada para cada um. Use para responder 'o que precisa de atenção'.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  tipo: "leitura",
  async run(_args, ctx) {
    const { data, error } = await createAdminSupabaseClient().from("gideon_sinais")
      .select("module,severity,title,detail,status,first_seen_at,task_id")
      .eq("owner_id", ctx.ownerId).in("status", ["aberto", "visto"]).order("severity").limit(40);
    if (error) throw new Error(error.message);
    return { alertas: (data ?? []).map(a => ({ ...a, tem_tarefa: !!a.task_id, task_id: undefined })) };
  },
};

const resumoCrm: FerramentaChat = {
  name: "resumo_crm",
  description: "Resumo do CRM por pipeline no período: leads novos, vendas, valor vendido, leads por etapa (com o tipo: andamento, espera, encerrada), origens e a mediana de horas até o primeiro contato (primeira mudança de etapa).",
  input_schema: {
    type: "object",
    properties: {
      dias: { type: "integer", minimum: 1, maximum: 180, description: "Janela em dias. Padrão: 30." },
      pipeline: { type: "string", description: "Opcional: parte do nome do pipeline." },
    },
    additionalProperties: false,
  },
  tipo: "leitura",
  async run(args, ctx) {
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

const resumoTrafego: FerramentaChat = {
  name: "resumo_trafego",
  description: "Resumo do tráfego pago das contas conectadas no período: por conta e pelas campanhas que mais gastaram, com gasto, leads na plataforma, leads que chegaram ao CRM, vendas, CPL e custo por venda. Contas não conectadas não entram.",
  input_schema: {
    type: "object",
    properties: {
      dias: { type: "integer", minimum: 1, maximum: 90, description: "Janela em dias. Padrão: 30." },
      conta: { type: "string", description: "Opcional: parte do nome da conta de anúncios." },
    },
    additionalProperties: false,
  },
  tipo: "leitura",
  async run(args, ctx) {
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
      db.from("campaign_metrics").select("campaign_id,spend,leads,messaging_results").in("platform_account_id", ids).gte("date", shiftDate(today, -(n - 1))).limit(20000),
    ]);
    const leads = await origens(ctx.ownerId, n);
    const porCamp = new Map<string, { gasto: number; leads: number; crm: number; vendas: number }>();
    const get = (id: string) => { if (!porCamp.has(id)) porCamp.set(id, { gasto: 0, leads: 0, crm: 0, vendas: 0 }); return porCamp.get(id)!; };
    for (const m of metricas ?? []) {
      const e = get(m.campaign_id as string);
      e.gasto += Number(m.spend ?? 0);
      const msg = m.messaging_results && typeof m.messaging_results === "object" ? Number((m.messaging_results as { total?: number }).total ?? 0) : 0;
      e.leads += Number(m.leads ?? 0) + msg;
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

const origemLeads: FerramentaChat = {
  name: "origem_leads",
  description: "De onde vieram os leads no período (canal e campanha), quantos viraram venda e quanto de receita foi lançada para eles. Serve para comparar origens.",
  input_schema: { type: "object", properties: { dias: { type: "integer", minimum: 1, maximum: 180, description: "Padrão: 90." } }, additionalProperties: false },
  tipo: "leitura",
  async run(args, ctx) {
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

const catalogo: FerramentaChat = {
  name: "catalogo_metricas",
  description: "Definição de cada métrica que o Gideon usa (fórmula e fonte). Consulte antes de explicar como um número é calculado.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  tipo: "leitura",
  async run() { return { metricas: GIDEON_METRICAS }; },
};

// ─── Escrita ─────────────────────────────────────────────────────────────────

function docDeTexto(texto: string) {
  const blocos = texto.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
  return {
    type: "doc",
    content: blocos.map(b => {
      const linhas = b.split("\n");
      if (linhas.every(l => /^[-•]\s+/.test(l))) {
        return { type: "bulletList", content: linhas.map(l => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: l.replace(/^[-•]\s+/, "") }] }] })) };
      }
      return { type: "paragraph", content: [{ type: "text", text: linhas.join(" ") }] };
    }),
  };
}

const criarNota: FerramentaChat = {
  name: "criar_nota",
  description: "Cria uma nota no Workspace (ex.: resumo de um diagnóstico para reunião). Texto simples: parágrafos separados por linha em branco, listas com '- '.",
  input_schema: {
    type: "object",
    properties: { titulo: { type: "string" }, texto: { type: "string" } },
    required: ["titulo", "texto"],
    additionalProperties: false,
  },
  tipo: "direta",
  resumo: (a) => `Nota "${String(a.titulo ?? "").slice(0, 80)}"`,
  async run(args, ctx) {
    const titulo = String(args.titulo ?? "").trim().slice(0, 160);
    const texto = String(args.texto ?? "").trim().slice(0, 20000);
    if (!titulo || !texto) throw new Error("Informe título e texto da nota.");
    const db = createAdminSupabaseClient();
    const tag = await etiquetaGideon(db, ctx.ownerId);
    const { data, error } = await db.from("workspace_notes")
      .insert({ user_id: ctx.ownerId, created_by: ctx.ownerId, title: titulo, content: docDeTexto(texto), tags: tag ? [tag] : [] })
      .select("id,title").single();
    if (error) throw new Error(error.message);
    return { nota: data };
  },
};

export const FERRAMENTAS_CHAT: FerramentaChat[] = [
  lerAlertas,
  resumoCrm,
  resumoTrafego,
  origemLeads,
  catalogo,
  deMcp("listar_clientes", "leitura"),
  deMcp("ver_cliente", "leitura"),
  deMcp("listar_tarefas", "leitura"),
  deMcp("listar_financeiro", "leitura"),
  deMcp("criar_tarefa", "direta", (a) => `Tarefa "${String(a.titulo ?? "").slice(0, 80)}"${a.prazo ? ` · prazo ${dataBr(a.prazo)}` : ""}`),
  criarNota,
  deMcp("registrar_receita", "confirmar", (a) => `Entrada de ${brl(Number(a.valor ?? 0))} · ${String(a.descricao ?? "")} · ${dataBr(a.data)}${a.status && a.status !== "pago" ? ` · ${a.status}` : ""}`),
  deMcp("registrar_despesa", "confirmar", (a) => `Saída de ${brl(Number(a.valor ?? 0))} · ${String(a.descricao ?? "")}${a.categoria ? ` · ${a.categoria}` : ""} · ${dataBr(a.data)}`),
  deMcp("marcar_receita_paga", "confirmar", (a) => `Marcar como paga a receita ${String(a.receita_id ?? a.id ?? "").slice(0, 8)}${a.data_pagamento ? ` em ${dataBr(a.data_pagamento)}` : ""}`),
];

export function ferramentaPorNome(name: string) {
  return FERRAMENTAS_CHAT.find(f => f.name === name);
}
