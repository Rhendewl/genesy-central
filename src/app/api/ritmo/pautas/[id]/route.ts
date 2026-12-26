import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro } from "@/lib/ritmo/servidor";
import { lerPauta, mudarStatus, type Pauta } from "@/lib/ritmo/regras";

type Params = { params: Promise<{ id: string }> };

export const PATCH = (req: NextRequest, { params }: Params) => comAcesso(async ({ db, pessoa }) => {
  const { id } = await params;
  const { data: atual, error: e } = await db.from("ritmo_pautas").select("*").eq("id", id).eq("user_id", pessoa).maybeSingle();
  if (e) throw new Error(e.message);
  if (!atual) return erro("Pauta não encontrada", 404);
  const corpo = await req.json().catch(() => null);
  const agora = new Date();
  const muda = { ...lerPauta(corpo, false), ...(corpo && "status" in corpo ? mudarStatus(atual as Pauta, corpo.status, agora) : {}) };
  const { data, error } = await db.from("ritmo_pautas").update({ ...muda, updated_at: agora.toISOString() }).eq("id", id).eq("user_id", pessoa).select("*").single();
  if (error) throw new Error(error.message);
  return NextResponse.json({ pauta: data });
});

export const DELETE = (_req: NextRequest, { params }: Params) => comAcesso(async ({ db, pessoa }) => {
  const { id } = await params;
  const { error } = await db.from("ritmo_pautas").delete().eq("id", id).eq("user_id", pessoa);
  if (error) throw new Error(error.message);
  return NextResponse.json({ ok: true });
});
