// Regras de escrita do conteúdo da área de membros (usadas pelas rotas admin).

export type MembroRecurso = "cursos" | "modulos" | "aulas" | "materiais";

export const RECURSO_TABELA: Record<MembroRecurso, string> = {
  cursos: "membros_cursos",
  modulos: "membros_modulos",
  aulas: "membros_aulas",
  materiais: "membros_materiais",
};

export function isMembroRecurso(value: string): value is MembroRecurso {
  return value in RECURSO_TABELA;
}

type Sanitizer = (value: unknown) => { ok: true; value: unknown } | { ok: false; error: string };

const text = (max: number, required = false): Sanitizer => (value) => {
  if (value === null || value === undefined || value === "") {
    return required ? { ok: false, error: "Preencha o título" } : { ok: true, value: null };
  }
  if (typeof value !== "string") return { ok: false, error: "Texto inválido" };
  const trimmed = value.trim();
  if (!trimmed) return required ? { ok: false, error: "Preencha o título" } : { ok: true, value: null };
  return { ok: true, value: trimmed.slice(0, max) };
};

const url: Sanitizer = (value) => {
  if (value === null || value === undefined || value === "") return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: "Link inválido" };
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  // Aceita o código <iframe> inteiro colado do Panda/Vimeo.
  if (/^<iframe/i.test(trimmed)) return { ok: true, value: trimmed.slice(0, 4000) };
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return { ok: false, error: "Link inválido" };
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: "Link inválido" };
  }
};

const bool: Sanitizer = (value) =>
  typeof value === "boolean" ? { ok: true, value } : { ok: false, error: "Valor inválido" };

const positiveInt: Sanitizer = (value) => {
  if (value === null || value === undefined || value === "") return { ok: true, value: null };
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return { ok: false, error: "Número inválido" };
  return { ok: true, value: Math.round(number) };
};

const tipoMaterial: Sanitizer = (value) =>
  value === "arquivo" || value === "link" ? { ok: true, value } : { ok: false, error: "Tipo inválido" };

const storagePath: Sanitizer = (value) => {
  if (value === null || value === undefined || value === "") return { ok: true, value: null };
  if (typeof value !== "string" || !/^[\w-]+\/[\w./-]+$/.test(value) || value.includes("..")) {
    return { ok: false, error: "Arquivo inválido" };
  }
  return { ok: true, value };
};

export const RECURSO_CAMPOS: Record<MembroRecurso, Record<string, Sanitizer>> = {
  cursos: {
    titulo: text(160, true),
    descricao: text(4000),
    capa_url: url,
    banner_url: url,
    publicado: bool,
  },
  modulos: {
    titulo: text(160, true),
    descricao: text(4000),
    capa_url: url,
    capa_texto: text(120),
    capa_destaque: text(80),
    publicado: bool,
  },
  aulas: {
    titulo: text(200, true),
    descricao: text(20000),
    video_url: url,
    duracao_min: positiveInt,
    publicado: bool,
  },
  materiais: {
    titulo: text(200, true),
    tipo: tipoMaterial,
    url,
    storage_path: storagePath,
    nome_arquivo: text(255),
    tamanho_bytes: positiveInt,
  },
};

/** Campo que aponta para o pai, exigido na criação. */
export const RECURSO_PAI: Record<MembroRecurso, { campo: string; tabela: string } | null> = {
  cursos: null,
  modulos: { campo: "curso_id", tabela: "membros_cursos" },
  aulas: { campo: "modulo_id", tabela: "membros_modulos" },
  materiais: { campo: "aula_id", tabela: "membros_aulas" },
};

export function sanitizeRecurso(
  recurso: MembroRecurso,
  body: Record<string, unknown>,
  { parcial }: { parcial: boolean },
): { ok: true; values: Record<string, unknown> } | { ok: false; error: string } {
  const campos = RECURSO_CAMPOS[recurso];
  const values: Record<string, unknown> = {};
  for (const [campo, sanitize] of Object.entries(campos)) {
    if (!(campo in body)) {
      if (!parcial && campo === "titulo") return { ok: false, error: "Preencha o título" };
      continue;
    }
    const result = sanitize(body[campo]);
    if (!result.ok) return result;
    values[campo] = result.value;
  }
  if (recurso === "materiais" && !parcial) {
    if (values.tipo === "link" && !values.url) return { ok: false, error: "Informe o link" };
    if (values.tipo === "arquivo" && !values.storage_path) return { ok: false, error: "Envie o arquivo" };
    if (values.tipo === "link") values.storage_path = null;
  }
  return { ok: true, values };
}

/** Gera um nome de arquivo seguro para o Storage. */
export function safeFileName(name: string): string {
  const normalized = name.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const dot = normalized.lastIndexOf(".");
  const base = (dot > 0 ? normalized.slice(0, dot) : normalized)
    .replace(/[^\w-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "arquivo";
  const ext = dot > 0 ? normalized.slice(dot + 1).replace(/[^\w]/g, "").slice(0, 10).toLowerCase() : "";
  return ext ? `${base}.${ext}` : base;
}

/** Senha provisória legível: 10 caracteres sem letras ambíguas. */
export function gerarSenhaProvisoria(random: (max: number) => number): string {
  const letras = "abcdefghjkmnpqrstuvwxyz";
  const maiusculas = "ABCDEFGHJKMNPQRSTUVWXYZ";
  const numeros = "23456789";
  const pick = (set: string) => set[random(set.length)];
  const partes = [pick(maiusculas), pick(letras), pick(letras), pick(letras), pick(numeros), pick(numeros), pick(letras), pick(maiusculas), pick(letras), pick(numeros)];
  return partes.join("");
}
