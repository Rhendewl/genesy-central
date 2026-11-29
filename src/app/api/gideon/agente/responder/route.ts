import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { autenticarAgenteGideon, lerRespostaAgente } from "@/lib/gideon/agente/ponte";
import { registrarAcao } from "@/lib/gideon/chat/acoes";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST /api/gideon/agente/responder
//   { id, texto, propostas?: [{ tool, args }], acoes?: [{ tool, resumo }] }  → resposta
//   { id, erro: "..." }                                                        → não deu para responder
export async function POST(req: NextRequest) {
  const auth = autenticarAgenteGideon(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!UUID.test(id)) return NextResponse.json({ error: 'Informe "id" do pedido.' }, { status: 400 });

  const db = createAdminSupabaseClient();
  const { data: pedido } = await db.from("gideon_pedidos").select("id,user_id,status").eq("id", id).eq("owner_id", auth.ownerId).maybeSingle();
  if (!pedido) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  if (pedido.status === "respondido" || pedido.status === "erro") return NextResponse.json({ error: "Este pedido já foi respondido." }, { status: 409 });

  const agora = new Date().toISOString();
  if (typeof body?.erro === "string" && body.erro.trim()) {
    await db.from("gideon_pedidos").update({ status: "erro", resposta: { erro: body.erro.trim().slice(0, 500) }, respondido_at: agora }).eq("id", id);
    return NextResponse.json({ ok: true });
  }

  const lida = lerRespostaAgente(body);
  if (!lida.ok) return NextResponse.json({ error: lida.error }, { status: 400 });
  const { error } = await db.from("gideon_pedidos").update({ status: "respondido", resposta: lida.value, respondido_at: agora }).eq("id", id);
  if (error) return NextResponse.json({ error: "Não foi possível gravar a resposta." }, { status: 500 });

  // O que a sessão gravou direto (tarefas) entra no histórico de ações do Gideon.
  for (const a of lida.value.acoes) {
    await registrarAcao(db, { ownerId: auth.ownerId, actorUserId: pedido.user_id as string, tool: a.tool, args: {}, resumo: a.resumo, status: "feita" });
  }
  return NextResponse.json({ ok: true });
}
