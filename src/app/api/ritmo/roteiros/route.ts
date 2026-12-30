import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro } from "@/lib/ritmo/servidor";

export const dynamic = "force-dynamic";

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Roteiros escritos direto no teleprompter (fora das pautas), do mais recente pro mais antigo. */
export const GET = () => comAcesso(async ({ db, pessoa }) => {
  const { data, error } = await db.from("ritmo_roteiros").select("id, titulo, texto, updated_at").eq("user_id", pessoa).order("updated_at", { ascending: false }).limit(50);
  if (error) {
    if (/ritmo_roteiros/.test(error.message)) return NextResponse.json({ roteiros: [], semTabela: true });
    throw new Error(error.message);
  }
  return NextResponse.json({ roteiros: data ?? [] });
});

export const POST = (req: NextRequest) => comAcesso(async ({ db, dono, pessoa }) => {
  const corpo = (await req.json().catch(() => null)) as { titulo?: unknown; texto?: unknown } | null;
  const t = texto(corpo?.texto, 20000).trim();
  if (!t) return erro("Escreva o roteiro.", 400);
  const titulo = texto(corpo?.titulo, 140).trim() || t.split("\n")[0].slice(0, 60);
  const { data, error } = await db.from("ritmo_roteiros").insert({ owner_id: dono, user_id: pessoa, titulo, texto: t }).select("id, titulo, texto, updated_at").single();
  if (error) throw new Error(error.message);
  return NextResponse.json({ roteiro: data }, { status: 201 });
});
