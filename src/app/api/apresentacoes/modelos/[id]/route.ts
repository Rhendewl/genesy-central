import { NextRequest, NextResponse } from "next/server";
import { EDICOES_MODELO_PADRAO, normalizarEdicoes } from "@/lib/apresentacoes/calc";
import { carregarPremissas, erro, linhaParaModelo, MODELO_COLUNAS, requireApresentacoesAdmin } from "@/lib/apresentacoes/server";

export const dynamic = "force-dynamic";

type Ctx = { params: { id: string } };
const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(_req: NextRequest, { params }: Ctx) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Modelo não encontrado", 404);
  const { data, error } = await auth.db.from("apresentacoes_modelos").select(MODELO_COLUNAS).eq("owner_id", auth.ownerId).eq("id", params.id).maybeSingle();
  if (error) return erro(error.message);
  if (!data) return erro("Modelo não encontrado", 404);
  return NextResponse.json({ modelo: linhaParaModelo(data), premissas: await carregarPremissas(auth.db, auth.ownerId) });
}

/** Atualiza nome, social e/ou edições do modelo. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Modelo não encontrado", 404);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Corpo inválido", 400);
  const patch: Record<string, unknown> = {};
  if (typeof body.nome === "string") {
    const nome = body.nome.trim().slice(0, 60);
    if (!nome) return erro("Dê um nome ao modelo", 400);
    patch.nome = nome;
  }
  if (typeof body.social === "boolean") patch.social = body.social;
  if ("edicoes" in body) {
    // O modelo é a fonte das imagens: não guarda marcação de "própria".
    const { proprias: _p, ...edicoes } = normalizarEdicoes(body.edicoes, EDICOES_MODELO_PADRAO);
    void _p;
    patch.edicoes = edicoes;
  }
  if (!Object.keys(patch).length) return erro("Nada para salvar", 400);
  const { data, error } = await auth.db
    .from("apresentacoes_modelos")
    .update(patch)
    .eq("owner_id", auth.ownerId)
    .eq("id", params.id)
    .select(MODELO_COLUNAS)
    .maybeSingle();
  if (error) return erro(error.message);
  if (!data) return erro("Modelo não encontrado", 404);
  return NextResponse.json({ modelo: linhaParaModelo(data) });
}

/** Exclui um modelo (a conta fica sempre com pelo menos um). */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Modelo não encontrado", 404);
  const { data: todos, error: e1 } = await auth.db.from("apresentacoes_modelos").select(MODELO_COLUNAS).eq("owner_id", auth.ownerId);
  if (e1) return erro(e1.message);
  const lista = (todos ?? []).map(linhaParaModelo);
  const alvo = lista.find((m) => m.id === params.id);
  if (!alvo) return erro("Modelo não encontrado", 404);
  if (lista.filter((m) => m.deck === alvo.deck).length <= 1) {
    const nome = { proposta: "proposta", alinhamento: "alinhamento comercial", institucional: "apresentação institucional", mova: "apresentação do Mova" }[alvo.deck];
    return erro(`A conta precisa de pelo menos um modelo de ${nome}`, 400);
  }
  const { error } = await auth.db.from("apresentacoes_modelos").delete().eq("owner_id", auth.ownerId).eq("id", params.id);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
