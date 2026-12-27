import { NextResponse } from "next/server";
import { comAcesso, contarReserva, contasDoInstagram, situacao, ultimaRodada } from "@/lib/ritmo/servidor";

export const dynamic = "force-dynamic";

export const GET = () => comAcesso(async ({ db, dono, pessoa }) => {
  const [s, contas, rodada, reserva] = await Promise.all([situacao(db, dono, pessoa), contasDoInstagram(db, dono), ultimaRodada(db, pessoa), contarReserva(db, pessoa)]);
  return NextResponse.json({ ...s, contas, rodada, reserva });
});
