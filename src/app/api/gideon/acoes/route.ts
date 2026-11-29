import { NextRequest, NextResponse } from "next/server";
import { exigirAdminGideon } from "@/lib/gideon/acesso";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { ferramentaPorNome } from "@/lib/gideon/chat/ferramentas";
import { linkDaAcao, registrarAcao } from "@/lib/gideon/chat/acoes";

export const dynamic = "force-dynamic";

// POST /api/gideon/acoes  { tool, args } → executa uma ação que pedia confirmação (lançamentos)
export async function POST(req: NextRequest) {
  const acesso = await exigirAdminGideon();
  if (!acesso.ok) return NextResponse.json({ error: acesso.error }, { status: acesso.status });

  const body = await req.json().catch(() => null) as { tool?: unknown; args?: unknown } | null;
  const f = typeof body?.tool === "string" ? ferramentaPorNome(body.tool) : undefined;
  const args = body?.args && typeof body.args === "object" && !Array.isArray(body.args) ? body.args as Record<string, unknown> : null;
  if (!f || f.tipo !== "confirmar" || !args) return NextResponse.json({ error: "Ação inválida" }, { status: 400 });

  const db = createAdminSupabaseClient();
  const resumo = f.resumo ? f.resumo(args) : f.name;
  try {
    const resultado = await f.run(args, { ownerId: acesso.ownerId, actorUserId: acesso.authUserId });
    await registrarAcao(db, { ownerId: acesso.ownerId, actorUserId: acesso.authUserId, tool: f.name, args, resumo, status: "feita", resultado });
    return NextResponse.json({ ok: true, resumo, url: linkDaAcao(f.name, resultado) });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Falha ao executar";
    await registrarAcao(db, { ownerId: acesso.ownerId, actorUserId: acesso.authUserId, tool: f.name, args, resumo, status: "erro", erro: msg });
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
