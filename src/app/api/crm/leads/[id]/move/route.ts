import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { LeadService } from "@/lib/crm/lead-service";
import { validateSaleInput } from "@/lib/crm/sale";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  const { id: leadId } = await params;
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const body = await req.json() as { stage_id?: string; note?: string; sale?: unknown };

  if (!body.stage_id) {
    return NextResponse.json({ error: "stage_id é obrigatório" }, { status: 400 });
  }

  // Venda realizada: produto e valor vêm da janela do CRM ao entrar numa etapa
  // de venda ganha. Opcional — automações e integrações continuam movendo sem.
  const { sale, error: saleError } = validateSaleInput(body.sale);
  if (saleError) return NextResponse.json({ error: saleError }, { status: 400 });

  const [{ data: ownerId }, { data: completo }] = sale
    ? await Promise.all([supabase.rpc("effective_owner_id"), supabase.rpc("current_member_has_full_crm_access")])
    : [{ data: null }, { data: true }];
  // Sem ser admin, a pessoa digita o nome do cliente; nunca escolhe um da lista nem recebe de volta.
  if (sale && completo !== true) sale.clientId = null;
  const service = new LeadService(supabase, undefined, ownerId ? { db: createAdminSupabaseClient(), ownerId } : undefined);
  const result  = await service.moveLead(leadId, body.stage_id, {
    note:    body.note,
    movedBy: user.id,
    sale,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 422 });
  }

  return NextResponse.json({
    ok: true,
    fromStageId: result.fromStageId,
    product: result.product ?? null,
    productCreated: result.productCreated === true,
    finance: result.finance ?? null,
    client: completo === true ? result.client ?? null : null,
    clientCreated: completo === true && result.clientCreated === true,
  });
}
