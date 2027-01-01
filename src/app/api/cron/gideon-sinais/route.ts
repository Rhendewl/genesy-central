import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { runGideonSignals } from "@/lib/gideon/motor";
import { sincronizarContasParadas } from "@/lib/meta-sync-automatico";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function handle(request: NextRequest) {
  const expected = process.env.CRON_SECRET;
  const received = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? request.headers.get("x-cron-secret");
  if (!expected || received !== expected) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  try {
    const db = createAdminSupabaseClient();
    // Atualiza as contas de anúncio paradas antes de avaliar: o Gideon só deve
    // pedir reconexão quando a Meta recusar, não porque ninguém abriu a conta.
    const sync = await sincronizarContasParadas(db).catch(error => ({ erro: error instanceof Error ? error.message : String(error) }));
    return NextResponse.json({ sync, ...(await runGideonSignals(db)) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Falha desconhecida" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) { return handle(request); }
export async function POST(request: NextRequest) { return handle(request); }
