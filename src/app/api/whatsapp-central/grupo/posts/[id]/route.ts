import { NextRequest, NextResponse } from "next/server";
import { erro, requireWaAdmin, type WaDb } from "@/lib/whatsapp-central/server";
import { ErroGrupo, POST_COLUNAS, linhaParaPost, validarPost } from "@/lib/whatsapp-grupo/rules";

export const dynamic = "force-dynamic";

type Ctx = { params: { id: string } };
const EDITAVEIS = ["rascunho", "agendada", "falhou", "cancelada"];

async function carregar(db: WaDb, ownerId: string, id: string) {
  const { data } = await db.from("wa_grupo_posts").select(POST_COLUNAS).eq("owner_id", ownerId).eq("id", id).maybeSingle();
  return data ? linhaParaPost(data) : null;
}

/** Edita uma postagem que ainda não saiu. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { id } = params;
  const atual = await carregar(auth.db, auth.ownerId, id);
  if (!atual) return erro("Postagem não encontrada", 404);
  if (!EDITAVEIS.includes(atual.status)) return erro("Esta postagem já saiu ou está saindo agora.", 409);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  try {
    const campos = validarPost(body);
    const { data, error } = await auth.db
      .from("wa_grupo_posts")
      .update({ ...campos, tentativas: 0, erro: null, mensagem_id: null })
      .eq("id", id)
      .eq("owner_id", auth.ownerId)
      .select(POST_COLUNAS)
      .single();
    if (error) return erro(error.message);
    return NextResponse.json({ post: linhaParaPost(data) });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao salvar", e instanceof ErroGrupo ? 400 : 500);
  }
}

/** agendar (sai na data marcada), enviar_agora, rascunho, cancelar. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { id } = params;
  const atual = await carregar(auth.db, auth.ownerId, id);
  if (!atual) return erro("Postagem não encontrada", 404);
  if (!EDITAVEIS.includes(atual.status)) return erro("Esta postagem já saiu ou está saindo agora.", 409);
  const body = (await req.json().catch(() => ({}))) as { acao?: string };
  const mudancas: Record<string, unknown> =
    body.acao === "agendar" ? { status: "agendada", tentativas: 0, erro: null }
    : body.acao === "enviar_agora" ? { status: "agendada", agendada_para: new Date().toISOString(), tentativas: 0, erro: null }
    : body.acao === "rascunho" ? { status: "rascunho" }
    : body.acao === "cancelar" ? { status: "cancelada" }
    : {};
  if (!Object.keys(mudancas).length) return erro("Ação desconhecida", 400);
  const { data, error } = await auth.db.from("wa_grupo_posts").update(mudancas).eq("id", id).eq("owner_id", auth.ownerId).select(POST_COLUNAS).single();
  if (error) return erro(error.message);
  return NextResponse.json({ post: linhaParaPost(data) });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { id } = params;
  const atual = await carregar(auth.db, auth.ownerId, id);
  if (!atual) return erro("Postagem não encontrada", 404);
  if (atual.status === "enviando") return erro("Esta postagem está saindo agora.", 409);
  const { error } = await auth.db.from("wa_grupo_posts").delete().eq("id", id).eq("owner_id", auth.ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
