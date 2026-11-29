import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { authenticateAgent } from "@/lib/esteira/auth";
import { lerAgente } from "@/lib/agentes/mensagens";

export const dynamic = "force-dynamic";

// POST /api/agentes/agente/mensagens { agentes: ["alfred", "bruce"] } — o servidor dos agentes
// pega (uma única vez) as mensagens pendentes dos agentes com a sessão ligada.
export async function POST(req: NextRequest) {
  const auth = authenticateAgent(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await req.json().catch(() => null) as { agentes?: unknown } | null;
  const agentes = Array.isArray(body?.agentes) ? (body!.agentes as unknown[]).map(lerAgente).filter(Boolean) as string[] : [];
  if (agentes.length === 0) return NextResponse.json({ mensagens: [] });
  const { data, error } = await createAdminSupabaseClient().rpc("agentes_claim_mensagens", { p_owner: auth.ownerId, p_agentes: agentes });
  if (error) return NextResponse.json({ error: "Não foi possível buscar as mensagens." }, { status: 500 });
  return NextResponse.json(data ?? { mensagens: [] });
}
