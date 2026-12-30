import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro } from "@/lib/ritmo/servidor";

type Params = { params: Promise<{ id: string }> };
const texto = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

export const PATCH = (req: NextRequest, { params }: Params) => comAcesso(async ({ db, pessoa }) => {
  const { id } = await params;
  const corpo = (await req.json().catch(() => null)) as { titulo?: unknown; texto?: unknown } | null;
  const t = texto(corpo?.texto, 20000).trim();
  if (!t) return erro("Escreva o roteiro.", 400);
  const titulo = texto(corpo?.titulo, 140).trim() || t.split("\n")[0].slice(0, 60);
  const { data, error } = await db.from("ritmo_roteiros").update({ titulo, texto: t, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", pessoa).select("id, titulo, texto, updated_at").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return erro("Roteiro não encontrado", 404);
  return NextResponse.json({ roteiro: data });
});

export const DELETE = (_req: NextRequest, { params }: Params) => comAcesso(async ({ db, pessoa }) => {
  const { id } = await params;
  const { error } = await db.from("ritmo_roteiros").delete().eq("id", id).eq("user_id", pessoa);
  if (error) throw new Error(error.message);
  return NextResponse.json({ ok: true });
});
