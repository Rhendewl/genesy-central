import { NextRequest, NextResponse } from "next/server";
import { normalizarPremissas } from "@/lib/apresentacoes/calc";
import { carregarModelos, carregarPremissas, erro, requireApresentacoesAdmin } from "@/lib/apresentacoes/server";

export const dynamic = "force-dynamic";

/** Premissas da conta e lista de modelos. */
export async function GET() {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  try {
    const [premissas, modelos] = await Promise.all([carregarPremissas(auth.db, auth.ownerId), carregarModelos(auth.db, auth.ownerId)]);
    return NextResponse.json({ premissas, modelos });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar modelos");
  }
}

/** Salva as premissas do cálculo (valem para a conta toda). */
export async function PUT(req: NextRequest) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !("premissas" in body)) return erro("Corpo inválido", 400);
  const premissas = normalizarPremissas(body.premissas);
  const { error } = await auth.db.from("apresentacoes_modelo").upsert({ owner_id: auth.ownerId, premissas }, { onConflict: "owner_id" });
  if (error) return erro(error.message);
  return NextResponse.json({ premissas });
}
