import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro, pedirRodada, ultimaRodada } from "@/lib/ritmo/servidor";

/** Pede ideias agora. Uma por vez: espera a anterior terminar ou passar de 1 hora. */
export const POST = (req: NextRequest) => comAcesso(async ({ db, dono, pessoa }) => {
  const c = (await req.json().catch(() => ({}))) as { tema?: unknown };
  const tema = typeof c.tema === "string" ? c.tema.trim().slice(0, 200) || null : null;
  const ultima = await ultimaRodada(db, pessoa);
  if (ultima && !ultima.entregue_em && Date.now() - new Date(ultima.pedida_em).getTime() < 3_600_000) return erro("O Bruce já está escrevendo. Espere essa rodada terminar.", 409);
  return NextResponse.json({ rodada: await pedirRodada(db, dono, pessoa, "pedido", tema) }, { status: 201 });
});
