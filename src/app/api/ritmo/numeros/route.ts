import { NextResponse } from "next/server";
import { comAcesso, numerosDoRitmo } from "@/lib/ritmo/servidor";

/** Os números de conteúdo da aba Números, calculados do que de fato aconteceu. */
export const GET = () => comAcesso(async ({ db, dono, pessoa }) => NextResponse.json(await numerosDoRitmo(db, dono, pessoa)));
