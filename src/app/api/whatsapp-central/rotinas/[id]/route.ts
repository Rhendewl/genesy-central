import { NextRequest, NextResponse } from "next/server";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import { ErroGrupo } from "@/lib/whatsapp-grupo/rules";
import { ROTINA_COLUNAS, linhaParaRotina, proximaExecucao, validarRotina } from "@/lib/whatsapp-rotinas/rules";
import { carregarRotina, colunasDaEntrada } from "@/lib/whatsapp-rotinas/server";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Edita a rotina inteira. Recalcula a próxima vez. */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Rotina inválida.", 400);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    const atual = await carregarRotina(auth.db, auth.ownerId, params.id);
    if (!atual) return erro("Rotina não encontrada.", 404);
    const entrada = validarRotina(body);
    const ativa = typeof body?.ativa === "boolean" ? body.ativa : atual.ativa;
    const { data, error } = await auth.db.from("wa_rotinas").update(colunasDaEntrada(entrada, ativa)).eq("id", params.id).eq("owner_id", auth.ownerId).select(ROTINA_COLUNAS).single();
    if (error) return erro(error.message);
    return NextResponse.json({ rotina: linhaParaRotina(data as Record<string, unknown>) });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao salvar", e instanceof ErroGrupo ? 400 : 500);
  }
}

/** { acao: "ativar" | "pausar" | "enviar_agora" } */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Rotina inválida.", 400);
  const body = (await req.json().catch(() => null)) as { acao?: string } | null;
  const rotina = await carregarRotina(auth.db, auth.ownerId, params.id);
  if (!rotina) return erro("Rotina não encontrada.", 404);
  const agora = new Date();
  let patch: Record<string, unknown>;
  if (body?.acao === "ativar") {
    const proxima = proximaExecucao(rotina, agora);
    if (!proxima) return erro("Esta rotina não tem um dia válido para sair.", 400);
    patch = { ativa: true, proxima_em: proxima.toISOString(), ultimo_erro: null };
  } else if (body?.acao === "pausar") {
    patch = { ativa: false, proxima_em: null };
  } else if (body?.acao === "enviar_agora") {
    // Sai na próxima rodada do cron (até 1 minuto); depois volta ao ritmo normal.
    patch = { ativa: true, proxima_em: agora.toISOString(), ultimo_erro: null };
  } else {
    return erro("Ação inválida.", 400);
  }
  const { data, error } = await auth.db.from("wa_rotinas").update({ ...patch, updated_at: agora.toISOString() }).eq("id", params.id).eq("owner_id", auth.ownerId).select(ROTINA_COLUNAS).single();
  if (error) return erro(error.message);
  return NextResponse.json({ rotina: linhaParaRotina(data as Record<string, unknown>) });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Rotina inválida.", 400);
  const { error } = await auth.db.from("wa_rotinas").delete().eq("id", params.id).eq("owner_id", auth.ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
