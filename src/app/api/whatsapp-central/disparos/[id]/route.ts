import { NextRequest, NextResponse } from "next/server";
import { DISPARO_COLUNAS, erro, funilDe, requireWaAdmin, type LinhaFunil } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

/** Um disparo com o funil e as últimas mensagens. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { data: disparo } = await db.from("wa_disparos").select(DISPARO_COLUNAS).eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!disparo) return erro("Disparo não encontrado", 404);
  const { data: mensagens } = await db
    .from("wa_mensagens")
    .select("id, status, motivo, agendada_para, enviada_em, wa_contatos(nome, phone, last_inbound_at)")
    .eq("disparo_id", params.id)
    .order("agendada_para")
    .limit(20000);
  const linhas = (mensagens ?? []) as unknown as (LinhaFunil & { id: string; motivo: string | null; agendada_para: string })[];
  return NextResponse.json({ disparo, funil: funilDe(linhas), mensagens: linhas.slice(0, 200) });
}

/** Cancela o que ainda não saiu. O que já foi enviado não volta. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { acao?: string } | null;
  if (body?.acao !== "cancelar") return erro("Ação desconhecida", 400);
  const { data: disparo } = await db.from("wa_disparos").select("id, status").eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!disparo) return erro("Disparo não encontrado", 404);
  if (!["agendado", "enviando"].includes(String(disparo.status))) return erro("Este disparo já terminou", 400);
  const { data: canceladas, error } = await db
    .from("wa_mensagens")
    .update({ status: "cancelada", motivo: "Disparo cancelado" })
    .eq("disparo_id", params.id)
    .in("status", ["fila", "aguardando_aprovacao"])
    .select("id");
  if (error) return erro(error.message);
  await db.from("wa_disparos").update({ status: "cancelado", concluido_em: new Date().toISOString() }).eq("id", params.id);
  return NextResponse.json({ canceladas: canceladas?.length ?? 0 });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { data: disparo } = await db.from("wa_disparos").select("id, status").eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!disparo) return erro("Disparo não encontrado", 404);
  if (["agendado", "enviando"].includes(String(disparo.status))) return erro("Cancele o disparo antes de excluir", 400);
  const { error } = await db.from("wa_disparos").delete().eq("id", params.id);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
