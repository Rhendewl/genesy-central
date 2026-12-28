import { NextRequest, NextResponse } from "next/server";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import { ErroGrupo, POST_COLUNAS, linhaParaPost } from "@/lib/whatsapp-grupo/rules";
import { carregarSequencia, substituirSequencia } from "@/lib/whatsapp-grupo/server";

export const dynamic = "force-dynamic";

type Ctx = { params: { id: string } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PENDENTES = ["rascunho", "agendada", "falhou", "cancelada"];

/** Troca todos os blocos (só se nada saiu ainda). Corpo: { agendada_para, status, titulo, blocos }. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Sequência inválida", 400);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  try {
    const posts = await substituirSequencia(auth.db, auth.ownerId, params.id, body);
    return NextResponse.json({ posts });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao salvar", e instanceof ErroGrupo ? 400 : 500);
  }
}

/** agendar, enviar_agora, rascunho ou cancelar: vale para os blocos que ainda não saíram. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Sequência inválida", 400);
  const blocos = await carregarSequencia(auth.db, auth.ownerId, params.id);
  if (!blocos.length) return erro("Sequência não encontrada", 404);
  if (blocos.some((b) => b.status === "enviando")) return erro("Esta sequência está saindo agora.", 409);
  const body = (await req.json().catch(() => ({}))) as { acao?: string };
  const mudancas: Record<string, unknown> =
    body.acao === "agendar" ? { status: "agendada", tentativas: 0, erro: null }
    : body.acao === "enviar_agora" ? { status: "agendada", agendada_para: new Date().toISOString(), tentativas: 0, erro: null }
    : body.acao === "rascunho" ? { status: "rascunho" }
    : body.acao === "cancelar" ? { status: "cancelada" }
    : {};
  if (!Object.keys(mudancas).length) return erro("Ação desconhecida", 400);
  const ids = blocos.filter((b) => PENDENTES.includes(b.status)).map((b) => b.id);
  if (!ids.length) return erro("Esta sequência já saiu.", 409);
  const { data, error } = await auth.db.from("wa_grupo_posts").update(mudancas).in("id", ids).eq("owner_id", auth.ownerId).select(POST_COLUNAS);
  if (error) return erro(error.message);
  return NextResponse.json({ posts: (data ?? []).map(linhaParaPost) });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Sequência inválida", 400);
  const blocos = await carregarSequencia(auth.db, auth.ownerId, params.id);
  if (!blocos.length) return erro("Sequência não encontrada", 404);
  if (blocos.some((b) => b.status === "enviando")) return erro("Esta sequência está saindo agora.", 409);
  const { error } = await auth.db.from("wa_grupo_posts").delete().eq("owner_id", auth.ownerId).eq("sequencia_id", params.id);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
