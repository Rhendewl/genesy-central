import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro } from "@/lib/ritmo/servidor";

type Params = { params: Promise<{ id: string }> };

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Guarda o rascunho enquanto ele escreve, ou descarta a planta. */
export const PATCH = (req: NextRequest, { params }: Params) => comAcesso(async ({ db, pessoa }) => {
  const { id } = await params;
  const corpo = (await req.json().catch(() => null)) as { rascunho?: { headline?: unknown; textos?: unknown; partes?: unknown }; status?: unknown } | null;
  const muda: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (corpo?.rascunho) {
    const textos = Array.isArray(corpo.rascunho.textos) ? corpo.rascunho.textos.slice(0, 16).map((t) => texto(t, 3000)) : [];
    // As partes vão junto porque ele pode ter adicionado ou tirado slides.
    const partes = Array.isArray(corpo.rascunho.partes) ? (corpo.rascunho.partes as Array<Record<string, unknown>>).slice(0, 16).map((x) => ({ rot: texto(x?.rot, 80), sub: texto(x?.sub, 40), guia: texto(x?.guia, 600), antes: texto(x?.antes, 3000), novo: x?.novo === true })) : undefined;
    muda.rascunho = { headline: texto(corpo.rascunho.headline, 300), textos, ...(partes ? { partes } : {}) };
  }
  if (corpo?.status === "descartada") muda.status = "descartada";
  if (Object.keys(muda).length === 1) return erro("Nada pra salvar.", 400);
  const { data, error } = await db.from("ritmo_plantas").update(muda).eq("id", id).eq("user_id", pessoa).select("id, updated_at").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return erro("Planta não encontrada", 404);
  return NextResponse.json({ ok: true, updated_at: data.updated_at });
});
