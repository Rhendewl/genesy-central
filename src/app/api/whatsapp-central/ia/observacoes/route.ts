import { NextRequest, NextResponse } from "next/server";
import { IA_MAX_OBSERVACAO_CARACTERES, IA_MAX_OBSERVACOES } from "@/lib/whatsapp-central/ia";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

type Db = Extract<Awaited<ReturnType<typeof requireWaAdmin>>, { db: unknown }>["db"];
async function listar(db: Db, ownerId: string) {
  const { data, error } = await db.from("wa_ia_observacoes").select("id, texto, autor, ativo, created_at").eq("owner_id", ownerId).order("created_at", { ascending: true }).limit(300);
  if (error) throw new Error(error.message);
  return { observacoes: data ?? [], limite: IA_MAX_OBSERVACOES };
}

/** Observações do dono para a IA: correções de tom e erros vistos nos atendimentos. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await listar(auth.db, auth.ownerId));
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar");
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId, userId } = auth;
  const body = (await req.json().catch(() => null)) as { texto?: unknown } | null;
  const texto = String(body?.texto ?? "").trim().slice(0, IA_MAX_OBSERVACAO_CARACTERES);
  if (texto.length < 5) return erro("Escreva a observação", 400);
  const { count } = await db.from("wa_ia_observacoes").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).eq("ativo", true);
  if ((count ?? 0) >= IA_MAX_OBSERVACOES) return erro(`Já são ${IA_MAX_OBSERVACOES} observações ativas. Remova ou junte algumas: lista longa demais dilui o que importa.`, 400);
  const { error } = await db.from("wa_ia_observacoes").insert({ owner_id: ownerId, texto, autor: userId });
  if (error) return erro(error.message);
  return NextResponse.json(await listar(db, ownerId));
}

export async function DELETE(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!id) return erro("Dados inválidos", 400);
  const { error } = await db.from("wa_ia_observacoes").delete().eq("id", id).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  return NextResponse.json(await listar(db, ownerId));
}
