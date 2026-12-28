import { NextRequest, NextResponse } from "next/server";
import { comAcesso } from "@/lib/ritmo/servidor";
import { lerPauta } from "@/lib/ritmo/regras";

export const POST = (req: NextRequest) => comAcesso(async ({ db, dono, pessoa }) => {
  const campos = lerPauta(await req.json().catch(() => null), true);
  const { data, error } = await db.from("ritmo_pautas").insert({ ...campos, owner_id: dono, user_id: pessoa }).select("*").single();
  if (error) throw new Error(error.message);
  return NextResponse.json({ pauta: data }, { status: 201 });
});
