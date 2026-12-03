import { NextRequest, NextResponse } from "next/server";
import { lerHorario } from "@/lib/aovivo/agenda";
import { carregarEventoDoDono, erro, requireAoVivoAdmin } from "@/lib/aovivo/server";

export const dynamic = "force-dynamic";
type Params = { params: { id: string; sessaoId: string } };

/** Muda data/horário de uma transmissão. Os links de quem já se inscreveu continuam valendo. */
export async function PATCH(req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);
  const horario = lerHorario((await req.json().catch(() => null)) as Record<string, unknown> | null);
  if ("erro" in horario) return erro(horario.erro, 400);
  const { data, error } = await db
    .from("aovivo_sessoes")
    .update({ inicio: horario.inicio.toISOString(), fim: horario.fim.toISOString() })
    .eq("id", params.sessaoId)
    .eq("evento_id", evento.id)
    .select("id, inicio, fim")
    .single();
  if (error) return erro(error.code === "23505" ? "Já existe uma transmissão nesse horário" : error.message, 400);
  return NextResponse.json({ sessao: data });
}

/** Remove uma transmissão sem inscritos. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);
  const { count } = await db.from("aovivo_inscricoes").select("id", { count: "exact", head: true }).eq("sessao_id", params.sessaoId);
  if ((count ?? 0) > 0) return erro("Essa transmissão já tem inscritos. Mude o horário em vez de excluir.", 409);
  const { error } = await db.from("aovivo_sessoes").delete().eq("id", params.sessaoId).eq("evento_id", evento.id);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
