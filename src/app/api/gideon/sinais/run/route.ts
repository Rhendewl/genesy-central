import { NextResponse } from "next/server";
import { exigirAdminGideon } from "@/lib/gideon/acesso";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { runGideonForOwner } from "@/lib/gideon/motor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/gideon/sinais/run → recalcula os sinais da conta agora (botão "Atualizar")
export async function POST() {
  const acesso = await exigirAdminGideon();
  if (!acesso.ok) return NextResponse.json({ error: acesso.error }, { status: acesso.status });
  try {
    return NextResponse.json(await runGideonForOwner(createAdminSupabaseClient(), acesso.ownerId));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Falha desconhecida" }, { status: 500 });
  }
}
