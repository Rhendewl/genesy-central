import { NextRequest, NextResponse } from "next/server";
import { EDICOES_MODELO_PADRAO, normalizarEdicoes, normalizarPremissas } from "@/lib/apresentacoes/calc";
import { carregarModelo, erro, requireApresentacoesAdmin } from "@/lib/apresentacoes/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  return NextResponse.json({ modelo: await carregarModelo(auth.db, auth.ownerId) });
}

/** Salva as edições do modelo e/ou as premissas do cálculo. */
export async function PUT(req: NextRequest) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Corpo inválido", 400);
  const atual = await carregarModelo(auth.db, auth.ownerId);
  const values = {
    owner_id: auth.ownerId,
    edicoes: "edicoes" in body ? normalizarEdicoes(body.edicoes, EDICOES_MODELO_PADRAO) : atual.edicoes,
    premissas: "premissas" in body ? normalizarPremissas(body.premissas) : atual.premissas,
  };
  const { error } = await auth.db.from("apresentacoes_modelo").upsert(values, { onConflict: "owner_id" });
  if (error) return erro(error.message);
  return NextResponse.json({ modelo: { edicoes: values.edicoes, premissas: values.premissas } });
}
