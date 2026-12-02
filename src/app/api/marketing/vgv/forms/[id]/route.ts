import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { apiError, getMarketingServerContext } from "@/lib/marketing/server";
import { normalizeVgvCustomFields } from "@/lib/marketing/vgv-intelligence";

// PATCH aceita só o status (pausar/ativar) ou a edição completa do formulário
// (nome, regras de comissão e perguntas extras). O cliente e o link não mudam.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> | { id: string } }) {
  const db = await createServerSupabaseClient();
  try {
    await getMarketingServerContext(db);
    const { id } = await params;
    const body = await req.json() as Record<string, unknown>;
    const update: Record<string, unknown> = {};

    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "paused") throw Object.assign(new Error("Status inválido"), { status: 400 });
      update.status = body.status;
    }

    const editsForm = ["name", "default_commission_percentage", "include_agency_commission", "agency_share_percentage", "custom_fields"].some((key) => key in body);
    if (editsForm) {
      const { data: current } = await db.from("marketing_vgv_forms").select("id, client:agency_clients(name)").eq("id", id).maybeSingle();
      if (!current) throw Object.assign(new Error("Formulário não encontrado"), { status: 404 });
      const clientName = (current.client as { name?: string } | null)?.name ?? "cliente";
      const commission = Number(body.default_commission_percentage ?? 0);
      const share = Number(body.agency_share_percentage ?? 0);
      if (![commission, share].every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) throw Object.assign(new Error("Percentuais devem estar entre 0% e 100%"), { status: 400 });
      update.name = String(body.name || `Registro de venda — ${clientName}`).trim().slice(0, 160);
      update.default_commission_percentage = commission;
      update.include_agency_commission = body.include_agency_commission === true;
      update.agency_share_percentage = body.include_agency_commission === true ? share : 0;
      update.custom_fields = normalizeVgvCustomFields(body.custom_fields);
    }

    if (!Object.keys(update).length) throw Object.assign(new Error("Nada para atualizar"), { status: 400 });
    const { data, error } = await db.from("marketing_vgv_forms").update(update).eq("id", id).select("*").single();
    if (error) throw new Error(error.message);
    return NextResponse.json({
      success: true,
      form: { ...data, default_commission_percentage: Number(data.default_commission_percentage), agency_share_percentage: Number(data.agency_share_percentage) },
    });
  } catch (error) { const parsed = apiError(error); return NextResponse.json({ error: parsed.message }, { status: parsed.status }); }
}
