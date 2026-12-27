import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro } from "@/lib/ritmo/servidor";

type Params = { params: Promise<{ id: string }> };

/** O caminhão do canteiro passou: a rodada foi apresentada e não entra de novo. */
export const PATCH = (_req: NextRequest, { params }: Params) => comAcesso(async ({ db, pessoa }) => {
  const { id } = await params;
  const { data, error } = await db.from("ritmo_rodadas").update({ apresentada_em: new Date().toISOString() }).eq("id", id).eq("user_id", pessoa).is("apresentada_em", null).select("id, apresentada_em").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return erro("Rodada não encontrada", 404);
  return NextResponse.json({ ok: true, apresentada_em: data.apresentada_em });
});
