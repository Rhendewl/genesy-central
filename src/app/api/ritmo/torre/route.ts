import { NextResponse } from "next/server";
import { comAcesso, dadosDaTorre } from "@/lib/ritmo/servidor";

/** Tudo o que a Torre e os Troféus mostram, calculado do que de fato aconteceu. */
export const GET = () => comAcesso(async ({ db, dono, pessoa }) => NextResponse.json(await dadosDaTorre(db, dono, pessoa)));
