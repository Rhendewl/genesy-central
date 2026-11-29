// ─────────────────────────────────────────────────────────────────────────────
// Catálogo de métricas do Gideon
//
// Fonte única de verdade sobre o que cada número significa, de onde vem e como
// é calculado. O motor de sinais usa estas definições hoje; na Fase 2 o
// diagnóstico com IA recebe este catálogo para não inventar métricas.
// ─────────────────────────────────────────────────────────────────────────────

export type GideonModulo = "crm" | "trafego" | "financeiro" | "atribuicao";
export type GideonUnidade = "brl" | "pct" | "contagem" | "horas" | "dias" | "razao";

export interface GideonMetrica {
  id: string;
  nome: string;
  modulo: GideonModulo;
  unidade: GideonUnidade;
  /** Como calcular, em linguagem simples. */
  formula: string;
  /** Tabelas ou views de origem. */
  fonte: string[];
  /** Direção boa: quando sobe é melhor ou pior. */
  melhor: "maior" | "menor";
  observacao?: string;
}

export const GIDEON_METRICAS: readonly GideonMetrica[] = [
  // CRM
  {
    id: "crm.leads_novos",
    nome: "Leads novos",
    modulo: "crm",
    unidade: "contagem",
    formula: "Leads criados no período, sem contar cópias entre pipelines.",
    fonte: ["gideon_lead_origem"],
    melhor: "maior",
  },
  {
    id: "crm.tempo_primeiro_atendimento",
    nome: "Tempo até o primeiro atendimento",
    modulo: "crm",
    unidade: "horas",
    formula: "Horas entre a criação do lead e a primeira mudança de etapa.",
    fonte: ["leads", "crm_lead_stage_history"],
    melhor: "menor",
    observacao: "Lead que segue na primeira etapa conta como ainda não atendido.",
  },
  {
    id: "crm.leads_parados",
    nome: "Leads parados",
    modulo: "crm",
    unidade: "contagem",
    formula: "Leads em aberto (nem ganhos nem perdidos) sem mudar de etapa há N dias.",
    fonte: ["leads", "crm_stages", "crm_lead_stage_history"],
    melhor: "menor",
  },
  {
    id: "crm.taxa_conversao",
    nome: "Taxa de conversão lead → venda",
    modulo: "crm",
    unidade: "pct",
    formula: "Leads em etapa de ganho ÷ leads criados no período.",
    fonte: ["gideon_lead_origem"],
    melhor: "maior",
    observacao: "Com poucas vendas no período, prefira a contagem absoluta.",
  },
  {
    id: "crm.ticket_medio",
    nome: "Ticket médio",
    modulo: "crm",
    unidade: "brl",
    formula: "Soma do valor das vendas ÷ número de vendas.",
    fonte: ["gideon_lead_origem"],
    melhor: "maior",
  },

  // Tráfego (só contas conectadas)
  {
    id: "trafego.investimento",
    nome: "Investimento",
    modulo: "trafego",
    unidade: "brl",
    formula: "Soma de spend por dia das campanhas das contas conectadas.",
    fonte: ["campaign_metrics", "campaigns", "ad_platform_accounts"],
    melhor: "menor",
  },
  {
    id: "trafego.leads_plataforma",
    nome: "Leads na plataforma",
    modulo: "trafego",
    unidade: "contagem",
    formula: "Leads de formulário mais conversas iniciadas, como a plataforma de anúncios reporta.",
    fonte: ["campaign_metrics"],
    melhor: "maior",
  },
  {
    id: "trafego.cpl",
    nome: "Custo por lead (CPL)",
    modulo: "trafego",
    unidade: "brl",
    formula: "Investimento ÷ leads na plataforma.",
    fonte: ["campaign_metrics"],
    melhor: "menor",
  },
  {
    id: "trafego.cpl_variacao",
    nome: "Variação do CPL",
    modulo: "trafego",
    unidade: "razao",
    formula: "CPL dos últimos 7 dias ÷ CPL dos 21 dias anteriores.",
    fonte: ["campaign_metrics"],
    melhor: "menor",
  },
  {
    id: "trafego.custo_por_venda",
    nome: "Custo por venda",
    modulo: "trafego",
    unidade: "brl",
    formula: "Investimento da campanha ÷ leads dela que chegaram a uma etapa de ganho.",
    fonte: ["campaign_metrics", "gideon_lead_origem"],
    melhor: "menor",
  },
  {
    id: "trafego.roas_crm",
    nome: "Retorno sobre o investimento (CRM)",
    modulo: "trafego",
    unidade: "razao",
    formula: "Receita lançada dos leads da campanha ÷ investimento da campanha.",
    fonte: ["campaign_metrics", "gideon_lead_origem", "revenues"],
    melhor: "maior",
  },

  // Financeiro (da agência)
  {
    id: "financeiro.receita_prevista",
    nome: "Receita prevista",
    modulo: "financeiro",
    unidade: "brl",
    formula: "Receitas pendentes com vencimento no período.",
    fonte: ["revenues"],
    melhor: "maior",
  },
  {
    id: "financeiro.receita_vencida",
    nome: "Receita vencida",
    modulo: "financeiro",
    unidade: "brl",
    formula: "Receitas pendentes com vencimento antes de hoje (horário de Fortaleza).",
    fonte: ["revenues"],
    melhor: "menor",
  },

  // Atribuição
  {
    id: "atribuicao.leads_rastreados",
    nome: "Leads com origem rastreada",
    modulo: "atribuicao",
    unidade: "pct",
    formula: "Leads de anúncio com campanha identificada ÷ leads de anúncio.",
    fonte: ["gideon_lead_origem"],
    melhor: "maior",
  },
] as const;

export function metricaPorId(id: string): GideonMetrica | undefined {
  return GIDEON_METRICAS.find(m => m.id === id);
}
