import { NextResponse } from "next/server";
import { comAcesso, contasDoInstagram, situacao, ultimaRodada } from "@/lib/ritmo/servidor";

export const dynamic = "force-dynamic";

export const GET = () => comAcesso(async ({ db, dono, pessoa }) => {
  const [s, contas, rodada] = await Promise.all([situacao(db, dono, pessoa), contasDoInstagram(db, dono), ultimaRodada(db, pessoa)]);
  return NextResponse.json({ ...s, contas, rodada });
});
