// Central do WhatsApp — tipos compartilhados entre servidor e painel.

export type WaModo = "simulacao" | "ativo";
export type WaMidiaTipo = "imagem" | "video" | "documento";
export type WaModeloStatus = "rascunho" | "em_analise" | "aprovado" | "recusado";
export type WaModeloCategoria = "marketing" | "utilidade";
export type WaDisparoStatus = "rascunho" | "agendado" | "enviando" | "concluido" | "pausado" | "cancelado";
export type WaAutomacaoStatus = "rascunho" | "ativa" | "pausada";
export type WaGatilhoTipo = "lead_novo" | "entrou_etapa" | "tag_adicionada" | "mensagem_recebida" | "sem_resposta" | "fora_horario";
export type WaMensagemStatus =
  | "fila" | "processando" | "aguardando_aprovacao" | "simulada" | "enviada" | "entregue" | "lida" | "recebida" | "falhou" | "pulada" | "cancelada";
export type WaMensagemOrigem = "disparo" | "automacao" | "manual" | "lead" | "ia" | "lembrete";

export interface WaConfig {
  modo: WaModo;
  provedor: string | null;
  numero: string | null;
  remetente: string;
  hora_inicio: number;
  hora_fim: number;
  envia_domingo: boolean;
  max_por_minuto: number;
  limite_contato_dia: number;
  /** Conexão com a API oficial da Meta. O token nunca sai do servidor. */
  waba_id: string | null;
  phone_number_id: string | null;
  tem_token: boolean;
  nome_verificado: string | null;
  qualidade: string | null;
  conectado_em: string | null;
  conexao_erro: string | null;
  /** Preço por mensagem entregue (R$), informado pela conta a partir da tabela da Meta. */
  preco_marketing: number | null;
  preco_utilidade: number | null;
  preco_servico: number | null;
}

export const WA_CONFIG_PADRAO: WaConfig = {
  modo: "simulacao",
  provedor: null,
  numero: null,
  remetente: "",
  hora_inicio: 9,
  hora_fim: 19,
  envia_domingo: true,
  max_por_minuto: 20,
  limite_contato_dia: 3,
  waba_id: null,
  phone_number_id: null,
  tem_token: false,
  nome_verificado: null,
  qualidade: null,
  conectado_em: null,
  conexao_erro: null,
  preco_marketing: null,
  preco_utilidade: null,
  preco_servico: null,
};

export interface WaMidia {
  midia_tipo: WaMidiaTipo | null;
  midia_url: string | null;
  midia_nome: string | null;
}

export interface WaModelo extends WaMidia {
  id: string;
  nome: string;
  categoria: WaModeloCategoria;
  corpo: string;
  status: WaModeloStatus;
  motivo_recusa: string | null;
  origem: "manual" | "disparo" | "automacao" | "produto";
  resposta_rapida: boolean;
  /** Categoria da resposta rápida (ex.: "Objeções"). Só vale para respostas rápidas. */
  grupo?: string | null;
  created_at: string;
  updated_at: string;
}

/** Filtros do público, iguais aos do CRM: OU dentro da categoria, E entre categorias. */
export interface WaFiltros {
  pipeline_ids: string[];
  stage_ids: string[];
  perfis: string[];
  tags: string[];
  origens: string[];
  campanhas: string[];
  responsaveis: string[];
}

export const WA_FILTROS_VAZIOS: WaFiltros = { pipeline_ids: [], stage_ids: [], perfis: [], tags: [], origens: [], campanhas: [], responsaveis: [] };

export interface WaPublicoResumo {
  leads: number;
  destinatarios: number;
  sem_whatsapp: number;
  repetidos: number;
  pediram_para_parar: number;
  dentro_da_janela: number;
  fora_da_janela: number;
  amostra: { nome: string; phone: string }[];
}

/** O que acontece no CRM com cada lead depois que a mensagem do disparo sai. */
export interface WaDisparoAcoes {
  mover_para_stage_id: string | null;
  lembrete: { titulo: string; quando: string } | null;
  /** Nome da etiqueta do CRM que o lead ganha. */
  etiqueta: string | null;
}
export const WA_DISPARO_ACOES_VAZIAS: WaDisparoAcoes = { mover_para_stage_id: null, lembrete: null, etiqueta: null };

export interface WaDisparo extends WaMidia {
  id: string;
  nome: string;
  filtros: WaFiltros;
  modelo_id: string | null;
  corpo: string;
  status: WaDisparoStatus;
  agendado_para: string | null;
  ritmo_por_minuto: number;
  total: number;
  iniciado_em: string | null;
  concluido_em: string | null;
  created_at: string;
  acoes: WaDisparoAcoes;
  /** Objetivo do disparo: o produto que a IA vai vender a quem responder. Null = serviço mensal. */
  produto_id: string | null;
}

export interface WaFunil {
  total: number;
  na_fila: number;
  aguardando_aprovacao: number;
  enviadas: number;
  entregues: number;
  lidas: number;
  respondidas: number;
  falhas: number;
  puladas: number;
}

export interface WaPasso extends WaMidia {
  id: string;
  corpo: string;
  /** Espera antes deste passo, contada do passo anterior (ou do gatilho). */
  atraso_minutos: number;
  /** Fora do horário de envio, espera a próxima abertura. */
  respeitar_horario: boolean;
  modelo_id: string | null;
}

export interface WaGatilhoConfig {
  pipeline_ids?: string[];
  stage_ids?: string[];
  origens?: string[];
  perfis?: string[];
  tag_ids?: string[];
  palavras?: string[];
  dias?: number;
}

export interface WaAutomacao {
  id: string;
  nome: string;
  status: WaAutomacaoStatus;
  gatilho_tipo: WaGatilhoTipo;
  gatilho_config: WaGatilhoConfig;
  passos: WaPasso[];
  parar_ao_responder: boolean;
  created_at: string;
  updated_at: string;
}

export interface WaAutomacaoMetricas {
  entraram: number;
  concluiram: number;
  responderam: number;
  envios: number;
  falhas: number;
}

export interface WaContato {
  id: string;
  phone: string;
  nome: string;
  lead_id: string | null;
  opt_in_at: string | null;
  opt_in_origem: string | null;
  opt_out_at: string | null;
  opt_out_motivo: string | null;
  last_inbound_at: string | null;
  last_outbound_at: string | null;
  assumido_por: string | null;
  assumido_em: string | null;
  nao_lidas: number;
  ultima_previa: string | null;
  ultima_em: string | null;
  ia_estado?: WaIaEstado | null;
  ia_ficha?: WaIaFicha | null;
  ia_resumo?: string | null;
  ia_motivo?: string | null;
  ia_transferida_em?: string | null;
  /** Linha de produto em que a conversa está (null = serviço mensal). */
  ia_produto_id?: string | null;
  /** Produto com pagamento antes de marcar: aguardando_comprovante, em_validacao, nao_localizado ou confirmado. */
  ia_pagamento?: string | null;
}

export interface WaMensagem extends WaMidia {
  id: string;
  contato_id: string;
  direcao: "saida" | "entrada";
  origem: WaMensagemOrigem;
  disparo_id: string | null;
  automacao_id: string | null;
  corpo: string;
  status: WaMensagemStatus;
  motivo: string | null;
  agendada_para: string;
  enviada_em: string | null;
  created_at: string;
}

export const GATILHO_ROTULO: Record<WaGatilhoTipo, string> = {
  lead_novo: "Lead novo",
  entrou_etapa: "Entrou na etapa",
  tag_adicionada: "Ganhou etiqueta",
  mensagem_recebida: "Mensagem recebida",
  sem_resposta: "Sem resposta",
  fora_horario: "Fora do horário",
};

export const PERFIL_ROTULO: Record<string, string> = {
  corretor: "Corretor",
  imobiliaria: "Imobiliária",
  construtora: "Construtora/Incorporadora",
};

// ── Atendimento por IA ────────────────────────────────────────────────────────

export type WaIaEstado = "ativa" | "nutricao" | "transferida";
export type WaIaDecisao = "continuar" | "qualificado" | "nao_qualificado" | "encaminhar";
export type WaIaPerfilQualificavel = "imobiliaria" | "construtora" | "corretor";
export type WaIaPerfil = "imobiliaria" | "construtora" | "corretor" | "outro" | "desconhecido";

/** Ficha de qualificação que a IA preenche durante a conversa. */
export interface WaIaFicha {
  perfil: WaIaPerfil;
  empresa: string;
  cidade: string;
  investe_trafego: "acima" | "abaixo" | "nao_investe" | "desconhecido";
  investimento_informado: string;
  /** Quanto o lead disse investir em tráfego por mês, em reais. É com este número que o servidor compara com o mínimo do perfil. */
  investimento_valor: number | null;
  aceita_investimento: "sim" | "nao" | "desconhecido";
  /** O lead disse, depois de saber o mínimo do perfil, que não tem como chegar a essa verba de anúncios. */
  sem_verba: boolean;
  /** Na linha de um produto (ex.: consultoria avulsa): o lead aceitou comprar? */
  aceita_produto: "sim" | "nao" | "desconhecido";
  necessidade: string;
  observacoes: string;
}

export const WA_IA_FICHA_VAZIA: WaIaFicha = {
  perfil: "desconhecido", empresa: "", cidade: "", investe_trafego: "desconhecido", investimento_informado: "", investimento_valor: null, aceita_investimento: "desconhecido", sem_verba: false, aceita_produto: "desconhecido", necessidade: "", observacoes: "",
};

export interface WaIaConfig {
  ativa: boolean;
  nome: string;
  apresentacao: string;
  /** Texto longo: quem ela é (história, papel na equipe, jeito). */
  sobre: string;
  instrucoes: string;
  base_conhecimento: string;
  exemplos: string;
  perfis_qualificados: string[];
  /** Mínimo antigo, único. Mantido como reserva para perfis sem valor próprio. */
  trafego_minimo: number;
  /** Mínimo de tráfego pago por mês para cada perfil (R$). */
  trafego_minimo_por_perfil: Record<WaIaPerfilQualificavel, number>;
  servico_minimo: number;
  servico_maximo: number;
  stage_ids: string[];
  stage_em_contato_id: string | null;
  stage_qualificado_id: string | null;
  stage_nutricao_id: string | null;
  atende_sem_lead: boolean;
  so_no_horario: boolean;
  espera_segundos: number;
  max_respostas_dia: number;
}

export interface WaIaResposta {
  mensagens: string[];
  decisao: WaIaDecisao;
  motivo: string;
  resumo: string;
  ficha: WaIaFicha;
  /** Em qual linha a conversa ficou: id do produto, ou null para o serviço mensal. */
  linha: string | null;
  /** O lead escolheu um horário da agenda: a plataforma marca a reunião. */
  reuniao: { inicio: string; formato: "meet" | "presencial"; email: string | null } | null;
  /** O lead pediu os dados de pagamento outra vez: a plataforma reenvia o texto do cadastro. */
  reenviarPagamento?: boolean;
  /** O lead disse que pagou: uma pessoa é avisada para verificar se o valor entrou. */
  informouPagamento?: boolean;
}

export const IA_ESTADO_ROTULO: Record<WaIaEstado, string> = { ativa: "Em qualificação", nutricao: "Em nutrição", transferida: "Passado para uma pessoa" };
