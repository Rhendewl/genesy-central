import { NextRequest, NextResponse } from "next/server";
import { carregarPorToken } from "@/lib/aovivo/publico";

export const dynamic = "force-dynamic";

/** Registra o primeiro clique da pessoa no botão da oferta fixada. */
export async function POST(_req: NextRequest, { params }: { params: { token: string } }) {
  const ctx = await carregarPorToken(params.token);
  if (!ctx) return NextResponse.json({ error: "Link inválido" }, { status: 404 });
  await ctx.db
    .from("aovivo_inscricoes")
    .update({ clicou_oferta_em: new Date().toISOString() })
    .eq("id", ctx.inscricao.id)
    .is("clicou_oferta_em", null);
  return NextResponse.json({ ok: true });
}
