import type { SupabaseClient } from "@supabase/supabase-js";
import { commercialCadenceDays, commercialLinkWindow } from "@/lib/clientes/commercial-automation";
import { loadLeadDevelopments, resolveCommercialTemplate, syncCommercialAccounts } from "@/lib/clientes/commercial-live-campaigns";
import type { CommercialDevelopment, CommercialFrequency } from "@/types/commercial-intelligence";

const COLLECTION_FIELDS = "id,user_id,client_id,name,slug,period_start,period_end,status,developments,meta_snapshot,agency_clients(name)";
const SYNC_WAIT_MS = 12_000;

type Settings = {
  user_id: string; client_id: string; frequency: CommercialFrequency; automation_enabled: boolean;
  meta_account_ids: string[] | null; parser_pattern: string; parser_group: number;
};

function signature(developments: CommercialDevelopment[]) {
  return developments.map((item) => `${item.name}:${[...item.campaignIds].sort().join(",")}`).sort().join("|");
}

/** Com a automação ligada, dá dois dias para ela criar a coleta da rodada antes de o link criar a dele. */
export function commercialCollectionExpired(periodEnd: string, today: string, frequency: CommercialFrequency, automationEnabled: boolean) {
  const days = Math.round((Date.parse(today) - Date.parse(periodEnd)) / 86_400_000);
  return days >= commercialCadenceDays(frequency) + (automationEnabled ? 2 : 0);
}

/** Campanhas atuais, mais as que já têm resposta nesta coleta (o histórico não some). */
export function mergeCollectionDevelopments(live: CommercialDevelopment[], saved: CommercialDevelopment[], answered: Set<string>) {
  const liveNames = new Set(live.map((item) => item.name));
  return [...live, ...saved.filter((item) => !liveNames.has(item.name) && answered.has(item.name))];
}

/**
 * Coleta que o link abre, com as campanhas dos últimos 7 dias calculadas na hora.
 * Coleta vencida é trocada por uma nova; coleta em curso tem a lista atualizada.
 */
export async function resolveCurrentCommercialCollection(db: SupabaseClient, clientId: string) {
  const readPublished = async () => {
    const { data, error } = await db.from("commercial_collections").select(COLLECTION_FIELDS).eq("client_id", clientId).eq("status", "published")
      .order("period_end", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  };
  const [collection, { data: settingsRow, error: settingsError }] = await Promise.all([
    readPublished(),
    db.from("commercial_intelligence_settings").select("user_id,client_id,frequency,automation_enabled,meta_account_ids,parser_pattern,parser_group").eq("client_id", clientId).eq("is_active", true).maybeSingle(),
  ]);
  if (settingsError) throw new Error(settingsError.message);
  if (!collection || !settingsRow) return null;
  const settings = settingsRow as Settings;
  const accountIds = settings.meta_account_ids ?? [];
  const window = commercialLinkWindow();

  // Rede de segurança para quando a sincronização diária não rodou.
  await Promise.race([
    syncCommercialAccounts(db, { userId: settings.user_id, accountIds, since: window.start, until: window.end, maxAgeHours: 26 }).catch(() => 0),
    new Promise((resolve) => setTimeout(resolve, SYNC_WAIT_MS)),
  ]);

  const { developments: live } = await loadLeadDevelopments(db, { accountIds, since: window.start, until: window.end, parserPattern: settings.parser_pattern, parserGroup: settings.parser_group });
  if (!live.length) return { collection, developments: live, accountIds };

  if (commercialCollectionExpired(collection.period_end, window.end, settings.frequency, settings.automation_enabled)) {
    const [template, { data: brokers }] = await Promise.all([
      resolveCommercialTemplate(db, settings.user_id),
      db.from("commercial_brokers").select("id,meta_account_ids").eq("client_id", clientId).eq("is_active", true),
    ]);
    const key = `link:${clientId}:${window.end}`;
    const { data: created, error } = await db.from("commercial_collections").insert({
      user_id: settings.user_id, client_id: clientId, template_id: template.id,
      name: `${template.name} · ${window.end.split("-").reverse().join("/")}`,
      slug: `analise-${window.end.replaceAll("-", "")}-${crypto.randomUUID().slice(0, 8)}`,
      period_start: window.start, period_end: window.end, status: "published", automation_key: key, developments: live,
      meta_snapshot: {
        accounts: accountIds, questions: template.questions, logic_rules: template.logicRules, generated_at: new Date().toISOString(),
        link_refresh: true, broker_ids: (brokers ?? []).map((broker) => broker.id),
        broker_account_ids: Object.fromEntries((brokers ?? []).map((broker) => [broker.id, brokerCommercialAccounts(broker.meta_account_ids, accountIds)])),
      },
    }).select("id").single();
    // 23505: outra pessoa abriu o link no mesmo instante e já criou.
    if (error && error.code !== "23505") throw new Error(error.message);
    if (created) await db.from("commercial_collections").update({ status: "closed" }).eq("client_id", clientId).eq("status", "published").neq("id", created.id);
    const current = await readPublished();
    return current ? { collection: current, developments: live, accountIds } : null;
  }

  const saved = collection.developments as CommercialDevelopment[];
  if (signature(saved) !== signature(live)) {
    const [responses, skips] = await Promise.all([
      db.from("commercial_responses").select("development_name").eq("collection_id", collection.id),
      db.from("commercial_collection_skips").select("development_name").eq("collection_id", collection.id),
    ]);
    if (responses.error || skips.error) throw new Error((responses.error ?? skips.error)!.message);
    const answered = new Set([...(responses.data ?? []), ...(skips.data ?? [])].map((row) => row.development_name as string));
    const merged = mergeCollectionDevelopments(live, saved, answered);
    if (signature(merged) !== signature(saved)) {
      const { error } = await db.from("commercial_collections").update({ developments: merged }).eq("id", collection.id);
      if (error) throw new Error(error.message);
    }
  }
  return { collection, developments: live, accountIds };
}

/** Contas do corretor que ainda valem para o cliente; sem nenhuma, ele responde por todas. */
export function brokerCommercialAccounts(brokerAccountIds: string[] | null | undefined, clientAccountIds: string[]) {
  const valid = (brokerAccountIds ?? []).filter((id) => clientAccountIds.includes(id));
  return valid.length ? valid : clientAccountIds;
}
