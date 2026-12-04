import { NextRequest, NextResponse } from "next/server";
import { erro, linhaParaPasta, requireLpAdmin } from "@/lib/lp/server";

export const dynamic = "force-dynamic";

type Params = { params: { id: string } };

export async function PATCH(req: NextRequest, { params }: Params) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { nome?: string } | null;
  const nome = (body?.nome ?? "").trim().slice(0, 80);
  if (!nome) return erro("Dê um nome à pasta", 400);
  const { data, error } = await db.from("lp_pastas").update({ nome }).eq("id", params.id).eq("owner_id", ownerId).select("id, nome, agency_client_id, created_at").maybeSingle();
  if (error) return erro(error.message);
  if (!data) return erro("Pasta não encontrada", 404);
  return NextResponse.json({ pasta: linhaParaPasta(data) });
}

/** Só exclui pasta vazia: as páginas (e os leads delas) saem uma a uma, de propósito. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { count } = await db.from("lp_paginas").select("id", { count: "exact", head: true }).eq("pasta_id", params.id).eq("owner_id", ownerId);
  if ((count ?? 0) > 0) return erro("Exclua ou mova as páginas desta pasta antes de excluir a pasta", 409);
  const { error } = await db.from("lp_pastas").delete().eq("id", params.id).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
