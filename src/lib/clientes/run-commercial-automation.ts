import { format } from "date-fns";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildPublicUrl } from "@/lib/public-url";
import { sendCommercialEmail } from "@/lib/clientes/send-commercial-email";
import { loadLeadDevelopments, resolveCommercialTemplate, syncCommercialAccounts } from "@/lib/clientes/commercial-live-campaigns";
import {
  commercialAutomationWindow,
  commercialCollectionDue,
  evaluateCommercialSample,
  inferCommercialAutomationSlot,
  nextCommercialAutomationSlot,
  nextCommercialSendDate,
} from "@/lib/clientes/commercial-automation";
import type { CommercialFrequency } from "@/types/commercial-intelligence";

type AutomationSettings = {
  id: string;
  user_id: string;
  client_id: string;
  frequency: CommercialFrequency;
  meta_account_ids: string[];
  parser_pattern: string;
  parser_group: number;
  public_slug: string | null;
  minimum_leads: number;
  minimum_active_days: number;
  send_weekdays: number[];
  last_manual_send_at: string | null;
};

type AutomationResult = {
  clientId: string;
  status: "waiting" | "deferred" | "sent" | "partial" | "error";
  reason: string;
  collectionId?: string;
};

async function recordStatus(db: SupabaseClient, settingsId: string, status: AutomationResult["status"], reason: string, sent = false) {
  await db.from("commercial_intelligence_settings").update({
    last_automation_check_at: new Date().toISOString(),
    last_automation_status: status,
    last_automation_reason: reason,
    ...(sent ? { last_automatic_collection_at: new Date().toISOString() } : {}),
  }).eq("id", settingsId);
}

async function sendPendingDeliveries(params: {
  db: SupabaseClient;
  collection: { id: string; name: string };
  clientName: string;
  publicSlug: string;
}) {
  const { data: deliveries, error } = await params.db
    .from("commercial_collection_deliveries")
    .select("id,broker_id,recipient_email,status,attempts")
    .eq("collection_id", params.collection.id)
    .neq("status", "sent");
  if (error) throw new Error(error.message);
  if (!deliveries?.length) return { attempted: 0, sent: 0, failed: 0 };

  const analysisLink = buildPublicUrl(`/analise-comercial/${params.publicSlug}`);
  let sent = 0;
  let failed = 0;
  for (const delivery of deliveries) {
    const result = await sendCommercialEmail(params.db, {
      delivery, collectionId: params.collection.id, collectionName: params.collection.name,
      clientName: params.clientName, analysisLink,
    });
    if (result.accepted) sent++;
    else failed++;
  }
  return { attempted: deliveries.length, sent, failed };
}

async function processClient(db: SupabaseClient, settings: AutomationSettings, today: string): Promise<AutomationResult> {
  const [{ data: client, error: clientError }, { data: brokers, error: brokersError }, { data: recentCollections, error: collectionQueryError }] = await Promise.all([
    db.from("agency_clients").select("name").eq("id", settings.client_id).maybeSingle(),
    db.from("commercial_brokers").select("id,email,meta_account_ids").eq("client_id", settings.client_id).eq("is_active", true),
    db.from("commercial_collections").select("id,name,period_end,meta_snapshot").eq("client_id", settings.client_id).order("period_end", { ascending: false }).limit(20),
  ]);
  // Coleta criada pela abertura do link não conta como rodada: não pode adiar o envio programado.
  const lastCollection = (recentCollections ?? []).find((item) => (item.meta_snapshot as Record<string, unknown> | null)?.link_refresh !== true) ?? null;
  if (clientError || brokersError || collectionQueryError) throw new Error((clientError ?? brokersError ?? collectionQueryError)!.message);
  if (!client) throw new Error("Cliente não encontrado");
  if (!settings.public_slug) return defer("Configure o link público antes de ativar a automação.");

  if (lastCollection) {
    const snapshot = lastCollection.meta_snapshot as Record<string, unknown> | null;
    const recipients = Array.isArray(snapshot?.email_recipients)
      ? snapshot.email_recipients.filter((recipient): recipient is { broker_id: string; email: string } => Boolean(
        recipient && typeof recipient === "object" && "broker_id" in recipient && typeof recipient.broker_id === "string" && "email" in recipient && typeof recipient.email === "string",
      ))
      : [];
    if (snapshot?.automation === true && recipients.length) {
      const { error: recoveryError } = await db.from("commercial_collection_deliveries").upsert(recipients.map((recipient) => ({
        user_id: settings.user_id,
        collection_id: lastCollection.id,
        broker_id: recipient.broker_id,
        recipient_email: recipient.email,
      })), { onConflict: "collection_id,broker_id", ignoreDuplicates: true });
      if (recoveryError) throw new Error(recoveryError.message);
    }
    const retry = await sendPendingDeliveries({ db, collection: lastCollection, clientName: client.name, publicSlug: settings.public_slug });
    if (retry.attempted) {
      const reason = retry.failed
        ? `Envio parcial — ${retry.sent} e-mail(s) enviado(s) e ${retry.failed} pendente(s) para nova tentativa.`
        : `Envio concluído — ${retry.sent} e-mail(s) entregue(s) à fila.`;
      const status = retry.failed ? "partial" : "sent";
      await recordStatus(db, settings.id, status, reason);
      return { clientId: settings.client_id, status, reason, collectionId: lastCollection.id };
    }
  }

  const manualDate = settings.last_manual_send_at?.slice(0, 10) ?? null;
  const lastCycleDate = [lastCollection?.period_end ?? null, manualDate]
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1) ?? null;
  const due = commercialCollectionDue(lastCycleDate, today, settings.frequency);
  const nextSendDate = nextCommercialSendDate(lastCycleDate, today, settings.frequency, settings.send_weekdays);
  if (!due.due || nextSendDate !== today) {
    const reason = `Próximo envio programado para ${format(new Date(`${nextSendDate}T12:00:00`), "dd/MM/yyyy")}, se houver amostra suficiente.`;
    await recordStatus(db, settings.id, "waiting", reason);
    return { clientId: settings.client_id, status: "waiting", reason };
  }

  const window = commercialAutomationWindow(today);
  const accountIds = settings.meta_account_ids ?? [];
  if (!accountIds.length) return defer("Selecione ao menos uma conta Meta para a automação.");

  const { data: accounts } = await db
    .from("ad_platform_accounts")
    .select("id,status")
    .in("id", accountIds)
    .eq("user_id", settings.user_id);
  // Conta apagada da plataforma não trava a automação; conta existente e desconectada, sim.
  if (!accounts?.length || accounts.some((account) => account.status !== "connected")) {
    return defer("Uma ou mais contas Meta precisam ser reconectadas.");
  }

  const syncErrors = await syncCommercialAccounts(db, { userId: settings.user_id, accountIds, since: window.start, until: window.end });
  if (syncErrors) return defer(`${syncErrors} conta(s) Meta não puderam ser atualizadas. A coleta foi adiada para evitar dados incompletos.`);

  const { developments, totalLeads, activeDays } = await loadLeadDevelopments(db, { accountIds, since: window.start, until: window.end, parserPattern: settings.parser_pattern, parserGroup: settings.parser_group });
  const sample = evaluateCommercialSample({ leads: totalLeads, activeDays, minimumLeads: settings.minimum_leads, minimumActiveDays: settings.minimum_active_days });
  if (!sample.eligible) return defer(sample.reason);

  if (!developments.length) return defer("Nenhum empreendimento com leads foi identificado pelo padrão configurado.");

  const participatingBrokers = (brokers ?? []).filter((broker) => {
    const brokerAccountIds = broker.meta_account_ids?.length ? broker.meta_account_ids : accountIds;
    return developments.some((development) => development.platformAccountIds?.some((accountId) => brokerAccountIds.includes(accountId)));
  });
  // O link fixo funciona sem cadastro: a coleta é criada mesmo sem corretor com e-mail; só quem tem e-mail recebe o envio.
  const emailRecipients = participatingBrokers.filter((broker): broker is typeof broker & { email: string } => Boolean(broker.email));

  const lastSlot = lastCollection ? inferCommercialAutomationSlot(lastCollection.name, lastCollection.meta_snapshot as Record<string, unknown>) : null;
  const slot = nextCommercialAutomationSlot(lastSlot);
  const template = await resolveCommercialTemplate(db, settings.user_id);

  const collectionName = `${template.name} · ${format(new Date(`${today}T12:00:00`), "dd/MM/yyyy")}`;
  const automationKey = `commercial:${settings.client_id}:${today}`;
  const { data: createdCollection, error: collectionError } = await db.from("commercial_collections").insert({
    user_id: settings.user_id,
    client_id: settings.client_id,
    template_id: template.id,
    name: collectionName,
    slug: `analise-${today.replaceAll("-", "")}-${crypto.randomUUID().slice(0, 8)}`,
    period_start: window.start,
    period_end: window.end,
    status: "published",
    automation_key: automationKey,
    developments,
    meta_snapshot: { accounts: accountIds, questions: template.questions, logic_rules: template.logicRules, generated_at: new Date().toISOString(), campaign_filter: "lead_generation_only", automation: true, automation_template_slot: slot, active_days: activeDays, minimum_active_days: settings.minimum_active_days, minimum_leads: settings.minimum_leads, broker_ids: participatingBrokers.map((broker) => broker.id), broker_account_ids: Object.fromEntries(participatingBrokers.map((broker) => [broker.id, broker.meta_account_ids?.length ? broker.meta_account_ids : accountIds])), email_recipients: emailRecipients.map((broker) => ({ broker_id: broker.id, email: broker.email })) },
  }).select("id,name").single();
  const { data: existingCollection } = collectionError?.code === "23505"
    ? await db.from("commercial_collections").select("id,name").eq("automation_key", automationKey).maybeSingle()
    : { data: null };
  const collection = createdCollection ?? existingCollection;
  if (!collection) throw new Error(collectionError?.message ?? "Não foi possível criar a coleta");

  await db.from("commercial_collections").update({ status: "closed" }).eq("client_id", settings.client_id).eq("status", "published").neq("id", collection.id);

  const { error: deliveryError } = emailRecipients.length ? await db.from("commercial_collection_deliveries").upsert(emailRecipients.map((broker) => ({
    user_id: settings.user_id,
    collection_id: collection.id,
    broker_id: broker.id,
    recipient_email: broker.email,
    delivery_type: "automatic",
  })), { onConflict: "collection_id,broker_id", ignoreDuplicates: true }) : { error: null };
  if (deliveryError) throw new Error(deliveryError.message);
  const delivery = await sendPendingDeliveries({ db, collection, clientName: client.name, publicSlug: settings.public_slug });
  const status = delivery.failed ? "partial" : "sent";
  const reason = delivery.failed
    ? `Coleta criada; ${delivery.sent} e-mail(s) enviado(s) e ${delivery.failed} pendente(s).`
    : emailRecipients.length
      ? `Coleta criada automaticamente e enviada para ${delivery.sent} corretor(es) à fila do provedor.`
      : "Coleta criada automaticamente. Nenhum corretor com e-mail: compartilhe o link fixo.";
  await recordStatus(db, settings.id, status, reason, true);
  return { clientId: settings.client_id, status, reason, collectionId: collection.id };

  async function defer(reason: string): Promise<AutomationResult> {
    await recordStatus(db, settings.id, "deferred", reason);
    return { clientId: settings.client_id, status: "deferred", reason };
  }
}

export async function runCommercialCollectionAutomation(db: SupabaseClient, today = format(new Date(), "yyyy-MM-dd")) {
  const { data: rows, error } = await db.from("commercial_intelligence_settings").select("*").eq("is_active", true).eq("automation_enabled", true);
  if (error) throw new Error(error.message);
  const results: AutomationResult[] = [];
  for (const settings of (rows ?? []) as AutomationSettings[]) {
    const { data: check, error: checkError } = await db.from("commercial_automation_checks").insert({
      user_id: settings.user_id,
      settings_id: settings.id,
      client_id: settings.client_id,
      check_date: today,
      status: "running",
    }).select("id").single();
    if (checkError?.code === "23505") continue;
    if (checkError || !check) {
      results.push({ clientId: settings.client_id, status: "error", reason: checkError?.message ?? "Não foi possível iniciar a verificação" });
      continue;
    }
    try {
      const result = await processClient(db, settings, today);
      await db.from("commercial_automation_checks").update({ status: "completed", result }).eq("id", check.id);
      results.push(result);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Falha desconhecida";
      await recordStatus(db, settings.id, "error", reason);
      const result = { clientId: settings.client_id, status: "error" as const, reason };
      await db.from("commercial_automation_checks").update({ status: "error", result }).eq("id", check.id);
      results.push(result);
    }
  }
  await refreshClientsMetrics(db, today);
  return { processed: results.length, results };
}

/** O link calcula as campanhas na hora: as métricas de todos os clientes precisam estar em dia, com ou sem automação. */
async function refreshClientsMetrics(db: SupabaseClient, today: string) {
  const window = commercialAutomationWindow(today);
  const { data } = await db.from("commercial_intelligence_settings").select("user_id,client_id,meta_account_ids").eq("is_active", true);
  for (const settings of data ?? []) {
    const failed = await syncCommercialAccounts(db, { userId: settings.user_id, accountIds: settings.meta_account_ids ?? [], since: window.start, until: window.end, maxAgeHours: 12 }).catch(() => 1);
    if (failed) console.warn(`[commercial-collections] ${failed} conta(s) sem atualizar no cliente ${settings.client_id}`);
  }
}
