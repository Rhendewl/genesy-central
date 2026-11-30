import { NextRequest, NextResponse } from "next/server";
import { requireMembrosAdmin } from "@/lib/membros/server";
import { isMembroRecurso, RECURSO_TABELA } from "@/lib/membros/admin-resources";

export const dynamic = "force-dynamic";

/** Recebe a lista de ids na nova ordem e grava a posição de cada um. */
export async function POST(req: NextRequest) {
  const auth = await requireMembrosAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;

  const body = (await req.json().catch(() => null)) as { recurso?: string; ids?: unknown } | null;
  if (!body?.recurso || !isMembroRecurso(body.recurso) || !Array.isArray(body.ids)) {
    return NextResponse.json({ error: "Corpo inválido" }, { status: 400 });
  }
  const ids = body.ids.filter((id): id is string => typeof id === "string").slice(0, 500);
  const tabela = RECURSO_TABELA[body.recurso];

  const results = await Promise.all(
    ids.map((id, ordem) => db.from(tabela).update({ ordem }).eq("id", id).eq("owner_id", ownerId)),
  );
  const error = results.find((result) => result.error)?.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
