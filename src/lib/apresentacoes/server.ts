import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { isAdministrativeMember } from "@/lib/user-access";
import {
  EDICOES_MODELO_PADRAO,
  normalizarDados,
  normalizarDiag,
  normalizarEdicoes,
  normalizarPremissas,
} from "./calc";
import type { ApModelo, ApPremissas, Apresentacao } from "./types";

export type ApDb = ReturnType<typeof createAdminSupabaseClient>;

export const BUCKET_APRESENTACOES = "apresentacoes-midia";

/** Rotas do módulo: só dono, admin ou sócio ativo da equipe. */
export async function requireApresentacoesAdmin(): Promise<
  { db: ApDb; ownerId: string; userId: string } | { response: NextResponse }
> {
  const session = await createServerSupabaseClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return { response: NextResponse.json({ error: "Não autenticado" }, { status: 401 }) };
  const db = createAdminSupabaseClient();
  const { data } = await db
    .from("user_profiles")
    .select("owner_id, role, job_title, is_active")
    .eq("auth_user_id", user.id);
  const profile = (data ?? []).find((item) => item.is_active) ?? null;
  if (!profile || !isAdministrativeMember(profile, profile.owner_id === user.id)) {
    return { response: NextResponse.json({ error: "Acesso restrito a administradores" }, { status: 403 }) };
  }
  return { db, ownerId: profile.owner_id as string, userId: user.id };
}

export const AP_COLUNAS = "id, cliente, dados, diag, edicoes, created_at, updated_at";

export function linhaParaApresentacao(row: Record<string, unknown>): Apresentacao {
  return {
    id: String(row.id),
    cliente: String(row.cliente ?? ""),
    dados: normalizarDados(row.dados),
    diag: normalizarDiag(row.diag),
    edicoes: normalizarEdicoes(row.edicoes, EDICOES_MODELO_PADRAO),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export async function carregarPremissas(db: ApDb, ownerId: string): Promise<ApPremissas> {
  const { data } = await db.from("apresentacoes_modelo").select("premissas").eq("owner_id", ownerId).maybeSingle();
  return normalizarPremissas(data?.premissas);
}

export const MODELO_COLUNAS = "id, nome, social, edicoes, updated_at";

export function linhaParaModelo(row: Record<string, unknown>): ApModelo {
  return {
    id: String(row.id),
    nome: String(row.nome ?? "Modelo"),
    social: row.social === true,
    edicoes: normalizarEdicoes(row.edicoes, EDICOES_MODELO_PADRAO),
    updated_at: String(row.updated_at ?? ""),
  };
}

/** Modelos da conta. Na primeira vez cria "Padrão" e "Com social media" (a partir do modelo antigo, se houver). */
export async function carregarModelos(db: ApDb, ownerId: string): Promise<ApModelo[]> {
  const { data, error } = await db.from("apresentacoes_modelos").select(MODELO_COLUNAS).eq("owner_id", ownerId).order("created_at");
  if (error) throw new Error(error.message);
  if (data && data.length) return data.map(linhaParaModelo);
  const { data: antigo } = await db.from("apresentacoes_modelo").select("edicoes").eq("owner_id", ownerId).maybeSingle();
  const edicoes = normalizarEdicoes(antigo?.edicoes, EDICOES_MODELO_PADRAO);
  const { data: criados, error: e2 } = await db
    .from("apresentacoes_modelos")
    .insert([
      { owner_id: ownerId, nome: "Padrão", social: false, edicoes },
      { owner_id: ownerId, nome: "Com social media", social: true, edicoes },
    ])
    .select(MODELO_COLUNAS);
  if (e2) throw new Error(e2.message);
  return (criados ?? []).map(linhaParaModelo);
}

export function erro(mensagem: string, status = 500) {
  return NextResponse.json({ error: mensagem }, { status });
}
