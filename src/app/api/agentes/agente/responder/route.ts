import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { authenticateAgent } from "@/lib/esteira/auth";
import { lerAgente, lerTextoMensagem, registrarRespostaDoAgente } from "@/lib/agentes/mensagens";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST /api/agentes/agente/responder { agente, texto, responde_a? } — o agente responde
// (ou escreve por iniciativa) na conversa da plataforma.
export async function POST(req: NextRequest) {
  const auth = authenticateAgent(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await req.json().catch(() => null) as { agente?: unknown; texto?: unknown; responde_a?: unknown } | null;
  const agente = lerAgente(body?.agente);
  const texto = lerTextoMensagem(body?.texto);
  if (!agente) return NextResponse.json({ error: 'Informe "agente" (alfred ou bruce).' }, { status: 400 });
  if (!texto) return NextResponse.json({ error: 'Informe "texto" (até 4000 caracteres).' }, { status: 400 });
  const respondeA = typeof body?.responde_a === "string" && UUID.test(body.responde_a) ? body.responde_a : null;
  try {
    const r = await registrarRespostaDoAgente(createAdminSupabaseClient(), auth.ownerId, agente, texto, respondeA);
    return NextResponse.json({ ok: true, id: r.id });
  } catch {
    return NextResponse.json({ error: "Não foi possível gravar a resposta." }, { status: 500 });
  }
}
