import { NextRequest, NextResponse } from "next/server";
import { buscarLeads } from "@/lib/whatsapp-corretor/disparos-server";
import { contextoCorretor, erro } from "@/lib/whatsapp-corretor/server";

export const dynamic = "force-dynamic";

/** Busca de leads para a escolha manual. */
export async function GET(req: NextRequest) {
  const ctx = await contextoCorretor(req.nextUrl.searchParams.get("corretor"));
  if ("response" in ctx) return ctx.response;
  try {
    const leads = await buscarLeads(ctx.db, ctx.ownerId, ctx.alvo, req.nextUrl.searchParams.get("q") ?? "");
    return NextResponse.json({ leads });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao buscar");
  }
}
