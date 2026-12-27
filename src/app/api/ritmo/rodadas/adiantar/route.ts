import { NextResponse } from "next/server";
import { adiantarReserva, comAcesso } from "@/lib/ritmo/servidor";

export const dynamic = "force-dynamic";

/** Solta as 8 pautas de reserva da última rodada. Sem reserva, devolve quantidade 0 e a tela oferece o pedido no Claude. */
export const POST = () => comAcesso(async ({ db, dono, pessoa }) => NextResponse.json(await adiantarReserva(db, dono, pessoa)));
