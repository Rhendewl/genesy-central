import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { runFila } from "@/lib/whatsapp-central/engine";
import { runIa } from "@/lib/whatsapp-central/ia-server";
import { runGrupo } from "@/lib/whatsapp-grupo/engine";
import { runRotinas } from "@/lib/whatsapp-rotinas/engine";
import { clienteAstra } from "@/lib/whatsapp-grupo/server";
import { runCorretores } from "@/lib/whatsapp-corretor/engine";
import { AstraCallsAdmin, astraAdminConfig } from "@/lib/whatsapp-nurture/astracalls";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Fila de envio da Central do WhatsApp, chamada a cada minuto pelo pg_cron. */
async function handle(req: NextRequest) {
  const received = req.headers.get("x-cron-secret") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!process.env.CRON_SECRET || received !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const inicio = Date.now();
    const db = createAdminSupabaseClient();
    // Resposta rápida pelo WhatsApp de cada corretor (Meu WhatsApp): números do AstraCalls,
    // independentes da API oficial, então começa já e roda junto com o resto.
    const admin = astraAdminConfig();
    const corretoresP = runCorretores(db, admin ? new AstraCallsAdmin(admin) : null).catch((e) => ({ erro: e instanceof Error ? e.message : "erro" }));
    // A IA responde antes da fila rodar: a resposta sai no mesmo minuto.
    const ia = await runIa(db).catch((e) => ({ erro: e instanceof Error ? e.message : "erro" }));
    const fila = await runFila(db);
    // Grupo de WhatsApp (AstraCalls): independente da fila da API oficial.
    const grupo = await runGrupo(db).catch((e) => ({ erro: e instanceof Error ? e.message : "erro" }));
    // Rotinas (mensagens recorrentes para grupos) saem pelo mesmo número do grupo, depois dele.
    // Usa o tempo que sobrou do minuto; o que não couber continua na próxima rodada.
    const rotinas = await runRotinas(db, clienteAstra(), { orcamentoMs: Math.max(5_000, 50_000 - (Date.now() - inicio)) }).catch((e) => ({ erro: e instanceof Error ? e.message : "erro" }));
    const corretores = await corretoresP;
    return NextResponse.json({ ...fila, ia, grupo, rotinas, corretores });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "erro" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) { return handle(req); }
export async function POST(req: NextRequest) { return handle(req); }
