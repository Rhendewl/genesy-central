import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { runFila } from "@/lib/whatsapp-central/engine";
import { runIa } from "@/lib/whatsapp-central/ia-server";
import { runGrupo } from "@/lib/whatsapp-grupo/engine";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Fila de envio da Central do WhatsApp, chamada a cada minuto pelo pg_cron. */
async function handle(req: NextRequest) {
  const received = req.headers.get("x-cron-secret") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!process.env.CRON_SECRET || received !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const db = createAdminSupabaseClient();
    // A IA responde antes da fila rodar: a resposta sai no mesmo minuto.
    const ia = await runIa(db).catch((e) => ({ erro: e instanceof Error ? e.message : "erro" }));
    const fila = await runFila(db);
    // Grupo de WhatsApp (AstraCalls): independente da fila da API oficial.
    const grupo = await runGrupo(db).catch((e) => ({ erro: e instanceof Error ? e.message : "erro" }));
    return NextResponse.json({ ...fila, ia, grupo });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "erro" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) { return handle(req); }
export async function POST(req: NextRequest) { return handle(req); }
