import { NextRequest, NextResponse } from "next/server";
import { ROTEIRO_COLUNAS, carregarEventoDoDono, erro, linhaParaRoteiro, requireAoVivoAdmin, validarRoteiro } from "@/lib/aovivo/server";

export const dynamic = "force-dynamic";
type Params = { params: { id: string; itemId: string } };

export async function PATCH(req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Corpo inválido", 400);
  const valido = await validarRoteiro(db, ownerId, evento, body);
  if (!valido.ok) return erro(valido.error, 400);
  const { data, error } = await db
    .from("aovivo_roteiro")
    .update(valido.row)
    .eq("id", params.itemId)
    .eq("evento_id", evento.id)
    .select(ROTEIRO_COLUNAS)
    .single();
  if (error) return erro(error.message);
  return NextResponse.json({ item: linhaParaRoteiro(data) });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);
  const { error } = await db.from("aovivo_roteiro").delete().eq("id", params.itemId).eq("evento_id", evento.id);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
