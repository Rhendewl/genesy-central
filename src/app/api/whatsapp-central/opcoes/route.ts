import { NextResponse } from "next/server";
import { carregarOpcoesPublico } from "@/lib/whatsapp-central/opcoes-server";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

/** O que os filtros de público e os gatilhos oferecem: o mesmo que existe no CRM. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await carregarOpcoesPublico(auth.db, auth.ownerId));
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar");
  }
}
