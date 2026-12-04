// Tipos do módulo Ao Vivo (sessões programadas de um vídeo gravado).

export interface AoVivoLembretes {
  /** Liga o envio pelo WhatsApp. */
  ativo: boolean;
  confirmacao: boolean;
  dia: boolean;
  hora: boolean;
  inicio: boolean;
}

export interface AoVivoContador {
  /** Mostra quantas pessoas estão assistindo (sempre o número real). */
  mostrar: boolean;
  /** Só mostra a partir deste número de pessoas. */
  minimo: number;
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
  lembretes: AoVivoLembretes;
  meta_pixel_id: string | null;
  webhook_chave: string | null;
  banner_url: string | null;
  beneficios: string[];
  palavras_bloqueadas: string;
  contador: AoVivoContador;
  crm_pipeline_id: string | null;
  crm_stage_id: string | null;
  /** Origem do lead no CRM (crm_lead_origins); null = source "ao_vivo" sem origem cadastrada. */
  crm_origin_id: string | null;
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
  autor_tipo: "apresentador" | "membro" | "extra";
  autor_profile_id: string | null;
  /** Membro da equipe sem login, cadastrado só pelo nome. */
  autor_extra_id: string | null;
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
  /** Só no painel: tinha palavra bloqueada e só quem enviou vê. */
  oculta?: boolean;
}

export interface Fixado {
  autor: string;
  texto: string;
  botaoTexto: string | null;
  botaoUrl: string | null;
}

export type EstadoAcesso = "espera" | "sala" | "encerrada";

/** Linha da aba Inscritos do painel. */
export interface AoVivoInscrito {
  id: string;
  nome: string;
  whatsapp: string;
  email: string | null;
  crm_lead_id: string | null;
  inscrito_em: string;
  sessao_id: string;
  sessao_inicio: string | null;
  entrou_em: string | null;
  assistiu_ate_seg: number;
  clicou_oferta_em: string | null;
  comprou_em: string | null;
  valor_compra: number | null;
}
