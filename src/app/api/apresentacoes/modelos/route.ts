import { NextRequest, NextResponse } from "next/server";
import { EDICOES_MODELO_PADRAO } from "@/lib/apresentacoes/calc";
import { carregarModelos, erro, linhaParaModelo, MODELO_COLUNAS, requireApresentacoesAdmin } from "@/lib/apresentacoes/server";

export const dynamic = "force-dynamic";

/** Cria um modelo. Com { copiarDe } copia as edições de outro modelo. */
export async function POST(req: NextRequest) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as { nome?: unknown; social?: unknown; copiarDe?: unknown } | null;
  if (!body) return erro("Corpo inválido", 400);
  const nome = typeof body.nome === "string" ? body.nome.trim().slice(0, 60) : "";
  if (!nome) return erro("Dê um nome ao modelo", 400);
  const modelos = await carregarModelos(auth.db, auth.ownerId);
  const base = modelos.find((m) => m.id === body.copiarDe) ?? modelos[0];
  const { data, error } = await auth.db
    .from("apresentacoes_modelos")
    .insert({ owner_id: auth.ownerId, nome, social: body.social === true, edicoes: base?.edicoes ?? EDICOES_MODELO_PADRAO })
    .select(MODELO_COLUNAS)
    .single();
  if (error) return erro(error.message);
  return NextResponse.json({ modelo: linhaParaModelo(data) });
}
