import { NextRequest, NextResponse } from "next/server";
import { lerAutomacao, pendenciasDaAutomacao, sincronizarModelosDosPassos } from "@/lib/whatsapp-central/automacoes-server";
import { normalizarGatilhoConfig, normalizarPassos } from "@/lib/whatsapp-central/rules";
import { AUTOMACAO_COLUNAS, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import type { WaGatilhoTipo } from "@/lib/whatsapp-central/types";

export const dynamic = "force-dynamic";

/** Salva a automação. Quem já está no meio dela segue com as mensagens da hora em que entrou. */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const dados = body ? lerAutomacao(body) : null;
  if (!dados) return erro("Dados inválidos", 400);
  const { data: atual } = await db.from("wa_automacoes").select("id, status").eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!atual) return erro("Automação não encontrada", 404);
  const pendencias = pendenciasDaAutomacao(dados);
  if (atual.status === "ativa" && pendencias.length) return erro(`Para manter ativa: ${pendencias[0]}`, 400);
  try {
    const passos = await sincronizarModelosDosPassos(db, ownerId, dados);
    const { data, error } = await db.from("wa_automacoes").update({ ...dados, passos }).eq("id", params.id).select(AUTOMACAO_COLUNAS).single();
    if (error) return erro(error.message);
    return NextResponse.json({ automacao: { ...data, passos } });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Não foi possível salvar");
  }
}

/** Ativa ou pausa. Ativar exige a automação sem pendências. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { status?: string } | null;
  if (body?.status !== "ativa" && body?.status !== "pausada") return erro("Situação inválida", 400);
  const { data: atual } = await db.from("wa_automacoes").select(AUTOMACAO_COLUNAS).eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!atual) return erro("Automação não encontrada", 404);
  if (body.status === "ativa") {
    const tipo = atual.gatilho_tipo as WaGatilhoTipo;
    const pendencias = pendenciasDaAutomacao({ nome: String(atual.nome ?? ""), gatilho_tipo: tipo, gatilho_config: normalizarGatilhoConfig(tipo, atual.gatilho_config), passos: normalizarPassos(atual.passos) });
    if (pendencias.length) return erro(pendencias[0], 400);
  }
  const { data, error } = await db.from("wa_automacoes").update({ status: body.status }).eq("id", params.id).select(AUTOMACAO_COLUNAS).single();
  if (error) return erro(error.message);
  return NextResponse.json({ automacao: { ...data, passos: normalizarPassos(data.passos) } });
}

/** Excluir apaga também o andamento de quem estava nela; as mensagens já enviadas ficam nas conversas. */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { data: atual } = await db.from("wa_automacoes").select("id").eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!atual) return erro("Automação não encontrada", 404);
  await db.from("wa_mensagens").update({ status: "cancelada", motivo: "Automação excluída" }).eq("automacao_id", params.id).in("status", ["fila", "aguardando_aprovacao"]);
  const { error } = await db.from("wa_automacoes").delete().eq("id", params.id);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
