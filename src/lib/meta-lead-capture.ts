import { distributeFormLead } from "@/lib/crm/lead-roulette";
import { acharMesmoLead } from "@/lib/crm/mesmo-lead";
import { crmDate } from "@/lib/crm/operation-analytics";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptToken } from "@/lib/crypto";
import { fetchMetaLead } from "@/lib/meta-leads";
import { LeadService } from "@/lib/crm/lead-service";

export type MetaLeadEvent = { page_id: string; leadgen_id: string; form_id: string; created_time?: number; ad_id?: string };
export type FormRoute = { form_id: string; form_name?: string | null; is_active: boolean; crm_pipeline_id: string | null; crm_stage_id: string | null; assigned_to?: string | null; crm_deal_value?: number };
export function resolveFormRoute(routes: FormRoute[], formId: string, legacyCapture = false) {
  // An explicitly paused form stays paused even when all forms are paused.
  if (!routes.length) return { capture: legacyCapture, route: null }; // Only explicitly preserved legacy page configuration.
  const route = routes.find((item) => item.form_id === formId);
  return { capture: Boolean(route?.is_active), route: route ?? null };
}

export type CaptureOptions = {
  /** Hora de chegada no CRM. Sem valor, usa a hora em que o lead foi enviado na Meta. */
  receivedAt?: string;
};

export async function captureMetaLead(db: SupabaseClient, event: MetaLeadEvent, ownerId: string, options: CaptureOptions = {}) {
  const { data: page, error: pageError } = await db.from("meta_page_subscriptions")
    .select("user_id,encrypted_page_token,platform_account_id,capture_unconfigured_forms").eq("user_id", ownerId).eq("meta_page_id", event.page_id).eq("is_active", true).maybeSingle();
  if (pageError) throw new Error(pageError.message);
  if (!page) return { status: "skipped", step: "page_inactive" };
  const { data: subscriptions, error: routeError } = await db.from("meta_form_subscriptions")
    .select("form_id,form_name,is_active,crm_pipeline_id,crm_stage_id,assigned_to,crm_deal_value").eq("user_id", ownerId).eq("page_id", event.page_id);
  if (routeError) throw new Error(routeError.message);
  const routing = resolveFormRoute(subscriptions ?? [], event.form_id, page.capture_unconfigured_forms === true);
  if (!routing.capture) return { status: "skipped", step: "form_paused_or_unconfigured" };
  const existing = await db.from("leads").select("id").eq("user_id", ownerId).eq("leadgen_id", event.leadgen_id).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return { status: "duplicate", step: "already_captured", lead_id: existing.data.id };

  const roulette = await db.from("crm_roulette_forms").select("roulette_id")
    .eq("user_id", ownerId).eq("source_kind", "meta").eq("form_id", event.form_id).eq("page_id", event.page_id).maybeSingle();
  // Se a consulta da fila falhar, segue pela etapa fixa; a distribuição abaixo ainda confere a fila no banco.
  if (roulette.error) console.error("[meta-lead] Falha ao consultar fila da roleta", roulette.error.message);
  let stageId = routing.route?.crm_stage_id;
  const assignedTo = routing.route?.assigned_to ?? null;
  if (!roulette.data) {
  if (stageId) {
    const stage = await db.from("crm_stages").select("id,crm_pipelines!inner(user_id,is_active)")
      .eq("id", stageId).eq("pipeline_id", routing.route!.crm_pipeline_id!).eq("is_active", true)
      .eq("crm_pipelines.user_id", ownerId).eq("crm_pipelines.is_active", true).maybeSingle();
    if (stage.error || !stage.data) throw new Error("O CRM ou a etapa configurada não está disponível. Atualize o destino deste formulário.");
  } else {
    // Preserve pre-existing captures through their legacy entry stage.
    const legacy = await db.from("crm_stages").select("id,crm_pipelines!inner(user_id,is_active)")
      .eq("crm_pipelines.user_id", ownerId).eq("crm_pipelines.is_active", true).eq("is_active", true)
      .eq("legacy_column", "novo_lead").order("order_index").limit(1).maybeSingle();
    if (legacy.error || !legacy.data) throw new Error("Escolha o CRM e a etapa de entrada em CRM → Formulários Meta.");
    stageId = legacy.data.id;
  }
  if (assignedTo) {
    const assignee = await db.from("user_profiles").select("id,auth_user_id").eq("id", assignedTo).eq("owner_id", ownerId).or("is_active.eq.true,pausado_em.not.is.null").maybeSingle();
    if (assignee.error || !assignee.data?.auth_user_id) throw new Error("O responsável configurado não está disponível. Atualize o responsável deste formulário.");
  }
  }
  let encrypted = page.encrypted_page_token;
  if (!encrypted && page.platform_account_id) {
    const token = await db.from("meta_tokens").select("encrypted_token").eq("user_id", ownerId)
      .eq("platform_account_id", page.platform_account_id).maybeSingle();
    encrypted = token.data?.encrypted_token;
  }
  if (!encrypted) throw new Error("Página sem autorização. Sincronize ou reconecte a conta Meta.");
  const lead = await fetchMetaLead(event.leadgen_id, decryptToken(encrypted));
  const originalTime = lead.created_time ? Date.parse(lead.created_time) : NaN;
  const arrivalMs = Number.isFinite(originalTime) ? originalTime : (event.created_time ?? NaN) * 1000;
  const receivedAt = options.receivedAt
    ?? (Number.isFinite(arrivalMs) && Number.isFinite(new Date(arrivalMs).getTime()) ? new Date(arrivalMs).toISOString() : undefined);
  const notes = ["Formulário instantâneo Meta", `Formulário: ${routing.route?.form_name || event.form_id}`,
    ...(lead.campaign_name ? [`Campanha: ${lead.campaign_name}`] : []),
    ...(lead.ad_name ? [`Anúncio: ${lead.ad_name}`] : []), "", "Respostas do formulário",
    ...lead.custom_fields.map((field) => `${field.label}: ${field.value}`)].join("\n");
  const formName = routing.route?.form_name?.trim();
  const leadName = lead.full_name?.trim() || lead.first_name?.trim() || "Lead Meta";

  // Quem agendou antes de o lead da Meta chegar já tem lead criado pela agenda:
  // junta as respostas nesse lead em vez de criar outro (ele fica na etapa do agendamento).
  const juntado = await juntarAoLeadDoAgendamento(db, ownerId, lead, event, notes, routing.route?.form_name ?? null);
  if (juntado) return { status: "duplicate", step: "merged_with_booking", lead_id: juntado };

  const payload = {
    user_id: ownerId, name: `${leadName}${formName ? ` | ${formName}` : ""}`,
    deal_value: Number(routing.route?.crm_deal_value ?? 0),
    contact: lead.phone || lead.email || "", email: lead.email, source: "meta_lead_ads",
    page_id: event.page_id, leadgen_id: event.leadgen_id, form_id: event.form_id,
    form_name: routing.route?.form_name ?? null, campaign_name: lead.campaign_name, ad_name: lead.ad_name,
    meta_form_answers: lead.answers, integration_notes: notes,
    received_at: receivedAt,
    entered_at: receivedAt ? crmDate(receivedAt) : undefined,
  };
  const distribution = await distributeFormLead(db, {
    ownerId, source: "meta", formId: event.form_id, pageId: event.page_id,
    eventId: event.leadgen_id, payload,
  });
  if (distribution.matched) return {
    status: distribution.status === "distributed" ? "processed" : distribution.status === "pending" ? "skipped" : "duplicate",
    step: distribution.status === "pending" ? "roulette_pending" : "done", lead_id: distribution.lead_id,
  };
  const result = await new LeadService(db).createLead({ ...payload, assigned_to: assignedTo, stageId: stageId! });
  if (!result.ok) {
    // A simultaneous delivery may have won the database uniqueness race.
    const concurrent = await db.from("leads").select("id").eq("user_id", ownerId).eq("leadgen_id", event.leadgen_id).maybeSingle();
    if (concurrent.data) return { status: "duplicate", step: "already_captured", lead_id: concurrent.data.id };
    throw new Error(result.error || "Não foi possível salvar o lead no CRM.");
  }
  return { status: "processed", step: "done", lead_id: result.leadId };
}

export async function processMetaLeadEvent(db: SupabaseClient, event: MetaLeadEvent, ownerId: string, options: CaptureOptions = {}) {
  const { data: log, error } = await db.from("meta_webhook_logs").insert({
    user_id: ownerId, page_id: event.page_id, form_id: event.form_id, leadgen_id: event.leadgen_id,
    payload: event, status: "received", step: "received",
  }).select("id").single();
  if (error) throw new Error(error.message);
  try {
    const result = await captureMetaLead(db, event, ownerId, options);
    const saved = await db.from("meta_webhook_logs").update({ ...result, processed_at: new Date().toISOString() }).eq("id", log.id);
    if (saved.error) throw new Error(saved.error.message);
    return result;
  } catch (error) {
    await db.from("meta_webhook_logs").update({ status: "error", step: "capture_failed", error_message: error instanceof Error ? error.message : "Falha na captura", processed_at: new Date().toISOString() }).eq("id", log.id);
    throw error;
  }
}

/** Lead criado por um agendamento nos últimos 7 dias com o mesmo e-mail/telefone recebe os dados do formulário da Meta. */
async function juntarAoLeadDoAgendamento(db: SupabaseClient, ownerId: string, lead: Awaited<ReturnType<typeof fetchMetaLead>>, event: MetaLeadEvent, notes: string, formName: string | null): Promise<string | null> {
  const desde = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data: agendados } = await db.from("appointment_bookings").select("lead_id").eq("user_id", ownerId).not("lead_id", "is", null).gte("created_at", desde).limit(500);
  const ids = Array.from(new Set((agendados ?? []).map((b) => b.lead_id as string)));
  if (!ids.length) return null;
  const alvo = await acharMesmoLead(db, ownerId, lead.email, lead.phone, { ids });
  if (!alvo) return null;
  const { data: atual } = await db.from("leads").select("integration_notes, leadgen_id, email, contact").eq("id", alvo).maybeSingle();
  if (atual?.leadgen_id) return null; // já tem um formulário da Meta: deixa a captura normal seguir
  await db.from("leads").update({
    leadgen_id: event.leadgen_id, form_id: event.form_id, page_id: event.page_id, form_name: formName,
    campaign_name: lead.campaign_name, ad_name: lead.ad_name, meta_form_answers: lead.answers,
    integration_notes: [atual?.integration_notes, notes].filter(Boolean).join("\n\n"),
    ...(!atual?.email && lead.email ? { email: lead.email } : {}),
    updated_at: new Date().toISOString(),
  }).eq("id", alvo);
  return alvo;
}
