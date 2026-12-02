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
import type { ApModelo, Apresentacao } from "./types";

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

export async function carregarModelo(db: ApDb, ownerId: string): Promise<ApModelo> {
  const { data } = await db.from("apresentacoes_modelo").select("edicoes, premissas").eq("owner_id", ownerId).maybeSingle();
  return {
    edicoes: data ? normalizarEdicoes(data.edicoes, EDICOES_MODELO_PADRAO) : structuredClone(EDICOES_MODELO_PADRAO),
    premissas: normalizarPremissas(data?.premissas),
  };
}

export function erro(mensagem: string, status = 500) {
  return NextResponse.json({ error: mensagem }, { status });
}
