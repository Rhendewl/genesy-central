import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { esteiraPanelContext } from "@/lib/esteira/auth";
import { enviarParaAgente, lerAgente, lerTextoMensagem } from "@/lib/agentes/mensagens";

export const dynamic = "force-dynamic";

// GET /api/agentes/mensagens?agente=alfred — a conversa com o agente (mais recentes por último)
export async function GET(req: NextRequest) {
  const ctx = await esteiraPanelContext();
  if (!ctx) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  if (!ctx.canManage) return NextResponse.json({ error: "Apenas administradores" }, { status: 403 });
  const agente = lerAgente(req.nextUrl.searchParams.get("agente"));
  if (!agente) return NextResponse.json({ error: "Agente inválido" }, { status: 400 });
  const { data, error } = await createAdminSupabaseClient().from("agentes_mensagens")
    .select("id,agente,direcao,origem,autor_nome,texto,status,responde_a,created_at,entregue_at")
    .eq("owner_id", ctx.ownerId).eq("agente", agente)
    // Sem histórico: só as últimas 24 h (o resto é apagado pela limpeza automática).
    .gte("created_at", new Date(Date.now() - 24 * 3_600_000).toISOString())
    .order("created_at", { ascending: false }).limit(60);
  if (error) return NextResponse.json({ error: "Não foi possível carregar a conversa." }, { status: 500 });
  return NextResponse.json({ mensagens: (data ?? []).reverse() });
}

// POST /api/agentes/mensagens { agente, texto } — escreve para o agente
export async function POST(req: NextRequest) {
  const ctx = await esteiraPanelContext();
  if (!ctx) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  if (!ctx.canManage) return NextResponse.json({ error: "Apenas administradores" }, { status: 403 });
  const body = await req.json().catch(() => null) as { agente?: unknown; texto?: unknown } | null;
  const agente = lerAgente(body?.agente);
  const texto = lerTextoMensagem(body?.texto);
  if (!agente || !texto) return NextResponse.json({ error: "Escreva a mensagem (até 4000 caracteres)." }, { status: 400 });
  const db = createAdminSupabaseClient();
  const { data: perfil } = await db.from("user_profiles").select("full_name").eq("auth_user_id", ctx.user.id).limit(1).maybeSingle();
  try {
    const msg = await enviarParaAgente(db, { ownerId: ctx.ownerId, agente, texto, origem: "plataforma", autorUserId: ctx.user.id, autorNome: ((perfil?.full_name as string | undefined) ?? "").split(" ")[0] || null });
    return NextResponse.json({ ok: true, mensagem: msg });
  } catch {
    return NextResponse.json({ error: "Não foi possível enviar." }, { status: 500 });
  }
}
