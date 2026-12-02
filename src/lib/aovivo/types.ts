// Tipos do módulo Ao Vivo (sessões programadas de um vídeo gravado).

export type AgendaModo = "fixos" | "intervalo";

export interface AoVivoAgenda {
  modo: AgendaModo;
  /** Dias da semana (0 = domingo … 6 = sábado). */
  dias: number[];
  /** Horários "HH:MM" (modo fixos). */
  horarios: string[];
  /** Minutos entre sessões (modo intervalo). */
  intervaloMin: number;
  /** Janela do modo intervalo, "HH:MM". */
  janelaInicio: string;
  janelaFim: string;
}

export interface AoVivoEvento {
  id: string;
  slug: string;
  titulo: string;
  descricao: string;
  apresentador_nome: string;
  video_url: string;
  video_duracao_seg: number;
  tema_padrao: "claro" | "escuro";
  selo: string;
  agenda: AoVivoAgenda;
  tolerancia_min: number;
  fechar_inscricao_min: number;
  crm_pipeline_id: string | null;
  crm_stage_id: string | null;
  publicado: boolean;
  created_at: string;
  updated_at: string;
}

export type RoteiroTipo = "mensagem" | "fixar" | "desafixar";

export interface AoVivoRoteiroItem {
  id: string;
  evento_id: string;
  segundo: number;
  tipo: RoteiroTipo;
  autor_tipo: "apresentador" | "membro";
  autor_profile_id: string | null;
  autor_nome: string;
  selo: string | null;
  texto: string;
  botao_texto: string | null;
  botao_url: string | null;
}

export interface AoVivoSessao {
  id: string;
  evento_id: string;
  inicio: string;
  fim: string;
}

/** Mensagem como aparece no chat (reais e do roteiro, misturadas por horário). */
export interface ChatMensagem {
  id: string;
  autor: string;
  selo: string | null;
  texto: string;
  em: string;
  /** Só no painel: a mensagem veio do roteiro. */
  programada?: boolean;
  /** Só no painel / para a própria pessoa. */
  minha?: boolean;
}

export interface Fixado {
  autor: string;
  texto: string;
  botaoTexto: string | null;
  botaoUrl: string | null;
}

export type EstadoAcesso = "espera" | "sala" | "atrasado" | "encerrada";
