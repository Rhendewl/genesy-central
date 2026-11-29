import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { exigirAdminGideon } from "@/lib/gideon/acesso";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { ferramentaPorNome } from "@/lib/gideon/chat/ferramentas";
import { linkDaAcao } from "@/lib/gideon/chat/acoes";
import type { RespostaAgente } from "@/lib/gideon/agente/ponte";

export const dynamic = "force-dynamic";

const LIMITE_MS = 15 * 60_000;

// GET /api/gideon/pedidos/:id — o chat acompanha o pedido até a sessão responder.
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const acesso = await exigirAdminGideon();
  if (!acesso.ok) return NextResponse.json({ error: acesso.error }, { status: acesso.status });

  const db = createAdminSupabaseClient();
  const { data: p } = await db.from("gideon_pedidos").select("id,status,resposta,created_at")
    .eq("id", params.id).eq("user_id", acesso.authUserId).maybeSingle();
  if (!p) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });

  if ((p.status === "pendente" || p.status === "entregue") && Date.now() - new Date(p.created_at as string).getTime() > LIMITE_MS) {
    await db.from("gideon_pedidos").update({ status: "expirado" }).eq("id", p.id).in("status", ["pendente", "entregue"]);
    p.status = "expirado";
  }

  if (p.status === "pendente" || p.status === "entregue") return NextResponse.json({ status: p.status });
  if (p.status === "expirado") return NextResponse.json({ status: "erro", erro: "O Gideon não respondeu a tempo. A sessão dele no servidor pode estar parada." });
  if (p.status === "erro") return NextResponse.json({ status: "erro", erro: (p.resposta as { erro?: string } | null)?.erro ?? "O Gideon não conseguiu responder." });

  const r = p.resposta as RespostaAgente;
  return NextResponse.json({
    status: "respondido",
    texto: r.texto,
    propostas: (r.propostas ?? []).map(pr => {
      const f = ferramentaPorNome(pr.tool);
      return { id: randomUUID(), tool: pr.tool, args: pr.args, resumo: f?.resumo ? f.resumo(pr.args) : pr.tool };
    }),
    acoes: (r.acoes ?? []).map(a => ({ tool: a.tool, resumo: a.resumo, url: linkDaAcao(a.tool, null, a.id), ok: true })),
  });
}
