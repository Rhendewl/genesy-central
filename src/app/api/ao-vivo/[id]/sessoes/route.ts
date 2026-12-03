import { NextRequest, NextResponse } from "next/server";
import { lerHorario } from "@/lib/aovivo/agenda";
import { carregarEventoDoDono, erro, requireAoVivoAdmin } from "@/lib/aovivo/server";

export const dynamic = "force-dynamic";

/** Adiciona uma transmissão (data, início e término). */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);
  const horario = lerHorario((await req.json().catch(() => null)) as Record<string, unknown> | null);
  if ("erro" in horario) return erro(horario.erro, 400);
  const { data, error } = await db
    .from("aovivo_sessoes")
    .insert({ evento_id: evento.id, inicio: horario.inicio.toISOString(), fim: horario.fim.toISOString() })
    .select("id, inicio, fim")
    .single();
  if (error) return erro(error.code === "23505" ? "Já existe uma transmissão nesse horário" : error.message, 400);
  return NextResponse.json({ sessao: data });
}
