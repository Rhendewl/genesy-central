import { NextRequest, NextResponse } from "next/server";
import { DISPARO_COLUNAS, linhaParaDisparo } from "@/lib/whatsapp-corretor/disparos-rules";
import { carregarDisparo, listarItens } from "@/lib/whatsapp-corretor/disparos-server";
import { UUID, contextoCorretor, erro } from "@/lib/whatsapp-corretor/server";

export const dynamic = "force-dynamic";

/** Detalhe: quem já recebeu, quem falta, quem falhou. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const ctx = await contextoCorretor(req.nextUrl.searchParams.get("corretor"));
  if ("response" in ctx) return ctx.response;
  if (!UUID.test(params.id)) return erro("Disparo inválido.", 400);
  const disparo = await carregarDisparo(ctx.db, ctx.alvo.id, params.id);
  if (!disparo) return erro("Disparo não encontrado.", 404);
  return NextResponse.json({ disparo, itens: await listarItens(ctx.db, disparo.id) });
}

/** { acao: "pausar" | "retomar" | "cancelar" } */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const body = (await req.json().catch(() => null)) as { acao?: string; corretor?: string } | null;
  const ctx = await contextoCorretor(body?.corretor);
  if ("response" in ctx) return ctx.response;
  if (!UUID.test(params.id)) return erro("Disparo inválido.", 400);
  const disparo = await carregarDisparo(ctx.db, ctx.alvo.id, params.id);
  if (!disparo) return erro("Disparo não encontrado.", 404);
  const agora = new Date().toISOString();
  let patch: Record<string, unknown>;
  if (body?.acao === "pausar" && ["agendado", "enviando"].includes(disparo.status)) patch = { status: "pausado" };
  else if (body?.acao === "retomar" && disparo.status === "pausado") patch = { status: "enviando", agendado_para: agora, ultimo_erro: null };
  else if (body?.acao === "cancelar" && disparo.status !== "concluido") {
    patch = { status: "cancelado", concluido_em: agora };
    await ctx.db.from("wa_corretor_disparo_itens").update({ status: "pulado", motivo: "Disparo cancelado.", updated_at: agora }).eq("disparo_id", disparo.id).eq("status", "fila");
  } else return erro("Essa ação não vale para este disparo.", 400);
  const { data, error } = await ctx.db.from("wa_corretor_disparos").update({ ...patch, updated_at: agora }).eq("id", disparo.id).select(DISPARO_COLUNAS).single();
  if (error) return erro(error.message);
  return NextResponse.json({ disparo: linhaParaDisparo(data as Record<string, unknown>) });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const ctx = await contextoCorretor(req.nextUrl.searchParams.get("corretor"));
  if ("response" in ctx) return ctx.response;
  if (!UUID.test(params.id)) return erro("Disparo inválido.", 400);
  const disparo = await carregarDisparo(ctx.db, ctx.alvo.id, params.id);
  if (!disparo) return erro("Disparo não encontrado.", 404);
  if (["enviando", "agendado"].includes(disparo.status)) return erro("Pause ou cancele antes de apagar.", 400);
  const { error } = await ctx.db.from("wa_corretor_disparos").delete().eq("id", disparo.id);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
