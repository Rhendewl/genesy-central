
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { isAdministrativeMember } from "@/lib/user-access";
import { membrosBasePath } from "./host";
import { parsePreviewProgress, PREVIEW_PROGRESS_COOKIE } from "./preview-progress";
import { buildCatalogTree } from "./progress";
import { DEFAULT_MEMBRO_CONFIG, type MembroAluno, type MembroConfig, type MembroCurso } from "./types";

export type AdminDb = ReturnType<typeof createAdminSupabaseClient>;

export const BUCKET_CAPAS = "membros-capas";
export const BUCKET_MATERIAIS = "membros-materiais";

export function getMembrosBase(): string {
  const h = headers();
  return membrosBasePath(h.get("x-forwarded-host") ?? h.get("host"));
}

async function teamProfile(db: AdminDb, userId: string) {
  const { data } = await db
    .from("user_profiles")
    .select("owner_id, role, job_title, is_active")
    .eq("auth_user_id", userId);
  const profile = (data ?? []).find((item) => item.is_active) ?? null;
  if (!profile) return null;
  const isOwner = profile.owner_id === userId;
  return { ownerId: profile.owner_id as string, isAdmin: isAdministrativeMember(profile, isOwner) };
}

/** Rotas de administração: só dono, admin ou sócio ativo da equipe. */
export async function requireMembrosAdmin(): Promise<
  { db: AdminDb; ownerId: string; userId: string } | { response: NextResponse }
> {
  const session = await createServerSupabaseClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) return { response: NextResponse.json({ error: "Não autenticado" }, { status: 401 }) };
  const db = createAdminSupabaseClient();
  const profile = await teamProfile(db, user.id);
  if (!profile?.isAdmin) {
    return { response: NextResponse.json({ error: "Acesso restrito a administradores" }, { status: 403 }) };
  }
  return { db, ownerId: profile.ownerId, userId: user.id };
}

export interface MembroSession {
  db: AdminDb;
  ownerId: string;
  userId: string;
  email: string;
  /** null quando é um administrador visualizando a área. */
  aluno: MembroAluno | null;
  preview: boolean;
}

/** Sessão da área de membros: aluno ativo ou administrador em modo visualização. */
export const getMembroSession = cache(async (): Promise<MembroSession | null> => {
  const session = await createServerSupabaseClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) return null;
  const db = createAdminSupabaseClient();

  const { data: aluno } = await db
    .from("membros_alunos")
    .select("id, owner_id, nome, email, ativo, senha_alterada_em, ultimo_acesso_em, created_at")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (aluno) {
    if (!aluno.ativo) return null;
    const { owner_id: ownerId, ...rest } = aluno;
    return { db, ownerId, userId: user.id, email: user.email ?? aluno.email, aluno: rest as MembroAluno, preview: false };
  }

  const profile = await teamProfile(db, user.id);
  if (profile?.isAdmin) {
    return { db, ownerId: profile.ownerId, userId: user.id, email: user.email ?? "", aluno: null, preview: true };
  }
  return null;
});

export async function loadMembroConfig(db: AdminDb, ownerId: string): Promise<MembroConfig> {
  const { data } = await db
    .from("membros_config")
    .select("nome_area, link_comunidade, link_suporte")
    .eq("owner_id", ownerId)
    .maybeSingle();
  return { ...DEFAULT_MEMBRO_CONFIG, ...(data ?? {}) };
}

export interface MembroCatalogo {
  cursos: MembroCurso[];
  matriculados: Set<string>;
  concluidas: Set<string>;
  datasConclusao: string[];
  ultimaAulaId: string | null;
  config: MembroConfig;
}

/**
 * Catálogo visto pelo aluno. Alunos só veem conteúdo publicado; o admin em
 * visualização vê tudo (rascunhos aparecem marcados) e tem acesso a todas as
 * formações.
 */
export const loadMembroCatalogo = cache(async (session: MembroSession): Promise<MembroCatalogo> => {
  const { db, ownerId, aluno, preview } = session;

  let cursosQuery = db
    .from("membros_cursos")
    .select("id, titulo, descricao, capa_url, banner_url, ordem, publicado")
    .eq("owner_id", ownerId);
  let modulosQuery = db
    .from("membros_modulos")
    .select("id, curso_id, titulo, descricao, capa_url, capa_texto, capa_destaque, ordem, publicado")
    .eq("owner_id", ownerId);
  let aulasQuery = db
    .from("membros_aulas")
    .select("id, curso_id, modulo_id, titulo, descricao, video_url, duracao_min, ordem, publicado")
    .eq("owner_id", ownerId);
  if (!preview) {
    cursosQuery = cursosQuery.eq("publicado", true);
    modulosQuery = modulosQuery.eq("publicado", true);
    aulasQuery = aulasQuery.eq("publicado", true);
  }

  const [cursosRes, modulosRes, aulasRes, materiaisRes, config] = await Promise.all([
    cursosQuery,
    modulosQuery,
    aulasQuery,
    db
      .from("membros_materiais")
      .select("id, aula_id, tipo, titulo, url, storage_path, nome_arquivo, tamanho_bytes, ordem")
      .eq("owner_id", ownerId),
    loadMembroConfig(db, ownerId),
  ]);

  const cursos = buildCatalogTree(
    cursosRes.data ?? [],
    modulosRes.data ?? [],
    aulasRes.data ?? [],
    // O link do arquivo é gerado sob demanda; o caminho não vai para o cliente.
    (materiaisRes.data ?? []).map((material) => ({ ...material, storage_path: null, url: material.tipo === "link" ? material.url : null })),
  );

  if (!aluno) {
    // Admin em visualização: progresso de teste guardado num cookie.
    const preview = parsePreviewProgress(cookies().get(PREVIEW_PROGRESS_COOKIE)?.value);
    return {
      cursos,
      matriculados: new Set(cursos.map((curso) => curso.id)),
      concluidas: new Set(Object.keys(preview)),
      datasConclusao: Object.values(preview),
      ultimaAulaId: null,
      config,
    };
  }

  const [matriculasRes, progressoRes, ultimaRes] = await Promise.all([
    db.from("membros_matriculas").select("curso_id").eq("aluno_id", aluno.id),
    db.from("membros_progresso").select("aula_id, concluida_em").eq("aluno_id", aluno.id),
    db.from("membros_ultima_aula").select("aula_id").eq("aluno_id", aluno.id).maybeSingle(),
  ]);

  return {
    cursos,
    matriculados: new Set((matriculasRes.data ?? []).map((item) => item.curso_id as string)),
    concluidas: new Set((progressoRes.data ?? []).map((item) => item.aula_id as string)),
    datasConclusao: (progressoRes.data ?? []).map((item) => item.concluida_em as string),
    ultimaAulaId: (ultimaRes.data?.aula_id as string | undefined) ?? null,
    config,
  };
});

/** Confere se o aluno (ou admin em visualização) pode abrir a aula. */
export async function aulaLiberada(session: MembroSession, aulaId: string) {
  const { data: aula } = await session.db
    .from("membros_aulas")
    .select("id, curso_id, publicado, owner_id")
    .eq("id", aulaId)
    .maybeSingle();
  if (!aula || aula.owner_id !== session.ownerId) return null;
  if (session.preview) return aula;
  if (!aula.publicado || !session.aluno) return null;
  const { data: matricula } = await session.db
    .from("membros_matriculas")
    .select("curso_id")
    .eq("aluno_id", session.aluno.id)
    .eq("curso_id", aula.curso_id)
    .maybeSingle();
  return matricula ? aula : null;
}

/** Deixa as matrículas do aluno exatamente iguais à lista de formações. */
export async function syncMatriculas(db: AdminDb, ownerId: string, alunoId: string, cursoIds: string[]) {
  const unique = Array.from(new Set(cursoIds.filter((id) => typeof id === "string")));
  const { data: validos } = unique.length
    ? await db.from("membros_cursos").select("id").eq("owner_id", ownerId).in("id", unique)
    : { data: [] as { id: string }[] };
  const desejados = new Set((validos ?? []).map((curso) => curso.id as string));

  const { data: atuais } = await db.from("membros_matriculas").select("curso_id").eq("aluno_id", alunoId);
  const atuaisSet = new Set((atuais ?? []).map((row) => row.curso_id as string));

  const remover = Array.from(atuaisSet).filter((id) => !desejados.has(id));
  const inserir = Array.from(desejados).filter((id) => !atuaisSet.has(id));
  if (remover.length) {
    const { error } = await db.from("membros_matriculas").delete().eq("aluno_id", alunoId).in("curso_id", remover);
    if (error) throw new Error(error.message);
  }
  if (inserir.length) {
    const { error } = await db.from("membros_matriculas").insert(inserir.map((curso_id) => ({ aluno_id: alunoId, curso_id })));
    if (error) throw new Error(error.message);
  }
}
