import { NextRequest, NextResponse } from "next/server";
import { LEAD_COLUNAS, entregarLead, erro, linhaParaLead, paginaDoDono, requireLpAdmin } from "@/lib/lp/server";

export const dynamic = "force-dynamic";

/** Reenvia um lead ao webhook da página (botão do painel). */
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { data } = await db.from("lp_leads").select(LEAD_COLUNAS).eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!data) return erro("Lead não encontrado", 404);
  const lead = linhaParaLead(data);
  const pagina = await paginaDoDono(db, ownerId, lead.pagina_id);
  if (!pagina?.webhook_url) return erro("Esta página não tem webhook configurado", 400);
  const r = await entregarLead(db, pagina, lead);
  const { data: depois } = await db.from("lp_leads").select(LEAD_COLUNAS).eq("id", lead.id).single();
  return NextResponse.json({ ...r, lead: depois ? linhaParaLead(depois) : lead });
}
