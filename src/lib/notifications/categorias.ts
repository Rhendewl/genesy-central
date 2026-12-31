// Tipos de aviso que o administrador liga e desliga por usuário (Configurações → Usuários → Notificações).
// Ficam em user_profiles: avisos_ativos (chave geral) e avisos_desligados (tipos desligados).
// Tipo novo nasce ligado para todo mundo. Sem "use client": usado no servidor e na tela.

export type CategoriaAviso =
  | "crm_leads" | "crm_automacoes" | "crm_lembretes"
  | "whatsapp_respostas" | "whatsapp_ia" | "whatsapp_conexao"
  | "clientes_contratos" | "clientes_pagamentos" | "clientes_nps" | "clientes_analise" | "clientes_vendas"
  | "trafego_saldo" | "trafego_token"
  | "tarefas" | "onboarding" | "gideon" | "agentes";

interface OpcaoDeAviso {
  key: CategoriaAviso;
  grupo: string;
  label: string;
  descricao: string;
  /** Papéis que recebem este aviso. Sem a lista, qualquer pessoa da equipe pode receber. */
  papeis?: string[];
}

export const CATEGORIAS_DE_AVISO: OpcaoDeAviso[] = [
  { key: "crm_leads", grupo: "CRM", label: "Leads", descricao: "Lead novo ou que mudou de etapa, quando a pessoa é a responsável" },
  { key: "crm_automacoes", grupo: "CRM", label: "Automações do CRM", descricao: "Avisos criados pelas automações" },
  { key: "crm_lembretes", grupo: "CRM", label: "Lembretes de lead", descricao: "Lembretes que a própria pessoa marcou" },
  { key: "whatsapp_respostas", grupo: "WhatsApp", label: "Respostas de contatos", descricao: "Quando alguém responde na Central do WhatsApp", papeis: ["admin"] },
  { key: "whatsapp_ia", grupo: "WhatsApp", label: "Atendimento da IA", descricao: "Lead qualificado, reunião, pagamento e pedido de ajuda", papeis: ["admin"] },
  { key: "whatsapp_conexao", grupo: "WhatsApp", label: "WhatsApp desconectado", descricao: "Quando o número cai e as mensagens param", papeis: ["admin"] },
  { key: "clientes_contratos", grupo: "Clientes", label: "Contratos", descricao: "Contratos perto de vencer", papeis: ["admin"] },
  { key: "clientes_pagamentos", grupo: "Clientes", label: "Pagamentos", descricao: "Pagamentos previstos e atrasados", papeis: ["admin"] },
  { key: "clientes_nps", grupo: "Clientes", label: "NPS", descricao: "Respostas da pesquisa de satisfação", papeis: ["admin"] },
  { key: "clientes_analise", grupo: "Clientes", label: "Análise comercial", descricao: "Quando um corretor responde a análise", papeis: ["admin"] },
  { key: "clientes_vendas", grupo: "Clientes", label: "Imóveis vendidos", descricao: "Vendas registradas pelos corretores dos clientes", papeis: ["admin"] },
  { key: "trafego_saldo", grupo: "Tráfego", label: "Saldo das contas", descricao: "Saldo de anúncios baixo", papeis: ["admin", "trafego"] },
  { key: "trafego_token", grupo: "Tráfego", label: "Conexão com a Meta", descricao: "Conexão perto de vencer", papeis: ["admin"] },
  { key: "tarefas", grupo: "Equipe", label: "Tarefas", descricao: "Tarefa atribuída, movida, concluída ou no prazo" },
  { key: "onboarding", grupo: "Equipe", label: "Onboarding", descricao: "Tarefas e comentários de onboarding" },
  { key: "gideon", grupo: "Assistentes", label: "Gideon", descricao: "Alertas e diagnósticos" },
  { key: "agentes", grupo: "Assistentes", label: "Alfred e Bruce", descricao: "Respostas dos agentes", papeis: ["admin"] },
];

export const categoriasDoPapel = (papel: string) =>
  CATEGORIAS_DE_AVISO.filter(({ papeis }) => !papeis || papeis.includes(papel));

const POR_ORIGEM: Record<string, CategoriaAviso> = {
  client_contract: "clientes_contratos",
  client_payment: "clientes_pagamentos",
  client_payment_overdue: "clientes_pagamentos",
  nps_response: "clientes_nps",
  commercial_analysis_response: "clientes_analise",
  marketing_vgv_sale: "clientes_vendas",
  meta_token: "trafego_token",
  portal_balance: "trafego_saldo",
  gideon: "gideon",
  agentes: "agentes",
};

/** Tipo de um aviso operacional a partir da origem e do evento. Origem desconhecida só obedece à chave geral. */
export function categoriaDoAviso(source: string, eventId: string): CategoriaAviso | undefined {
  if (source === "whatsapp_central") return eventId.startsWith("wa-central-resposta:") ? "whatsapp_respostas" : "whatsapp_ia";
  if (source === "whatsapp_nurture") return eventId.startsWith("whatsapp-session-down:") ? "whatsapp_conexao" : "whatsapp_respostas";
  return POR_ORIGEM[source];
}

/**
 * O que uma pessoa com o acesso pausado continua recebendo: tudo sobre os leads e as tarefas dela.
 * Avisos da empresa (clientes, dinheiro, WhatsApp da conta) param durante a pausa.
 */
const SEGUEM_NA_PAUSA: CategoriaAviso[] = ["crm_leads", "crm_automacoes", "crm_lembretes", "gideon", "tarefas", "onboarding"];

export const COLUNAS_DE_AVISO = "is_active, pausado_em, avisos_ativos, avisos_desligados";

export interface PreferenciaDeAviso {
  is_active?: boolean | null;
  pausado_em?: string | null;
  avisos_ativos?: boolean | null;
  avisos_desligados?: string[] | null;
}

/** Desativado não recebe nada; pausado recebe só o que é dele. */
export function recebeAviso(perfil: PreferenciaDeAviso, categoria?: CategoriaAviso) {
  if (perfil.avisos_ativos === false) return false;
  if (perfil.is_active === false && !(perfil.pausado_em && categoria && SEGUEM_NA_PAUSA.includes(categoria))) return false;
  return !categoria || !(perfil.avisos_desligados ?? []).includes(categoria);
}
