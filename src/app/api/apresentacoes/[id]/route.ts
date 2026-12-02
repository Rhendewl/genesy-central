import { NextRequest, NextResponse } from "next/server";
import { EDICOES_MODELO_PADRAO, normalizarDados, normalizarDiag, normalizarEdicoes } from "@/lib/apresentacoes/calc";
import { AP_COLUNAS, carregarModelo, erro, linhaParaApresentacao, requireApresentacoesAdmin } from "@/lib/apresentacoes/server";

export const dynamic = "force-dynamic";

type Ctx = { params: { id: string } };

const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(_req: NextRequest, { params }: Ctx) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Apresentação não encontrada", 404);
  const { data, error } = await auth.db.from("apresentacoes").select(AP_COLUNAS).eq("owner_id", auth.ownerId).eq("id", params.id).maybeSingle();
  if (error) return erro(error.message);
  if (!data) return erro("Apresentação não encontrada", 404);
  const modelo = await carregarModelo(auth.db, auth.ownerId);
  return NextResponse.json({ apresentacao: linhaParaApresentacao(data), premissas: modelo.premissas });
}

/** Atualiza só as partes enviadas: dados, diag e/ou edicoes. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Apresentação não encontrada", 404);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Corpo inválido", 400);

  const patch: Record<string, unknown> = {};
  if ("dados" in body) {
    const dados = normalizarDados(body.dados);
    if (!dados.cliente) return erro("Informe o nome do cliente", 400);
    patch.dados = dados;
    patch.cliente = dados.cliente;
  }
  if ("diag" in body) patch.diag = normalizarDiag(body.diag);
  if ("edicoes" in body) patch.edicoes = normalizarEdicoes(body.edicoes, EDICOES_MODELO_PADRAO);
  if (!Object.keys(patch).length) return erro("Nada para salvar", 400);

  const { data, error } = await auth.db
    .from("apresentacoes")
    .update(patch)
    .eq("owner_id", auth.ownerId)
    .eq("id", params.id)
    .select("id, updated_at")
    .maybeSingle();
  if (error) return erro(error.message);
  if (!data) return erro("Apresentação não encontrada", 404);
  return NextResponse.json({ ok: true, updated_at: data.updated_at });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Apresentação não encontrada", 404);
  const { error } = await auth.db.from("apresentacoes").delete().eq("owner_id", auth.ownerId).eq("id", params.id);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
