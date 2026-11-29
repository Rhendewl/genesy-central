import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { autenticarAgenteGideon } from "@/lib/gideon/agente/ponte";

export const dynamic = "force-dynamic";

// POST /api/gideon/agente/pedidos — o servidor dos agentes pega os pedidos pendentes
// (cada um é entregue uma única vez). Pedidos com mais de 15 minutos expiram.
export async function POST(req: NextRequest) {
  const auth = autenticarAgenteGideon(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { data, error } = await createAdminSupabaseClient().rpc("gideon_claim_pedidos", { p_owner: auth.ownerId });
  if (error) return NextResponse.json({ error: "Não foi possível buscar os pedidos." }, { status: 500 });
  return NextResponse.json(data ?? { pedidos: [], expirados: 0 });
}
