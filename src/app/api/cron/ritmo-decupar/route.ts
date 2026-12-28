import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { decuparProximo, ferramentasDaDecupagem } from "@/lib/ritmo/decupagem";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Decupa um post da Obra Digital. Responde na hora e trabalha em segundo plano (o Whisper leva até alguns minutos). */
async function handle(request: NextRequest) {
  const expected = process.env.CRON_SECRET;
  const received = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? request.headers.get("x-cron-secret");
  if (!expected || received !== expected) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (request.nextUrl.searchParams.get("diag") === "1") return NextResponse.json(await ferramentasDaDecupagem());
  if (request.nextUrl.searchParams.get("esperar") === "1") return NextResponse.json(await decuparProximo(createAdminSupabaseClientSemCache()));
  void decuparProximo(createAdminSupabaseClientSemCache()).then((r) => console.log("[ritmo-decupar]", JSON.stringify(r)));
  return NextResponse.json({ iniciado: true }, { status: 202 });
}

export const GET = handle;
export const POST = handle;
