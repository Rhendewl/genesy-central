export interface MembroMaterial {
  id: string;
  aula_id: string;
  tipo: "arquivo" | "link";
  titulo: string;
  url: string | null;
  storage_path: string | null;
  nome_arquivo: string | null;
  tamanho_bytes: number | null;
  ordem: number;
}

export interface MembroAula {
  id: string;
  curso_id: string;
  modulo_id: string;
  titulo: string;
  descricao: string | null;
  video_url: string | null;
  duracao_min: number | null;
  ordem: number;
  publicado: boolean;
  materiais: MembroMaterial[];
}

export interface MembroModulo {
  id: string;
  curso_id: string;
  titulo: string;
  descricao: string | null;
  capa_url: string | null;
  /** Linha menor da capa (opcional). */
  capa_texto?: string | null;
  /** Palavras em destaque na capa (opcional). */
  capa_destaque?: string | null;
  ordem: number;
  publicado: boolean;
  aulas: MembroAula[];
}

export interface MembroCurso {
  id: string;
  titulo: string;
  descricao: string | null;
  capa_url: string | null;
  banner_url: string | null;
  ordem: number;
  publicado: boolean;
  modulos: MembroModulo[];
}

export interface MembroConfig {
  nome_area: string;
  link_comunidade: string | null;
  link_suporte: string | null;
}

export interface MembroAluno {
  id: string;
  nome: string;
  email: string;
  ativo: boolean;
  senha_alterada_em: string | null;
  ultimo_acesso_em: string | null;
  created_at: string;
}

export const DEFAULT_MEMBRO_CONFIG: MembroConfig = {
  nome_area: "Genesy Academy",
  link_comunidade: null,
  link_suporte: null,
};
