import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { rodarAvisos } from "@/lib/ritmo/servidor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: NextRequest) {
  const expected = process.env.CRON_SECRET;
  const received = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? request.headers.get("x-cron-secret");
  if (!expected || received !== expected) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  try {
    return NextResponse.json(await rodarAvisos(createAdminSupabaseClientSemCache()));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Falha desconhecida" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
