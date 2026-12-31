import { NextResponse } from "next/server";
import { comAcesso, deixarPedido, erro, mudarHoraDaFila } from "@/lib/ritmo/servidor";

export const dynamic = "force-dynamic";

/** Botões da Leitura: mudar a hora de postar das pautas da fila ou deixar um pedido para a próxima rodada do agente. */
export const POST = (req: Request) => comAcesso(async ({ db, dono, pessoa }) => {
  const corpo = (await req.json().catch(() => null)) as { tipo?: string; hora?: number; texto?: string; media_id?: string } | null;
  if (corpo?.tipo === "horario") {
    const mudadas = await mudarHoraDaFila(db, pessoa, `${String(Math.round(Number(corpo.hora))).padStart(2, "0")}:00`);
    return NextResponse.json({ ok: true, mudadas });
  }
  if (corpo?.tipo === "pedido") return NextResponse.json({ ok: true, pedidos: await deixarPedido(db, dono, pessoa, corpo.texto, corpo.media_id) });
  return erro("Ação desconhecida", 400);
});
