import { NextRequest, NextResponse } from "next/server";
import { deckDe, EDICOES_MODELO_PADRAO, herdarImagens, normalizarDados, normalizarDiag, normalizarEdicoes } from "@/lib/apresentacoes/calc";
import {
  AP_COLUNAS,
  carregarPremissas,
  erro,
  linhaParaApresentacao,
  linhaParaModelo,
  MODELO_COLUNAS,
  requireApresentacoesAdmin,
} from "@/lib/apresentacoes/server";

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
  const apresentacao = linhaParaApresentacao(data);
  // Imagens que a apresentação não trocou seguem o modelo de origem. Apresentações
  // de antes dos modelos (sem modeloId) seguem o modelo com o mesmo social media.
  const { data: modelos } = await auth.db.from("apresentacoes_modelos").select(MODELO_COLUNAS).eq("owner_id", auth.ownerId).order("created_at");
  const deck = deckDe(apresentacao.edicoes);
  const lista = (modelos ?? []).map(linhaParaModelo).filter((m) => m.deck === deck);
  const origem =
    lista.find((m) => m.id === apresentacao.dados.modeloId) ??
    (apresentacao.dados.modeloId ? undefined : lista.find((m) => m.social === apresentacao.dados.social) ?? lista[0]);
  if (origem) apresentacao.edicoes = herdarImagens(apresentacao.edicoes, origem.edicoes);
  return NextResponse.json({ apresentacao, premissas: await carregarPremissas(auth.db, auth.ownerId) });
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
