// ─────────────────────────────────────────────────────────────────────────────
// Regras do motor de sinais do Gideon (Fase 1, sem IA)
//
// Cada regra é uma função pura: recebe os dados já carregados de uma conta e
// devolve os sinais que estão valendo agora. O motor (motor.ts) compara com os
// sinais vivos no banco para abrir, atualizar ou resolver cada um.
// ─────────────────────────────────────────────────────────────────────────────

import type { GideonModulo } from "./metricas";
import { NURTURE_CRM_SOURCES } from "@/lib/whatsapp-nurture/rules";

/** Origens que já recebem a sequência automática de WhatsApp: contam como atendidas. */
const ORIGENS_NUTRIDAS = new Set(Object.values(NURTURE_CRM_SOURCES));

export type GideonSeveridade = "alta" | "media" | "baixa";

export interface GideonSinalCalculado {
  ruleCode: string;
  module: GideonModulo;
  severity: GideonSeveridade;
  /** Identifica a ocorrência: mesma regra + mesma entidade = mesmo sinal. */
  fingerprint: string;
  title: string;
  detail: string;
  actionUrl: string;
  entityType?: string;
  entityId?: string;
  metrics: Record<string, number | string | null>;
  /** Tarefa que o Gideon cria no Workspace quando o sinal abre. Sem isto, só alerta. */
  tarefa?: GideonTarefa;
}

export interface GideonTarefa {
  titulo: string;
  /** Dias até o prazo (0 = hoje). */
  prazoDias: number;
  prioridade: "baixa" | "media" | "alta" | "urgente";
  /** pipeline = responsável padrão do pipeline (entityId); dono = dono da conta. */
  para: "pipeline" | "dono";
}

// ─── Dados de entrada ────────────────────────────────────────────────────────

export interface PipelineRow { id: string; name: string }
export interface StageRow {
  id: string;
  pipeline_id: string;
  name: string;
  order_index: number;
  is_active: boolean | null;
  is_won: boolean | null;
  is_lost: boolean | null;
  stage_kind?: "andamento" | "espera" | "encerrada" | null;
}
export interface LeadRow {
  id: string;
  pipeline_id: string | null;
  stage_id: string | null;
  created_at: string;
  source: string | null;
  campaign_name: string | null;
}
export interface AccountRow { id: string; account_name: string; status: string; last_sync_at: string | null }
export interface CampaignRow { id: string; name: string; objective: string | null; platform_account_id: string | null }
export interface MetricRow {
  campaign_id: string;
  date: string;
  spend: number | string | null;
  leads: number | null;
  conversions: number | null;
}
export interface RevenueRow { id: string; amount: number | string; due_date: string | null; description: string | null }

export interface GideonDados {
  now: Date;
  /** Hoje em AAAA-MM-DD, horário de Fortaleza. */
  today: string;
  pipelines: PipelineRow[];
  stages: StageRow[];
  leads: LeadRow[];
  /** Última mudança de etapa de cada lead (ISO). Só movimentos reais, sem a entrada. */
  lastMoveByLead: Map<string, string>;
  accounts: AccountRow[];
  campaigns: CampaignRow[];
  metrics: MetricRow[];
  overdueRevenues: RevenueRow[];
}

// ─── Catálogo de regras ──────────────────────────────────────────────────────

export type GideonParams = Record<string, number>;

export interface GideonRegra {
  code: string;
  module: GideonModulo;
  nome: string;
  descricao: string;
  /** Envia push e notificação aos administradores quando abre com severidade alta. */
  push: boolean;
  defaults: GideonParams;
  avaliar: (dados: GideonDados, params: GideonParams) => GideonSinalCalculado[];
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function num(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : 0;
  return Number.isFinite(n) ? n : 0;
}

export function brl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

export function idadeLegivel(ms: number): string {
  const horas = Math.floor(ms / HOUR);
  if (horas < 24) return plural(Math.max(horas, 1), "hora", "horas");
  return plural(Math.floor(horas / 24), "dia", "dias");
}

/** Soma de dias a uma data AAAA-MM-DD (negativo para voltar). */
export function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Muitos pipelines têm etapas finais que não estão marcadas como perda no CRM
// ("Perdido", "Desqualificado", "Nome sujo"…) ou etapas de espera ("Contato
// futuro"). Lead nelas não está parado: está encerrado ou esperando de propósito.
const ETAPA_ENCERRADA = /perdid|desqualific|descartad|cancelad|reprovad|nome sujo|arquivad|sem interesse|inativ/i;
const ETAPA_ESPERA = /futuro|nutri|stand ?by|pausad|aguardando retorno|geladeira/i;

export type TipoEtapa = "andamento" | "espera" | "encerrada";

/** Tipo deduzido quando a etapa ainda não foi revisada. */
export function sugerirTipoEtapa(stage: Pick<StageRow, "name" | "is_won" | "is_lost">): TipoEtapa {
  if (stage.is_won || stage.is_lost || ETAPA_ENCERRADA.test(stage.name)) return "encerrada";
  if (ETAPA_ESPERA.test(stage.name)) return "espera";
  return "andamento";
}

/** Tipo que vale: o revisado, ou o deduzido. Ganho e perda sempre encerram. */
export function tipoEtapa(stage: StageRow): TipoEtapa {
  if (stage.is_won || stage.is_lost) return "encerrada";
  return stage.stage_kind ?? sugerirTipoEtapa(stage);
}

/** Etapa que encerra o lead: ganho, perda ou marcada como encerrada. */
export function etapaEncerrada(stage: StageRow): boolean {
  return tipoEtapa(stage) === "encerrada";
}

/** Etapa onde o lead espera de propósito (contato futuro, nutrição). */
export function etapaEspera(stage: StageRow): boolean {
  return tipoEtapa(stage) === "espera";
}

/** Primeira etapa aberta de cada pipeline (menor order_index que não encerra o lead). */
export function firstStageByPipeline(stages: StageRow[]): Map<string, StageRow> {
  const result = new Map<string, StageRow>();
  for (const stage of stages) {
    if (stage.is_active === false || etapaEncerrada(stage) || etapaEspera(stage)) continue;
    const current = result.get(stage.pipeline_id);
    if (!current || stage.order_index < current.order_index) result.set(stage.pipeline_id, stage);
  }
  return result;
}

function pipelineName(dados: GideonDados, id: string) {
  return dados.pipelines.find(p => p.id === id)?.name ?? "pipeline";
}

// ─── CRM ─────────────────────────────────────────────────────────────────────

const leadSemAtendimento: GideonRegra = {
  code: "crm.lead_sem_atendimento",
  module: "crm",
  nome: "Lead sem atendimento",
  descricao: "Leads que seguem na primeira etapa do pipeline depois de N horas (sem contar os que recebem a nutrição automática do WhatsApp).",
  push: true,
  defaults: { horas: 4, janela_dias: 14, alta_a_partir_de: 5 },
  avaliar(dados, p) {
    const first = firstStageByPipeline(dados.stages);
    const now = dados.now.getTime();
    const porPipeline = new Map<string, { count: number; oldest: number }>();

    for (const lead of dados.leads) {
      if (!lead.pipeline_id || !lead.stage_id) continue;
      if (first.get(lead.pipeline_id)?.id !== lead.stage_id) continue;
      if (lead.source && ORIGENS_NUTRIDAS.has(lead.source)) continue;
      const age = now - new Date(lead.created_at).getTime();
      if (age < p.horas * HOUR || age > p.janela_dias * DAY) continue;
      const entry = porPipeline.get(lead.pipeline_id) ?? { count: 0, oldest: 0 };
      entry.count++;
      entry.oldest = Math.max(entry.oldest, age);
      porPipeline.set(lead.pipeline_id, entry);
    }

    return Array.from(porPipeline).map(([pipelineId, { count, oldest }]) => ({
      ruleCode: this.code,
      module: this.module,
      severity: count >= p.alta_a_partir_de || oldest >= 2 * DAY ? "alta" : "media",
      fingerprint: `${this.code}:${pipelineId}`,
      title: `${plural(count, "lead sem atendimento", "leads sem atendimento")} em ${pipelineName(dados, pipelineId)}`,
      detail: `Seguem na etapa “${first.get(pipelineId)?.name}” há mais de ${p.horas} h. O mais antigo chegou há ${idadeLegivel(oldest)}.`,
      actionUrl: `/crm?pipeline=${pipelineId}`,
      entityType: "pipeline",
      entityId: pipelineId,
      metrics: { leads: count, horas_mais_antigo: Math.round(oldest / HOUR) },
      tarefa: {
        titulo: `Atender hoje ${plural(count, "lead novo", "leads novos")} em ${pipelineName(dados, pipelineId)}`,
        prazoDias: 0,
        prioridade: "alta",
        para: "pipeline",
      },
    }));
  },
};

const leadsParados: GideonRegra = {
  code: "crm.leads_parados",
  module: "crm",
  nome: "Leads parados",
  descricao: "Leads em andamento que não mudam de etapa há N dias.",
  push: false,
  defaults: { dias: 7, minimo: 3, alta_a_partir_de: 10, janela_dias: 90 },
  avaliar(dados, p) {
    const first = firstStageByPipeline(dados.stages);
    const stageById = new Map(dados.stages.map(s => [s.id, s]));
    const now = dados.now.getTime();
    const porPipeline = new Map<string, Map<string, number>>();

    for (const lead of dados.leads) {
      if (!lead.pipeline_id || !lead.stage_id) continue;
      const stage = stageById.get(lead.stage_id);
      if (!stage || etapaEncerrada(stage) || etapaEspera(stage)) continue;
      if (first.get(lead.pipeline_id)?.id === lead.stage_id) continue; // coberto por "sem atendimento"
      if (now - new Date(lead.created_at).getTime() > p.janela_dias * DAY) continue;
      const last = dados.lastMoveByLead.get(lead.id) ?? lead.created_at;
      if (now - new Date(last).getTime() < p.dias * DAY) continue;
      const stages = porPipeline.get(lead.pipeline_id) ?? new Map<string, number>();
      stages.set(stage.name, (stages.get(stage.name) ?? 0) + 1);
      porPipeline.set(lead.pipeline_id, stages);
    }

    const sinais: GideonSinalCalculado[] = [];
    for (const [pipelineId, stages] of Array.from(porPipeline)) {
      const count = Array.from(stages.values()).reduce((a, b) => a + b, 0);
      if (count < p.minimo) continue;
      const [topStage, topCount] = Array.from(stages).sort((a, b) => b[1] - a[1])[0];
      sinais.push({
        ruleCode: this.code,
        module: this.module,
        severity: count >= p.alta_a_partir_de ? "media" : "baixa",
        fingerprint: `${this.code}:${pipelineId}`,
        title: `${plural(count, "lead parado", "leads parados")} em ${pipelineName(dados, pipelineId)}`,
        detail: `Sem mudar de etapa há mais de ${p.dias} dias. A maior parte está em “${topStage}” (${topCount}).`,
        actionUrl: `/crm?pipeline=${pipelineId}`,
        entityType: "pipeline",
        entityId: pipelineId,
        metrics: { leads: count, etapa_principal: topStage },
        tarefa: {
          titulo: `Dar andamento a ${plural(count, "lead parado", "leads parados")} em ${pipelineName(dados, pipelineId)}`,
          prazoDias: 2,
          prioridade: "media",
          para: "pipeline",
        },
      });
    }
    return sinais;
  },
};

const quedaVolume: GideonRegra = {
  code: "crm.queda_volume_leads",
  module: "crm",
  nome: "Queda no volume de leads",
  descricao: "Leads dos últimos 7 dias contra os 7 dias anteriores.",
  push: true,
  defaults: { queda_pct: 40, base_minima: 10, alta_pct: 60 },
  avaliar(dados, p) {
    const now = dados.now.getTime();
    let atual = 0;
    let anterior = 0;
    for (const lead of dados.leads) {
      const age = now - new Date(lead.created_at).getTime();
      if (age < 7 * DAY) atual++;
      else if (age < 14 * DAY) anterior++;
    }
    if (anterior < p.base_minima) return [];
    const queda = Math.round(((anterior - atual) / anterior) * 100);
    if (queda < p.queda_pct) return [];
    return [{
      ruleCode: this.code,
      module: this.module,
      severity: queda >= p.alta_pct ? "alta" : "media",
      fingerprint: this.code,
      title: `Leads caíram ${queda}% na semana`,
      detail: `Foram ${atual} leads nos últimos 7 dias, contra ${anterior} nos 7 dias anteriores.`,
      actionUrl: "/crm",
      metrics: { atual, anterior, queda_pct: queda },
      tarefa: { titulo: `Entender a queda de ${queda}% nos leads da semana`, prazoDias: 1, prioridade: "media", para: "dono" },
    }];
  },
};

// ─── Tráfego (só contas conectadas) ──────────────────────────────────────────

interface CampaignWindow { spend: number; results: number }

function campaignWindows(dados: GideonDados, fromIso: string, toIso: string): Map<string, CampaignWindow> {
  const result = new Map<string, CampaignWindow>();
  for (const row of dados.metrics) {
    if (row.date < fromIso || row.date > toIso) continue;
    const entry = result.get(row.campaign_id) ?? { spend: 0, results: 0 };
    entry.spend += num(row.spend);
    // `leads` já inclui as conversas iniciadas (extractLeads em meta-api).
    entry.results += num(row.leads);
    result.set(row.campaign_id, entry);
  }
  return result;
}

function leadCampaigns(dados: GideonDados): CampaignRow[] {
  const connected = new Set(dados.accounts.filter(a => a.status === "connected").map(a => a.id));
  return dados.campaigns.filter(c => c.objective === "leads" && c.platform_account_id && connected.has(c.platform_account_id));
}

const gastoSemResultado: GideonRegra = {
  code: "trafego.gasto_sem_resultado",
  module: "trafego",
  nome: "Gasto sem resultado",
  descricao: "Campanha de leads que gastou acima do limite em N dias sem nenhum lead.",
  push: true,
  defaults: { dias: 3, gasto_minimo: 100 },
  avaliar(dados, p) {
    const windows = campaignWindows(dados, shiftDate(dados.today, -(p.dias - 1)), dados.today);
    return leadCampaigns(dados).flatMap(campaign => {
      const w = windows.get(campaign.id);
      if (!w || w.spend < p.gasto_minimo || w.results > 0) return [];
      return [{
        ruleCode: this.code,
        module: this.module,
        severity: "alta" as const,
        fingerprint: `${this.code}:${campaign.id}`,
        title: `${campaign.name} gastou ${brl(w.spend)} sem leads`,
        detail: `Nenhum lead nos últimos ${p.dias} dias. Vale revisar público, criativo e formulário.`,
        actionUrl: "/trafego",
        entityType: "campaign",
        entityId: campaign.id,
        metrics: { gasto: Math.round(w.spend * 100) / 100, dias: p.dias },
        tarefa: { titulo: `Revisar criativo e formulário de ${campaign.name}`, prazoDias: 0, prioridade: "alta", para: "dono" },
      }];
    });
  },
};

const cplSubiu: GideonRegra = {
  code: "trafego.cpl_subiu",
  module: "trafego",
  nome: "CPL subiu",
  descricao: "CPL dos últimos 7 dias contra o CPL dos 21 dias anteriores.",
  push: false,
  defaults: { fator: 1.5, fator_alta: 2, gasto_minimo: 100, leads_base_minimo: 5 },
  avaliar(dados, p) {
    const atual = campaignWindows(dados, shiftDate(dados.today, -6), dados.today);
    const base = campaignWindows(dados, shiftDate(dados.today, -27), shiftDate(dados.today, -7));
    return leadCampaigns(dados).flatMap(campaign => {
      const a = atual.get(campaign.id);
      const b = base.get(campaign.id);
      if (!a || !b || a.spend < p.gasto_minimo || a.results === 0 || b.results < p.leads_base_minimo) return [];
      const cplAtual = a.spend / a.results;
      const cplBase = b.spend / b.results;
      if (cplBase <= 0) return [];
      const ratio = cplAtual / cplBase;
      if (ratio < p.fator) return [];
      const pct = Math.round((ratio - 1) * 100);
      return [{
        ruleCode: this.code,
        module: this.module,
        severity: ratio >= p.fator_alta ? "alta" as const : "media" as const,
        fingerprint: `${this.code}:${campaign.id}`,
        title: `CPL de ${campaign.name} subiu ${pct}%`,
        detail: `${brl(cplAtual)} por lead nos últimos 7 dias, contra ${brl(cplBase)} nas 3 semanas anteriores.`,
        actionUrl: "/trafego",
        entityType: "campaign",
        entityId: campaign.id,
        metrics: { cpl_atual: Math.round(cplAtual * 100) / 100, cpl_base: Math.round(cplBase * 100) / 100, variacao_pct: pct },
        tarefa: { titulo: `Revisar ${campaign.name}: CPL subiu ${pct}%`, prazoDias: 2, prioridade: "media", para: "dono" },
      }];
    });
  },
};

const contaDesatualizada: GideonRegra = {
  code: "trafego.conta_desatualizada",
  module: "trafego",
  nome: "Conta sem sincronizar",
  descricao: "Conta em uso (com gasto nos últimos 28 dias) que não sincroniza há mais de N horas, mesmo com a sincronização automática.",
  push: true,
  defaults: { horas: 36 },
  avaliar(dados, p) {
    const now = dados.now.getTime();
    // Só contas em uso: as que tiveram gasto nos últimos 28 dias.
    const contaDaCampanha = new Map(dados.campaigns.map(c => [c.id, c.platform_account_id]));
    const emUso = new Set<string>();
    for (const row of dados.metrics) if (num(row.spend) > 0) { const conta = contaDaCampanha.get(row.campaign_id); if (conta) emUso.add(conta); }
    return dados.accounts.flatMap(account => {
      if (account.status !== "connected" || !emUso.has(account.id)) return [];
      const last = account.last_sync_at ? new Date(account.last_sync_at).getTime() : 0;
      const age = now - last;
      if (age < p.horas * HOUR) return [];
      return [{
        ruleCode: this.code,
        module: this.module,
        severity: "alta" as const,
        fingerprint: `${this.code}:${account.id}`,
        title: `${account.account_name} não sincroniza ${last ? `há ${idadeLegivel(age)}` : "desde a conexão"}`,
        detail: "A sincronização automática não conseguiu atualizar essa conta. Confira em Marketing → Integrações e, se pedir, reconecte.",
        actionUrl: "/marketing/integracoes",
        entityType: "ad_account",
        entityId: account.id,
        metrics: { horas_sem_sync: last ? Math.round(age / HOUR) : null },
        tarefa: { titulo: `Conferir a conta ${account.account_name} em Integrações`, prazoDias: 0, prioridade: "alta", para: "dono" },
      }];
    });
  },
};

// ─── Financeiro (agência) ────────────────────────────────────────────────────

const receitasVencidas: GideonRegra = {
  code: "financeiro.receitas_vencidas",
  module: "financeiro",
  nome: "Receitas vencidas",
  descricao: "Receitas pendentes com vencimento antes de hoje.",
  // O lembrete de cobrança já sai pelos alertas do ciclo do cliente.
  push: false,
  defaults: { alta_dias: 7 },
  avaliar(dados, p) {
    const vencidas = dados.overdueRevenues.filter(r => r.due_date && r.due_date < dados.today);
    if (vencidas.length === 0) return [];
    const total = vencidas.reduce((sum, r) => sum + num(r.amount), 0);
    const oldest = vencidas.map(r => r.due_date as string).sort()[0];
    const dias = Math.round((new Date(`${dados.today}T12:00:00Z`).getTime() - new Date(`${oldest}T12:00:00Z`).getTime()) / DAY);
    return [{
      ruleCode: this.code,
      module: this.module,
      severity: dias >= p.alta_dias ? "alta" : "media",
      fingerprint: this.code,
      title: `${plural(vencidas.length, "receita vencida", "receitas vencidas")}: ${brl(total)}`,
      detail: `A mais antiga venceu há ${plural(dias, "dia", "dias")}.`,
      actionUrl: "/financeiro",
      metrics: { quantidade: vencidas.length, total: Math.round(total * 100) / 100, dias_mais_antiga: dias },
      tarefa: { titulo: `Cobrar ${plural(vencidas.length, "receita vencida", "receitas vencidas")} (${brl(total)})`, prazoDias: 0, prioridade: "alta", para: "dono" },
    }];
  },
};

// ─── Atribuição ──────────────────────────────────────────────────────────────

const metaSemCampanha: GideonRegra = {
  code: "atribuicao.meta_sem_campanha",
  module: "atribuicao",
  nome: "Leads de anúncio sem campanha",
  descricao: "Leads do Meta nos últimos 30 dias que chegaram sem o nome da campanha.",
  push: false,
  defaults: { pct: 10, minimo: 10 },
  avaliar(dados, p) {
    const since = dados.now.getTime() - 30 * DAY;
    const meta = dados.leads.filter(l => l.source === "meta_lead_ads" && new Date(l.created_at).getTime() >= since);
    if (meta.length < p.minimo) return [];
    const sem = meta.filter(l => !l.campaign_name?.trim()).length;
    const pct = Math.round((sem / meta.length) * 100);
    if (pct < p.pct) return [];
    return [{
      ruleCode: this.code,
      module: this.module,
      severity: pct >= 30 ? "media" : "baixa",
      fingerprint: this.code,
      title: `${pct}% dos leads do Meta sem campanha`,
      detail: `${sem} de ${meta.length} leads dos últimos 30 dias chegaram sem o nome da campanha, então não dá para saber o custo deles.`,
      actionUrl: "/crm",
      metrics: { sem_campanha: sem, total: meta.length, pct },
    }];
  },
};

const etapasSemTipo: GideonRegra = {
  code: "crm.etapas_sem_tipo",
  module: "crm",
  nome: "Etapas para revisar",
  descricao: "Etapas com leads que ainda não dizem ao Gideon se estão em andamento, em espera ou encerradas.",
  push: false,
  defaults: { minimo: 1 },
  avaliar(dados, p) {
    const comLeads = new Set(dados.leads.map(l => l.stage_id));
    const pipelines = new Set(dados.pipelines.map(x => x.id));
    const pendentes = dados.stages.filter(s =>
      s.is_active !== false && !s.stage_kind && !s.is_won && !s.is_lost && pipelines.has(s.pipeline_id) && comLeads.has(s.id));
    if (pendentes.length < p.minimo) return [];
    return [{
      ruleCode: this.code,
      module: this.module,
      severity: "baixa",
      fingerprint: this.code,
      title: `Revise ${plural(pendentes.length, "etapa", "etapas")} do CRM`,
      detail: "Diga quais estão em andamento, em espera ou encerradas. Assim eu só cobro o que precisa andar. Já deixei uma sugestão para cada uma.",
      actionUrl: "gideon:etapas",
      metrics: { etapas: pendentes.length },
    }];
  },
};

export const GIDEON_REGRAS: readonly GideonRegra[] = [
  leadSemAtendimento,
  leadsParados,
  quedaVolume,
  gastoSemResultado,
  cplSubiu,
  contaDesatualizada,
  receitasVencidas,
  metaSemCampanha,
  etapasSemTipo,
];

export interface RegraOverride { code: string; enabled: boolean; params: Record<string, unknown> | null }

/** Junta os padrões com os ajustes salvos em gideon_regras. */
export function resolveRegras(overrides: RegraOverride[]): Array<{ regra: GideonRegra; params: GideonParams }> {
  const byCode = new Map(overrides.map(o => [o.code, o]));
  return GIDEON_REGRAS.flatMap(regra => {
    const override = byCode.get(regra.code);
    if (override && !override.enabled) return [];
    const params: GideonParams = { ...regra.defaults };
    for (const [key, value] of Object.entries(override?.params ?? {})) {
      if (key in params && typeof value === "number" && Number.isFinite(value)) params[key] = value;
    }
    return [{ regra, params }];
  });
}
