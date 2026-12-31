import type { SupabaseClient } from "@supabase/supabase-js";
import { dispatchPushToUser } from "@/lib/notifications/push-dispatcher";
import { COLUNAS_DE_AVISO, recebeAviso, type PreferenciaDeAviso } from "@/lib/notifications/categorias";
import type { PortalAccountBalance } from "@/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

export function isAccountBalanceMigrationMissing(error: { code?: string } | null) {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

export const PORTAL_LOW_BALANCE_THRESHOLD_BRL = 200;
/** Variação mínima de saldo (R$) para considerar que a conta gastou ou recebeu recarga. */
export const PORTAL_BALANCE_CHANGE_TOLERANCE = 0.5;

interface BalanceAlertState {
  ad_account_id: string;
  is_below_threshold: boolean;
  alert_sequence: number;
  last_alerted_at: string | null;
  last_balance: number | string | null;
}

interface RecipientProfile {
  id: string;
  owner_id: string;
  auth_user_id: string;
}

export function isBalanceAlertEligible(balance: PortalAccountBalance) {
  return balance.account_status === 1
    && balance.currency === "BRL"
    && balance.is_prepay
    && Number.isFinite(balance.balance_net);
}

/**
 * Aviso de saldo baixo, uma vez por "período de saldo baixo":
 * - só avisa se a conta está GASTANDO (o saldo caiu desde a última consulta) — conta parada não avisa;
 * - depois de avisar, fica em silêncio enquanto o saldo continuar baixo (sem lembrete diário);
 * - uma recarga (saldo subiu) rearma o aviso.
 * `alerted` é o que fica gravado em is_below_threshold: "já avisei neste período".
 */
export function decideLowBalanceAlert(
  balance: PortalAccountBalance,
  previous: { alerted: boolean; lastBalance: number | null } | null,
  threshold = PORTAL_LOW_BALANCE_THRESHOLD_BRL,
): { alert: boolean; alerted: boolean } {
  if (!isBalanceAlertEligible(balance)) return { alert: false, alerted: previous?.alerted ?? false };
  const current = balance.balance_net;
  if (current >= threshold) return { alert: false, alerted: false };
  const last = previous?.lastBalance;
  const known = last != null && Number.isFinite(last);
  const recharged = known && current > last + PORTAL_BALANCE_CHANGE_TOLERANCE;
  const spending = known && current < last - PORTAL_BALANCE_CHANGE_TOLERANCE;
  const alreadyAlerted = Boolean(previous?.alerted) && !recharged;
  if (alreadyAlerted) return { alert: false, alerted: true };
  if (spending) return { alert: true, alerted: true };
  return { alert: false, alerted: false };
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

async function persistNotification(
  db: Db,
  recipient: RecipientProfile,
  eventId: string,
  title: string,
  body: string,
): Promise<void> {
  const actionUrl = "/portais";
  const { data: inserted, error: insertError } = await db
    .from("workflow_notifications")
    .insert({
      user_id: recipient.owner_id,
      recipient_user_id: recipient.id,
      title,
      body,
      source: "portal_balance",
      action_url: actionUrl,
      event_id: eventId,
    })
    .select("id")
    .single();

  // Outra consulta simultânea pode ter criado o mesmo alerta. Nesse caso o
  // índice event_id+recipient garante a deduplicação e não reenviamos o push.
  if (insertError?.code === "23505") return;
  if (insertError || !inserted?.id) {
    throw new Error(`Erro ao criar alerta de saldo: ${insertError?.message ?? "registro ausente"}`);
  }

  let push;
  try {
    push = await dispatchPushToUser(db, recipient.auth_user_id, title, body, {
      tag: eventId,
      url: actionUrl,
      categoria: "trafego_saldo",
    });
  } catch (error) {
    await db.from("workflow_notifications").update({
      push_status: "failed",
      push_error: error instanceof Error ? error.message.slice(0, 1000) : "Erro desconhecido",
      push_attempted_at: new Date().toISOString(),
    }).eq("id", inserted.id);
    return;
  }

  const pushStatus = push.skippedReason === "no_subscriptions"
    ? "no_subscription"
    : push.skippedReason === "vapid_not_configured"
      ? "not_configured"
      : push.failed === 0
        ? "accepted"
        : push.accepted > 0 ? "partial" : "failed";

  await db.from("workflow_notifications").update({
    push_status: pushStatus,
    push_subscriptions: push.subscriptions,
    push_accepted: push.accepted,
    push_failed: push.failed,
    push_removed: push.removed,
    push_error: push.skippedReason ?? null,
    push_attempted_at: new Date().toISOString(),
  }).eq("id", inserted.id);
}

export async function processPortalBalanceAlerts(
  db: Db,
  input: {
    portalId?: string;
    portalName?: string;
    ownerUserId: string;
    balances: PortalAccountBalance[];
    threshold?: number;
  },
): Promise<{ alertsCreated: number }> {
  const threshold = input.threshold ?? PORTAL_LOW_BALANCE_THRESHOLD_BRL;
  const eligibleBalances = input.balances.filter(balance =>
    isBalanceAlertEligible(balance),
  );
  if (eligibleBalances.length === 0) return { alertsCreated: 0 };

  const accountIds = eligibleBalances.map(balance => balance.account_id);
  let stateTable = "account_balance_alert_states";
  let scopeColumn = "owner_user_id";
  let scopeId = input.ownerUserId;
  const readStates = () => db.from(stateTable)
    .select("ad_account_id, is_below_threshold, alert_sequence, last_alerted_at, last_balance")
    .eq(scopeColumn, scopeId).in("ad_account_id", accountIds);
  let stateResult = await readStates();
  if (isAccountBalanceMigrationMissing(stateResult.error) && input.portalId) {
    stateTable = "portal_balance_alert_states";
    scopeColumn = "portal_id";
    scopeId = input.portalId;
    stateResult = await readStates();
  }
  const { data: stateRows, error: stateError } = stateResult;
  if (stateError) throw new Error(`Erro ao consultar estado do saldo: ${stateError.message}`);

  const stateByAccount = new Map(
    ((stateRows ?? []) as BalanceAlertState[]).map(state => [state.ad_account_id, state]),
  );
  const transitions = eligibleBalances.map(balance => {
    const previous = stateByAccount.get(balance.account_id);
    const lastBalance = previous?.last_balance == null ? null : Number(previous.last_balance);
    const decision = decideLowBalanceAlert(
      balance,
      previous ? { alerted: previous.is_below_threshold, lastBalance } : null,
      threshold,
    );
    return { balance, previous, lastBalance, shouldAlert: decision.alert, alerted: decision.alerted };
  });
  const dueAlerts = transitions.filter(item => item.shouldAlert);

  let recipients: RecipientProfile[] = [];
  if (dueAlerts.length > 0) {
    const { data, error } = await db
      .from("user_profiles")
      .select(`id, owner_id, auth_user_id, ${COLUNAS_DE_AVISO}`)
      .eq("owner_id", input.ownerUserId)
      .eq("is_active", true)
      .in("role", ["admin", "trafego"])
      .not("auth_user_id", "is", null);
    if (error) throw new Error(`Erro ao consultar destinatários do alerta: ${error.message}`);
    recipients = ((data ?? []) as unknown as (RecipientProfile & PreferenciaDeAviso)[]).filter((perfil) => recebeAviso(perfil, "trafego_saldo"));
  }

  let alertsCreated = 0;
  for (const item of transitions) {
    // Sem destinatário ativo, não armamos o estado como já alertado: uma
    // próxima consulta poderá entregar o aviso depois que o acesso for criado.
    if (item.shouldAlert && recipients.length === 0) continue;

    const nextSequence = item.shouldAlert
      ? (item.previous?.alert_sequence ?? 0) + 1
      : item.previous?.alert_sequence ?? 0;

    if (item.shouldAlert && recipients.length > 0) {
      const eventId = `${scopeColumn === "portal_id" ? "portal-balance-low" : "account-balance-low"}:${scopeId}:${item.balance.account_id}:${nextSequence}`;
      const title = `Saldo de mídia abaixo de ${formatBRL(threshold)}`;
      const location = input.portalName ? `, no portal ${input.portalName},` : "";
      const body = `${item.balance.account_name}${location} está com ${formatBRL(item.balance.balance_net)} disponíveis. Faça uma recarga para evitar a interrupção dos anúncios.`;

      await Promise.all(recipients.map(recipient =>
        persistNotification(db, recipient, eventId, title, body),
      ));
      alertsCreated++;
    }

    const stateUpdate = {
      [scopeColumn]: scopeId,
      ad_account_id: item.balance.account_id,
      // Variações pequenas não sobrescrevem a referência: o gasto lento vai se somando até ser notado.
      last_balance: item.lastBalance != null && Math.abs(item.balance.balance_net - item.lastBalance) <= PORTAL_BALANCE_CHANGE_TOLERANCE
        ? item.lastBalance
        : item.balance.balance_net,
      is_below_threshold: item.alerted,
      alert_sequence: nextSequence,
      ...(item.shouldAlert ? { last_alerted_at: new Date().toISOString() } : {}),
      updated_at: new Date().toISOString(),
    };
    const { error: upsertError } = await db.from(stateTable).upsert(
      stateUpdate,
      { onConflict: `${scopeColumn},ad_account_id` },
    );
    if (upsertError) throw new Error(`Erro ao atualizar estado do saldo: ${upsertError.message}`);
  }

  return { alertsCreated };
}
