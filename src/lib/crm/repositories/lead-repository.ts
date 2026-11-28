import type { SupabaseClient } from "@supabase/supabase-js";
import type { LeadPerfil } from "@/lib/crm/lead-perfil";

export interface LeadRow {
  id:            string;
  user_id:       string;
  pipeline_id:   string | null;
  stage_id:      string | null;
  kanban_column: string | null;
}

export interface CreateLeadParams {
  page_id?: string | null;
  leadgen_id?: string | null;
  campaign_name?: string | null;
  ad_name?: string | null;
  meta_form_answers?: { name: string; values: string[] }[];
  user_id:       string;
  pipeline_id:   string;
  stage_id:      string;
  kanban_column: string | null;
  name:          string;
  contact:       string;
  email:         string | null;
  source:        string;
  origin_id?:    string | null;
  form_id?:      string | null;
  form_name?:    string | null;
  assigned_to?:  string | null;
  tags?:         string[];
  deal_value?:   number;
  notes?:        string | null;
  integration_notes?: string | null;
  /** Só para criação manual: perfil escolhido no formulário do CRM. */
  perfil?:       LeadPerfil | null;
  entered_at?:   string;
  received_at?:  string | null;
  is_duplicate?: boolean;
  iq_score?:     number | null;
  ie_score?:     number | null;
}

export interface MoveLeadRpcParams {
  leadId:   string;
  stageId:  string;
  note:     string | null;
  movedBy:  string | null;
}

export interface MoveLeadRpcResult {
  lead_id:       string;
  pipeline_id:   string;
  stage_id:      string;
  from_stage_id: string | null;
  from_column:   string | null;
  to_column:     string | null;
}

export interface CopyLeadRpcParams {
  leadId: string;
  stageId: string;
  note: string | null;
  assigneeId: string | null;
}

export interface CopyLeadRpcResult {
  lead_id: string;
  canonical_lead_id: string;
  pipeline_id: string;
  stage_id: string;
  already_exists: boolean;
}

export class LeadRepository {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(private readonly db: SupabaseClient<any, any, any>) {}

  async createLead(params: CreateLeadParams): Promise<string> {
    const { data, error } = await this.db
      .from("leads")
      .insert({
        ...(params.leadgen_id ? { leadgen_id: params.leadgen_id, page_id: params.page_id,
          campaign_name: params.campaign_name, ad_name: params.ad_name, meta_form_answers: params.meta_form_answers } : {}),
        user_id:       params.user_id,
        pipeline_id:   params.pipeline_id,
        stage_id:      params.stage_id,
        kanban_column: params.kanban_column,
        name:          params.name,
        contact:       params.contact,
        email:         params.email,
        source:        params.source,
        origin_id:     params.origin_id     ?? null,
        form_id:       params.form_id       ?? null,
        form_name:     params.form_name     ?? null,
        assigned_to:   params.assigned_to   ?? null,
        tags:          params.tags          ?? [],
        deal_value:    params.deal_value    ?? 0,
        notes:         params.notes         ?? null,
        integration_notes: params.integration_notes ?? null,
        ...(params.perfil ? { perfil: params.perfil, perfil_manual: true } : {}),
        ...(params.received_at !== undefined ? { received_at: params.received_at } : {}),
        entered_at:    params.entered_at    ?? new Date().toISOString().split("T")[0],
        is_duplicate:  params.is_duplicate  ?? false,
        iq_score:      params.iq_score      ?? null,
        ie_score:      params.ie_score      ?? null,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);

    await this.db.from("crm_lead_stage_history").insert({
      lead_id:     data.id,
      pipeline_id: params.pipeline_id,
      stage_id:    params.stage_id,
      from_column: null,
      to_column:   params.kanban_column,
      moved_by:    null,
      note:        null,
    });

    return data.id;
  }

  async findById(leadId: string, userId: string): Promise<LeadRow | null> {
    const { data } = await this.db
      .from("leads")
      .select("id, user_id, pipeline_id, stage_id, kanban_column")
      .eq("id", leadId)
      .eq("user_id", userId)
      .maybeSingle();
    return data ?? null;
  }

  // Calls the crm_move_lead Postgres function: atomically updates the lead,
  // inserts crm_lead_stage_history and lead_movements within one transaction,
  // then returns the result. LeadService publishes events only after this resolves.
  async moveLeadTransactional(params: MoveLeadRpcParams): Promise<MoveLeadRpcResult> {
    const { data, error } = await this.db.rpc("crm_move_lead", {
      p_lead_id:  params.leadId,
      p_stage_id: params.stageId,
      p_note:     params.note,
      p_moved_by: params.movedBy,
    });

    if (error) throw new Error(error.message);

    const rows = data as MoveLeadRpcResult[] | null;
    if (!rows?.length) throw new Error("MOVE_FAILED");

    return rows[0];
  }

  async copyLeadToPipeline(params: CopyLeadRpcParams): Promise<CopyLeadRpcResult> {
    const { data, error } = await this.db.rpc("crm_copy_lead_to_pipeline", {
      p_lead_id: params.leadId,
      p_stage_id: params.stageId,
      p_note: params.note,
      p_assignee_id: params.assigneeId,
    });
    if (error) throw new Error(error.message);
    const rows = data as CopyLeadRpcResult[] | null;
    if (!rows?.length) throw new Error("COPY_FAILED");
    return rows[0];
  }

  /** Grava o produto e o valor da venda no lead. Lança LEAD_NOT_FOUND se o lead não existir ou não for visível. */
  /** Nome, contato e perfil do lead, usados para cadastrar o cliente da venda. */
  async findSaleContext(leadId: string): Promise<{ name: string; contact: string | null; email: string | null; perfil: string | null } | null> {
    const { data } = await this.db
      .from("leads")
      .select("name, contact, email, perfil")
      .eq("id", leadId)
      .maybeSingle();
    return (data as { name: string; contact: string | null; email: string | null; perfil: string | null } | null) ?? null;
  }

  async recordSale(
    leadId: string,
    sale: { productId: string; value: number; billing: "mensal" | "unico" | null; clientId: string | null },
  ): Promise<void> {
    const { data, error } = await this.db
      .from("leads")
      .update({ product_id: sale.productId, deal_value: sale.value, sale_billing: sale.billing, agency_client_id: sale.clientId })
      .eq("id", leadId)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("LEAD_NOT_FOUND");
  }

  // IE é recalculado a cada movimentação (LeadScoreEngine.calculateIE). Grava
  // via UPDATE simples logo após o commit da RPC — mais simples e de menor
  // risco do que estender crm_move_lead para fazer isso na mesma transação.
  async updateIeScore(leadId: string, ieScore: number): Promise<void> {
    await this.db.from("leads").update({ ie_score: ieScore }).eq("id", leadId);
  }
}
