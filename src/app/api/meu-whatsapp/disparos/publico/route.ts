import { NextRequest, NextResponse } from "next/server";
import { lerSelecao, validarSelecao } from "@/lib/whatsapp-corretor/disparos-rules";
import { montarPublico } from "@/lib/whatsapp-corretor/disparos-server";
import { ErroCorretor } from "@/lib/whatsapp-corretor/rules";
import { contextoCorretor, erro } from "@/lib/whatsapp-corretor/server";

export const dynamic = "force-dynamic";

/** Conta quem recebe com a escolha atual (antes de criar). */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const ctx = await contextoCorretor(typeof body?.corretor === "string" ? body.corretor : null);
  if ("response" in ctx) return ctx.response;
  try {
    const selecao = lerSelecao(body?.selecao as Record<string, unknown>);
    validarSelecao(selecao);
    const publico = await montarPublico(ctx.db, ctx.ownerId, ctx.alvo, selecao);
    return NextResponse.json({ publico: { ...publico, destinatarios: undefined, total: publico.destinatarios.length } });
  } catch (e) {
    if (e instanceof ErroCorretor) return NextResponse.json({ publico: null, motivo: e.message });
    return erro(e instanceof Error ? e.message : "Erro ao contar");
  }
}
