import { NextRequest, NextResponse } from "next/server";
import { moverQuemRecebeu } from "@/lib/whatsapp-central/acoes-server";
import { explicarFalha, proximoHorario } from "@/lib/whatsapp-central/rules";
import { DISPARO_COLUNAS, carregarConfig, erro, funilDe, requireWaAdmin, type LinhaFunil } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Contato = { id: string; nome: string; phone: string; lead_id: string | null; last_inbound_at: string | null };
type Linha = Omit<LinhaFunil, "wa_contatos"> & { id: string; motivo: string | null; erro_codigo: number | null; agendada_para: string; wa_contatos: Contato | Contato[] | null };

/** Um disparo com o funil e, para cada mensagem que não chegou, a causa provável e o que fazer. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { data: disparo } = await db.from("wa_disparos").select(DISPARO_COLUNAS).eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!disparo) return erro("Disparo não encontrado", 404);
  const { data: mensagens } = await db
    .from("wa_mensagens")
    .select("id, status, motivo, erro_codigo, agendada_para, enviada_em, wa_contatos(id, nome, phone, lead_id, last_inbound_at)")
    .eq("disparo_id", params.id)
    .order("agendada_para")
    .limit(20000);
  const linhas = (mensagens ?? []) as unknown as Linha[];
  const falhas = linhas
    .filter((l) => l.status === "falhou" || l.status === "pulada")
    .slice(0, 1000)
    .map((l) => {
      const c = Array.isArray(l.wa_contatos) ? l.wa_contatos[0] : l.wa_contatos;
      return { id: l.id, status: l.status, motivo: l.motivo, contato_id: c?.id ?? null, nome: c?.nome ?? "", phone: c?.phone ?? "", lead_id: c?.lead_id ?? null, falha: explicarFalha(l.status, l.erro_codigo, l.motivo) };
    });
  const proxima = linhas.filter((l) => l.status === "fila" || l.status === "aguardando_aprovacao").map((l) => l.agendada_para).sort()[0] ?? null;
  return NextResponse.json({ disparo, funil: funilDe(linhas as unknown as LinhaFunil[]), falhas, proxima_saida: proxima });
}

/** Cancela o que ainda não saiu. O que já foi enviado não volta. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { acao?: string; quando?: string; tipo?: string; stage_id?: string } | null;
  const { data: disparo } = await db.from("wa_disparos").select("id, status, ritmo_por_minuto").eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!disparo) return erro("Disparo não encontrado", 404);

  // Quem recebeu vai para uma etapa do CRM.
  if (body?.acao === "mover_recebidos") {
    const { data: etapa } = await db.from("crm_stages").select("id, is_won, is_lost").eq("id", String(body.stage_id ?? "")).eq("user_id", ownerId).eq("is_active", true).maybeSingle();
    if (!etapa) return erro("Escolha a etapa de destino", 400);
    if (etapa.is_won || etapa.is_lost) return erro("Não dá para mover em massa para etapas de venda ou de perda", 400);
    return NextResponse.json(await moverQuemRecebeu(db, ownerId, params.id, String(etapa.id)));
  }

  // Devolve à fila as falhas que valem nova tentativa, agora ou amanhã às 9h.
  if (body?.acao === "reenviar") {
    if (disparo.status === "cancelado") return erro("Este disparo foi cancelado", 400);
    const { data: falhas } = await db.from("wa_mensagens").select("id, status, motivo, erro_codigo").eq("disparo_id", params.id).eq("status", "falhou").limit(20000);
    const ids = ((falhas ?? []) as { id: string; status: string; motivo: string | null; erro_codigo: number | null }[])
      .filter((f) => {
        const e = explicarFalha(f.status, f.erro_codigo, f.motivo);
        return e.reenviar !== "nao" && (!body.tipo || e.tipo === body.tipo);
      })
      .map((f) => f.id);
    if (!ids.length) return erro("Nenhuma falha deste tipo vale nova tentativa", 400);
    const agora = new Date();
    let inicio = agora;
    if (body.quando === "amanha") {
      // 9h do dia seguinte, no horário de Fortaleza, respeitando o horário de envio.
      const dia = new Date(agora.getTime() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
      inicio = proximoHorario(await carregarConfig(db, ownerId), new Date(`${dia}T09:00:00-03:00`));
    }
    const ritmo = Math.max(1, Number(disparo.ritmo_por_minuto) || 20);
    for (let i = 0; i < ids.length; i++) {
      await db.from("wa_mensagens").update({ status: "fila", agendada_para: new Date(inicio.getTime() + Math.floor(i / ritmo) * 60_000).toISOString(), motivo: null, erro_codigo: null, provedor_msg_id: null, tentativas: 0 }).eq("id", ids[i]).eq("status", "falhou");
    }
    await db.from("wa_disparos").update({ status: "enviando", concluido_em: null }).eq("id", params.id);
    return NextResponse.json({ reenviadas: ids.length, a_partir_de: inicio.toISOString() });
  }

  if (body?.acao !== "cancelar") return erro("Ação desconhecida", 400);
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
