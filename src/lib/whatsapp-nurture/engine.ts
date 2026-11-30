import type { SupabaseClient } from "@supabase/supabase-js";
import { crmNotificationUrl } from "@/lib/crm/notification-url";
import { persistOperationalAlert } from "@/lib/notifications/operational-alert";
import { AstraCallsClient, AstraCallsError, astraCallsConfig } from "./astracalls";
import {
  LAST_STEP, MAX_ATTEMPTS, NURTURE_PAGES, backlogGapMs, documentCaption, experienceQuestion, firstName,
  followUpMessage, isBusinessTime, nextBusinessTime, nextStepAt, normalizeBrazilPhone, normalizePerfil,
  parseInboundMessage, phoneMatchKey, retryDelayMs, startOfLocalDay, type SequenceOrigin,
} from "./rules";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

const TABLE = "whatsapp_lead_sequences";

export interface SequenceRow {
  id: string;
  user_id: string;
  sequence_key: string;
  origin: SequenceOrigin;
  lead_id: string | null;
  name: string | null;
  phone: string;
  jid: string | null;
  lid: string | null;
  status: string;
  step: number;
  attempts: number;
  started_at: string | null;
}

export function nurtureEnabled() {
  return process.env.WHATSAPP_NURTURE_ENABLED === "true";
}

/** Limite diário de leads antigos iniciados (padrão 25). */
function backlogDailyLimit() {
  const value = Number(process.env.WHATSAPP_BACKLOG_DAILY_LIMIT ?? 25);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : 25;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Coloca um lead novo do site na fila. Nunca lança erro: o cadastro do lead não pode falhar por isso. */
export async function enqueueSiteLeadNurture(db: Db, input: {
  siteKey: string; userId: string; crmLeadId: string | null; siteLeadId: string | null; name: string; phone: string;
}) {
  try {
    const page = NURTURE_PAGES[input.siteKey];
    if (!page || !nurtureEnabled()) return { queued: false, reason: !page ? "page_not_enabled" : "disabled" };
    const phone = normalizeBrazilPhone(input.phone);
    const matchKey = phoneMatchKey(phone);
    if (!phone || !matchKey) return { queued: false, reason: "invalid_phone" };
    const now = new Date().toISOString();
    const { error } = await db.from(TABLE).upsert({
      user_id: input.userId,
      sequence_key: page.sequenceKey,
      origin: "novo",
      lead_id: input.crmLeadId,
      site_lead_id: input.siteLeadId,
      name: input.name.trim().slice(0, 160),
      phone,
      match_key: matchKey,
      status: "active",
      step: 0,
      next_run_at: now,
      started_at: now,
    }, { onConflict: "user_id,sequence_key,match_key", ignoreDuplicates: true });
    if (error) return { queued: false, reason: error.message };
    return { queued: true };
  } catch (error) {
    return { queued: false, reason: error instanceof Error ? error.message : "erro" };
  }
}

export interface NurtureRunResult {
  enabled: boolean;
  released: number;
  processed: number;
  sent: number;
  failed: number;
  invalid: number;
  postponed: number;
  /** Sequências que tinham falhado só por o número estar desconectado e voltaram para a fila. */
  recovered?: number;
  /** true quando o AstraCalls respondeu que a sessão está desconectada: a rodada para sem gastar tentativas. */
  sessionDown?: boolean;
  webhook?: string;
}

let webhookEnsured = false;
let lastCleanup = 0;

async function ensureWebhook(client: AstraCallsClient): Promise<string> {
  if (webhookEnsured) return "ok";
  const secret = process.env.ASTRACALLS_WEBHOOK_SECRET;
  const base = (process.env.ASTRACALLS_WEBHOOK_BASE_URL || "https://dash.genesycompany.com").replace(/\/+$/, "");
  if (!secret) return "sem ASTRACALLS_WEBHOOK_SECRET";
  const url = `${base}/api/whatsapp/astracalls/webhook`;
  const hooks = await client.listWebhooks();
  if (!hooks.some(hook => hook.url === url)) {
    await client.addWebhook({ name: "genesy-dashboard", url, secret, events: ["message"] });
  }
  webhookEnsured = true;
  return "ok";
}

/** Libera no máximo um lead antigo por rodada, respeitando horário, limite diário e intervalo. */
async function releaseBacklog(db: Db, now: Date, restricted: () => Promise<boolean>): Promise<number> {
  if (!isBusinessTime(now)) return 0;
  const limit = backlogDailyLimit();
  if (limit === 0) return 0;

  const { count } = await db.from(TABLE).select("id", { count: "exact", head: true })
    .eq("origin", "antigo").gte("started_at", startOfLocalDay(now).toISOString());
  if ((count ?? 0) >= limit) return 0;

  const { data: queued } = await db.from(TABLE).select("id").eq("status", "queued")
    .order("created_at").limit(1).maybeSingle();
  if (!queued) return 0;

  const { data: last } = await db.from(TABLE).select("started_at").eq("origin", "antigo")
    .not("started_at", "is", null).order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (last?.started_at && now.getTime() - new Date(last.started_at).getTime() < backlogGapMs(queued.id)) return 0;

  if (await restricted()) return 0;

  const { data: released } = await db.from(TABLE)
    .update({ status: "active", next_run_at: now.toISOString(), started_at: now.toISOString(), updated_at: now.toISOString() })
    .eq("id", queued.id).eq("status", "queued").select("id").maybeSingle();
  return released ? 1 : 0;
}

async function stepContent(db: Db, row: SequenceRow, step: number) {
  const name = firstName(row.name);
  if (step === 0) {
    const page = Object.values(NURTURE_PAGES).find(item => item.sequenceKey === row.sequence_key);
    if (!page) throw new Error(`Sequência desconhecida: ${row.sequence_key}`);
    return { kind: "document" as const, text: documentCaption(row.origin, name), page };
  }
  if (step === 1) {
    let perfil = null;
    if (row.lead_id) {
      const { data } = await db.from("leads").select("perfil").eq("id", row.lead_id).maybeSingle();
      perfil = normalizePerfil(data?.perfil);
    }
    return { kind: "text" as const, text: experienceQuestion(perfil, name) };
  }
  return { kind: "text" as const, text: followUpMessage(name) };
}

async function processSequence(db: Db, client: AstraCallsClient, row: SequenceRow, now: Date, restricted: () => Promise<boolean>, typingPause = true) {
  const release = (patch: Record<string, unknown>) =>
    db.from(TABLE).update({ ...patch, processing_until: null, updated_at: new Date().toISOString() }).eq("id", row.id);

  // Follow-up e leads antigos só entre 9h e 19h (todos os dias).
  if ((row.step >= 2 || row.origin === "antigo") && !isBusinessTime(now)) {
    await release({ next_run_at: nextBusinessTime(now).toISOString() });
    return "postponed" as const;
  }
  if (row.origin === "antigo" && row.step === 0 && await restricted()) {
    await release({ next_run_at: new Date(now.getTime() + 30 * 60_000).toISOString(), last_error: "Número com restrição temporária do WhatsApp" });
    return "postponed" as const;
  }

  let to = row.jid;
  if (!to) {
    const contact = await client.checkContact(row.phone);
    if (!contact.exists || !contact.jid) {
      await release({ status: "invalid", next_run_at: null, last_error: "Número não está no WhatsApp" });
      return "invalid" as const;
    }
    to = contact.jid;
    await db.from(TABLE).update({ jid: contact.jid, lid: contact.lid }).eq("id", row.id);
  }

  const step = row.step;
  const content = await stepContent(db, row, step);

  // Id idempotente gravado antes do envio: uma nova tentativa usa o mesmo id e não duplica no WhatsApp.
  const { data: existing } = await db.from("whatsapp_lead_messages").select("id,message_id,status")
    .eq("sequence_id", row.id).eq("step", step).maybeSingle();
  let messageId = existing?.message_id as string | undefined;
  if (existing?.status !== "sent") {
    if (!messageId) {
      messageId = await client.newMessageId();
      const { error } = await db.from("whatsapp_lead_messages")
        .insert({ sequence_id: row.id, step, message_id: messageId, content: content.text });
      if (error) throw new Error(error.message);
    }
    await client.typing(to).catch(() => undefined);
    if (typingPause) await sleep(content.kind === "document" ? 2_500 : 3_500);
    const sent = content.kind === "document"
      ? await client.sendDocument(to, { url: content.page.documentUrl, filename: content.page.filename, caption: content.text }, messageId)
      : await client.sendText(to, content.text, messageId);
    await db.from("whatsapp_lead_messages").update({ status: "sent", wa_message_id: sent.id, error: null, sent_at: new Date().toISOString() })
      .eq("sequence_id", row.id).eq("step", step);
  }

  const sentAt = new Date();
  const next = step >= LAST_STEP ? null : nextStepAt(step, sentAt);
  await release({
    step: step + 1,
    attempts: 0,
    last_error: null,
    status: next ? "active" : "completed",
    next_run_at: next ? next.toISOString() : null,
  });
  return "sent" as const;
}

/**
 * Reserva a sequência para este worker (trava de 3 min). Duas consultas simples em vez de um
 * filtro "or" com data: o PostgREST não aceita o horário ISO sem aspas dentro do or(),
 * e a reserva falhava sem erro.
 */
async function claimSequence(db: Db, id: string) {
  const lockUntil = new Date(Date.now() + 3 * 60_000).toISOString();
  const free = await db.from(TABLE).update({ processing_until: lockUntil })
    .eq("id", id).eq("status", "active").is("processing_until", null)
    .select("id").maybeSingle();
  if (free.error) throw new Error(free.error.message);
  if (free.data) return true;
  const stale = await db.from(TABLE).update({ processing_until: lockUntil })
    .eq("id", id).eq("status", "active").lt("processing_until", new Date().toISOString())
    .select("id").maybeSingle();
  if (stale.error) throw new Error(stale.error.message);
  return Boolean(stale.data);
}

/** Quantos leads recebem mensagem por rodada (1 rodada por minuto). Padrão 1. */
function maxSendsPerTick() {
  const value = Number(process.env.WHATSAPP_MAX_PER_MINUTE ?? 1);
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}

/** Erro de sessão do AstraCalls (número desconectado/não pareado): não é culpa do lead. */
export function isSessionDownError(error: unknown) {
  if (!(error instanceof AstraCallsError)) return false;
  return error.status === 503 || /not paired|not connected|disconnected|não pareado|desconectad/i.test(error.message);
}

const SESSION_DOWN_PREFIX = "AstraCalls 503";

/**
 * Sequências marcadas como "failed" porque o número caiu (erro 503 / não pareado) voltam para a fila,
 * no passo em que pararam. Se o número ainda estiver fora, a primeira tentativa da rodada detecta e
 * adia todo mundo sem gastar tentativas.
 */
async function recoverSessionFailures(db: Db, now: Date) {
  const { data } = await db.from(TABLE)
    .update({ status: "active", attempts: 0, last_error: null, next_run_at: now.toISOString(), processing_until: null, updated_at: now.toISOString() })
    .eq("status", "failed").like("last_error", `${SESSION_DOWN_PREFIX}%`)
    .select("id");
  return data?.length ?? 0;
}

async function alertSessionDown(db: Db, userId: string, now: Date) {
  const day = startOfLocalDay(now).toISOString().slice(0, 10);
  await persistOperationalAlert(db, {
    ownerUserId: userId,
    roles: ["admin"],
    eventId: `whatsapp-session-down:${day}`,
    source: "whatsapp_nurture",
    title: "WhatsApp desconectado no AstraCalls",
    body: "As mensagens do Guia do Impulsionar estão paradas até o número ser reconectado (Reativar + QR no AstraCalls).",
    actionUrl: "/crm",
  }).catch(() => undefined);
}

export async function runWhatsappNurture(db: Db, options: { now?: Date; limit?: number; maxSends?: number; client?: AstraCallsClient; typingPause?: boolean } = {}): Promise<NurtureRunResult> {
  const now = options.now ?? new Date();
  const result: NurtureRunResult = { enabled: nurtureEnabled(), released: 0, processed: 0, sent: 0, failed: 0, invalid: 0, postponed: 0 };
  if (!result.enabled) return result;
  const config = astraCallsConfig();
  if (!config && !options.client) return { ...result, webhook: "AstraCalls não configurado" };
  const client = options.client ?? new AstraCallsClient(config!);

  result.webhook = await ensureWebhook(client).catch(error => `erro: ${error instanceof Error ? error.message : error}`);

  let restriction: boolean | null = null;
  const restricted = async () => {
    if (restriction === null) restriction = await client.restriction().then(r => r.active).catch(() => false);
    return restriction;
  };

  result.released = await releaseBacklog(db, now, restricted);

  result.recovered = await recoverSessionFailures(db, now);

  // Prioridade: PDF de quem acabou de chegar (passo 0), depois a pergunta (1), por último o acompanhamento (2).
  const { data: due, error } = await db.from(TABLE)
    .select("id,user_id,sequence_key,origin,lead_id,name,phone,jid,lid,status,step,attempts,started_at")
    .eq("status", "active").lte("next_run_at", now.toISOString())
    .order("step").order("next_run_at").limit(options.limit ?? 20);
  if (error) throw new Error(error.message);

  const maxSends = options.maxSends ?? maxSendsPerTick();
  let sends = 0;
  for (const row of (due ?? []) as SequenceRow[]) {
    if (sends >= maxSends) break;
    if (!(await claimSequence(db, row.id))) continue;
    result.processed += 1;
    try {
      const outcome = await processSequence(db, client, row, now, restricted, options.typingPause !== false);
      result[outcome] += 1;
      if (outcome !== "postponed") sends += 1;
    } catch (failure) {
      const message = failure instanceof AstraCallsError ? `AstraCalls ${failure.status}: ${failure.message}` : failure instanceof Error ? failure.message : "Falha no envio";
      if (isSessionDownError(failure)) {
        // Número fora do ar: adia sem contar tentativa e encerra a rodada.
        await db.from(TABLE).update({
          last_error: message.slice(0, 500),
          next_run_at: new Date(Date.now() + 5 * 60_000).toISOString(),
          processing_until: null,
          updated_at: new Date().toISOString(),
        }).eq("id", row.id);
        result.sessionDown = true;
        result.postponed += 1;
        await alertSessionDown(db, row.user_id, now);
        break;
      }
      const attempts = (Number(row.attempts) || 0) + 1;
      await db.from("whatsapp_lead_messages").update({ error: message.slice(0, 500) }).eq("sequence_id", row.id).eq("step", row.step);
      await db.from(TABLE).update({
        attempts,
        last_error: message.slice(0, 500),
        status: attempts >= MAX_ATTEMPTS ? "failed" : "active",
        next_run_at: attempts >= MAX_ATTEMPTS ? null : new Date(Date.now() + retryDelayMs(attempts)).toISOString(),
        processing_until: null,
        updated_at: new Date().toISOString(),
      }).eq("id", row.id);
      result.failed += 1;
      sends += 1;
    }
  }

  if (Date.now() - lastCleanup > 60 * 60_000) {
    lastCleanup = Date.now();
    await db.from("whatsapp_webhook_events").delete().lt("received_at", new Date(Date.now() - 14 * 86_400_000).toISOString());
  }
  return result;
}

/** Trata um evento do webhook do AstraCalls: resposta do lead encerra a sequência e avisa o dono. */
export async function handleAstraCallsWebhook(db: Db, payload: unknown) {
  const event = (payload as { event?: string } | null)?.event ?? null;
  const inbound = parseInboundMessage(payload);
  // Só guarda o evento cru quando é de um lead da sequência ou quando o formato não foi entendido
  // (diagnóstico); conversas de outras pessoas com o número não ficam gravadas.
  const store = (sequenceId: string | null) =>
    db.from("whatsapp_webhook_events").insert({ event, payload, matched_sequence_id: sequenceId });
  if (event === "message" && (!inbound || (!inbound.fromMe && !inbound.isGroup && !inbound.senders.length))) {
    await store(null);
    return { matched: 0 };
  }
  if (!inbound || inbound.fromMe || inbound.isGroup) return { matched: 0 };

  const jids = inbound.senders.filter(jid => jid.endsWith("@s.whatsapp.net"));
  const lids = inbound.senders.filter(jid => jid.endsWith("@lid"));
  const keys = Array.from(new Set(jids.map(phoneMatchKey).filter(Boolean) as string[]));
  const columns = "id,user_id,lead_id,name,status,replied_at";
  const queries = [
    jids.length ? db.from(TABLE).select(columns).in("jid", jids) : null,
    lids.length ? db.from(TABLE).select(columns).in("lid", lids) : null,
    keys.length ? db.from(TABLE).select(columns).in("match_key", keys) : null,
  ].filter(Boolean);
  const rows = new Map<string, { id: string; user_id: string; lead_id: string | null; name: string | null; status: string; replied_at: string | null }>();
  for (const query of queries) {
    const { data } = await query!;
    for (const row of data ?? []) rows.set(row.id, row);
  }

  let matched = 0;
  for (const row of Array.from(rows.values())) {
    if (row.replied_at || !["queued", "active", "completed"].includes(row.status)) continue;
    const now = new Date().toISOString();
    const { data: updated } = await db.from(TABLE).update({
      status: row.status === "completed" ? "completed" : "replied",
      replied_at: now,
      last_reply: inbound.text.slice(0, 1000) || null,
      next_run_at: null,
      processing_until: null,
      updated_at: now,
    }).eq("id", row.id).is("replied_at", null).select("id").maybeSingle();
    if (!updated) continue;
    matched += 1;
    await store(row.id);

    let pipelineId: string | null = null;
    if (row.lead_id) {
      const { data: lead } = await db.from("leads").select("pipeline_id").eq("id", row.lead_id).maybeSingle();
      pipelineId = lead?.pipeline_id ?? null;
    }
    const name = firstName(row.name) || "Lead do site";
    await persistOperationalAlert(db, {
      ownerUserId: row.user_id,
      roles: ["admin"],
      eventId: `whatsapp-reply:${row.id}`,
      source: "whatsapp_nurture",
      title: `${name} respondeu no WhatsApp`,
      body: inbound.text ? inbound.text.slice(0, 140) : "Respondeu a mensagem do Guia do Impulsionar.",
      actionUrl: crmNotificationUrl(pipelineId, row.lead_id),
    }).catch(() => undefined);
  }
  return { matched };
}
