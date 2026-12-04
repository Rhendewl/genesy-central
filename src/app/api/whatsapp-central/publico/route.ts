import { NextRequest, NextResponse } from "next/server";
import { filtrosVazios, normalizarFiltros } from "@/lib/whatsapp-central/rules";
import { erro, montarPublico, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

/** Quantos leads o filtro alcança, antes de criar o disparo. */
export async function POST(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as { filtros?: unknown } | null;
  const filtros = normalizarFiltros(body?.filtros);
  if (filtrosVazios(filtros)) return NextResponse.json({ resumo: null });
  try {
    const { resumo } = await montarPublico(auth.db, auth.ownerId, filtros);
    return NextResponse.json({ resumo });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao montar o público");
  }
}
