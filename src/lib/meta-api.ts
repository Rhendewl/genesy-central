import { classifyMessaging, type MessagingResults } from "./messaging-results";
// ─────────────────────────────────────────────────────────────────────────────
// Meta Graph API v21.0 client
// All functions run server-side only (API routes / server components).
// ─────────────────────────────────────────────────────────────────────────────

const GRAPH = "https://graph.facebook.com/v21.0";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface MetaAdAccount {
  id: string;          // "act_123456789"
  name: string;
  account_status: number; // 1 = active, 2 = disabled, 3 = unsettled
}

export interface MetaCampaign {
  id: string;
  name: string;
  status: "ACTIVE" | "PAUSED" | "DELETED" | "ARCHIVED";
  objective: string;
  created_time: string;
  daily_budget?: string;   // cents as string
  lifetime_budget?: string;
}

export interface MetaInsightAction {
  action_type: string;
  value: string;
}

export interface MetaInsightRow {
  campaign_id: string;
  campaign_name: string;
  date_start: string;
  date_stop: string;
  spend: string;
  impressions: string;
  reach: string;
  // Total clicks (all types: link, reactions, shares, comments, etc.)
  clicks: string;
  // Link clicks only — matches "Cliques no Link" in Meta Ads Manager
  inline_link_clicks?: string;
  cpm: string;
  cpc: string;
  // All-click CTR (clicks / impressions * 100)
  ctr: string;
  // Unique CTR — matches "CTR Único" in Meta Ads Manager (unique link clicks / reach * 100)
  unique_ctr?: string;
  frequency: string;
  actions?: MetaInsightAction[];
  cost_per_action_type?: MetaInsightAction[];
  // Primary optimization result (Meta's "Resultados" column)
  results?: MetaInsightAction[];
  cost_per_result?: MetaInsightAction[];
}

// ── Core fetcher ──────────────────────────────────────────────────────────────

async function metaGet<T>(path: string, token: string): Promise<T> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`${GRAPH}${path}${sep}access_token=${token}`, {
    next: { revalidate: 0 },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(body?.error?.message ?? `Meta API ${res.status}`);
  }
  return res.json() as Promise<T>;
}

/** Erro da Meta com o código dela, para a tela explicar o que houve. */
export class MetaApiError extends Error {
  constructor(message: string, public code: number | null) {
    super(message);
    this.name = "MetaApiError";
  }
}

export interface MetaObjectState {
  id: string;
  name?: string;
  status?: string;
  effective_status?: string;
  daily_budget?: string;
  lifetime_budget?: string;
}

/** Situação atual de uma campanha, conjunto ou anúncio na Meta. */
export async function getMetaObjectState(externalId: string, token: string, comOrcamento: boolean): Promise<MetaObjectState> {
  const campos = ["id", "name", "status", "effective_status", ...(comOrcamento ? ["daily_budget", "lifetime_budget"] : [])].join(",");
  const res = await fetch(`${GRAPH}/${encodeURIComponent(externalId)}?fields=${campos}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(20000) });
  const body = (await res.json().catch(() => ({}))) as MetaObjectState & { error?: { message?: string; code?: number } };
  if (!res.ok || body.error) throw new MetaApiError(body.error?.message ?? `Meta API ${res.status}`, body.error?.code ?? null);
  return body;
}

/** Altera campos de uma campanha, conjunto ou anúncio (status, orçamento em centavos). */
export async function updateMetaObject(externalId: string, token: string, campos: Record<string, string>): Promise<void> {
  const res = await fetch(`${GRAPH}/${encodeURIComponent(externalId)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(campos).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const body = (await res.json().catch(() => ({}))) as { success?: boolean; error?: { message?: string; code?: number; error_user_msg?: string } };
  if (!res.ok || body.error) throw new MetaApiError(body.error?.error_user_msg || body.error?.message || `Meta API ${res.status}`, body.error?.code ?? null);
}

// ── Ad accounts ───────────────────────────────────────────────────────────────

export async function getAdAccounts(token: string): Promise<MetaAdAccount[]> {
  const data = await metaGet<{ data: MetaAdAccount[] }>(
    "/me/adaccounts?fields=id,name,account_status&limit=100",
    token
  );
  return (data.data ?? []).filter(a => a.account_status === 1);
}

// ── Campaigns ─────────────────────────────────────────────────────────────────

export async function getCampaigns(adAccountId: string, token: string): Promise<MetaCampaign[]> {
  const cleanId = adAccountId.replace(/^act_/, "");
  const fields = "id,name,status,objective,created_time,daily_budget,lifetime_budget";
  const first = await metaGet<{ data: MetaCampaign[]; paging?: { next?: string } }>(
    `/act_${cleanId}/campaigns?fields=${fields}&limit=200`,
    token
  );
  const campaigns = [...(first.data ?? [])];
  let nextUrl = first.paging?.next;
  while (nextUrl) {
    const response = await fetch(nextUrl, { next: { revalidate: 0 } });
    if (!response.ok) throw new Error(`Meta API ${response.status} ao paginar campanhas`);
    const page = await response.json() as { data?: MetaCampaign[]; paging?: { next?: string } };
    campaigns.push(...(page.data ?? []));
    nextUrl = page.paging?.next;
  }
  return campaigns;
}

// ── Insights (daily breakdown per campaign) ───────────────────────────────────

export async function getInsights(
  adAccountId: string,
  token: string,
  since: string,
  until: string
): Promise<MetaInsightRow[]> {
  const cleanId = adAccountId.replace(/^act_/, "");
  const fields = [
    // Time breakdown (also returned automatically with time_increment=1)
    "date_start", "date_stop",
    // Campaign identifiers
    "campaign_id", "campaign_name",
    // Reach & delivery
    "impressions", "reach", "frequency",
    // Spend
    "spend", "cpm",
    // Clicks — total (all types) and link-only
    "clicks", "inline_link_clicks",
    // CTR — all-click and unique (matches Meta Ads Manager "CTR Único")
    "ctr", "unique_ctr",
    // CPC (cost per total click)
    "cpc",
    // Actions (conversions, leads, etc.)
    "actions", "cost_per_action_type",
    // Primary optimization result ("Resultados" in Meta Ads Manager)
    "results", "cost_per_result",
  ].join(",");

  const timeRange = encodeURIComponent(JSON.stringify({ since, until }));

  const first = await metaGet<{ data: MetaInsightRow[]; paging?: { next?: string } }>(
    `/act_${cleanId}/insights?fields=${fields}&time_range=${timeRange}&time_increment=1&level=campaign&limit=500`,
    token
  );

  const rows: MetaInsightRow[] = [...(first.data ?? [])];

  // Follow pagination
  let nextUrl = first.paging?.next;
  while (nextUrl) {
    const response = await fetch(nextUrl, { next: { revalidate: 0 } });
    if (!response.ok) throw new Error(`Meta API ${response.status} ao paginar métricas`);
    const page = await response.json() as {
      data?: MetaInsightRow[];
      paging?: { next?: string };
    };
    rows.push(...(page.data ?? []));
    nextUrl = page.paging?.next;
  }

  return rows;
}

// ── Pages ─────────────────────────────────────────────────────────────────────

export interface MetaPage {
  id:   string;
  name: string;
}

export interface MetaPageWithToken extends MetaPage {
  access_token: string;
}

export interface MetaLeadGenForm {
  id:          string;
  name:        string;
  status:      string; // 'ACTIVE' | 'ARCHIVED'
  leads_count?: number;
}

export async function getPages(token: string): Promise<MetaPage[]> {
  const data = await metaGet<{ data: MetaPage[] }>(
    "/me/accounts?fields=id,name&limit=100",
    token
  );
  return data.data ?? [];
}

export async function getPagesWithTokens(token: string): Promise<MetaPageWithToken[]> {
  const data = await metaGet<{ data: MetaPageWithToken[] }>(
    "/me/accounts?fields=id,name,access_token&limit=100",
    token
  );
  return data.data ?? [];
}

export async function getLeadGenForms(pageId: string, pageToken: string): Promise<MetaLeadGenForm[]> {
  const forms: MetaLeadGenForm[] = [];
  let after: string | undefined;
  const seen = new Set<string>();
  do {
    const data = await metaGet<{ data: MetaLeadGenForm[]; paging?: { next?: string; cursors?: { after?: string } } }>(
      `/${pageId}/leadgen_forms?fields=id,name,status,leads_count&limit=100${after ? `&after=${encodeURIComponent(after)}` : ""}`, pageToken,
    );
    forms.push(...(data.data ?? []));
    after = data.paging?.next ? data.paging.cursors?.after : undefined;
    if (after && seen.has(after)) throw new Error("Paginação de formulários inválida");
    if (after) seen.add(after);
  } while (after);
  return forms;
}

// ── Insights with geographic breakdown (region) ───────────────────────────────

export interface MetaGeoInsightRow {
  campaign_id: string;
  date_start: string;
  region: string;
  spend: string;
  impressions: string;
  reach: string;
  clicks: string;
  inline_link_clicks?: string;
  actions?: MetaInsightAction[];
}

export async function getInsightsGeo(
  adAccountId: string,
  token: string,
  since: string,
  until: string
): Promise<MetaGeoInsightRow[]> {
  const cleanId = adAccountId.replace(/^act_/, "");
  const fields = [
    "date_start", "campaign_id",
    "impressions", "reach", "spend", "clicks", "inline_link_clicks", "actions",
  ].join(",");

  const timeRange = encodeURIComponent(JSON.stringify({ since, until }));

  const first = await metaGet<{ data: MetaGeoInsightRow[]; paging?: { next?: string } }>(
    `/act_${cleanId}/insights?fields=${fields}&time_range=${timeRange}&time_increment=1&level=campaign&breakdowns=region&limit=500`,
    token
  );

  const rows: MetaGeoInsightRow[] = [...(first.data ?? [])];

  let nextUrl = first.paging?.next;
  while (nextUrl) {
    const page = await fetch(nextUrl).then(r => r.json()) as {
      data: MetaGeoInsightRow[];
      paging?: { next?: string };
    };
    rows.push(...(page.data ?? []));
    nextUrl = page.paging?.next;
  }

  return rows;
}

export interface MetaAgeInsightRow { age: string; spend?: string; actions?: MetaInsightAction[] }

/** Investimento e leads por faixa de idade, só das campanhas informadas. A Meta não guarda isso por dia aqui: é lido na hora. */
export async function getInsightsPorIdade(adAccountId: string, token: string, since: string, until: string, campaignIds: string[]): Promise<MetaAgeInsightRow[]> {
  const cleanId = adAccountId.replace(/^act_/, "");
  const timeRange = encodeURIComponent(JSON.stringify({ since, until }));
  const rows: MetaAgeInsightRow[] = [];
  for (let i = 0; i < campaignIds.length; i += 50) {
    const filtering = encodeURIComponent(JSON.stringify([{ field: "campaign.id", operator: "IN", value: campaignIds.slice(i, i + 50) }]));
    const page = await metaGet<{ data: MetaAgeInsightRow[] }>(`/act_${cleanId}/insights?fields=spend,actions&time_range=${timeRange}&level=account&breakdowns=age&filtering=${filtering}&limit=50`, token);
    rows.push(...(page.data ?? []));
  }
  return rows;
}

// ── Page webhook subscription ─────────────────────────────────────────────────

/**
 * Subscribe a Facebook Page to receive leadgen webhook events.
 * Must be called with a Page Access Token (not a user token).
 * This is the call the old Make integration made on setup and Genesy never did.
 *
 * POST /{page_id}/subscribed_apps?subscribed_fields=leadgen
 */
export async function subscribePageToWebhook(
  pageId: string,
  pageToken: string
): Promise<void> {
  const params = new URLSearchParams({
    subscribed_fields: "leadgen",
    access_token: pageToken,
  });
  const res = await fetch(`${GRAPH}/${pageId}/subscribed_apps`, {
    method: "POST",
    body: params,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(body?.error?.message ?? `subscribed_apps failed HTTP ${res.status}`);
  }
}

/**
 * Returns the list of apps currently subscribed to a Page's webhooks.
 * Used for diagnostic: confirms whether our app received the subscription.
 */
export async function getPageSubscribedApps(
  pageId: string,
  pageToken: string
): Promise<{ id: string; name: string; subscribed_fields: string[] }[]> {
  const data = await metaGet<{
    data: { id: string; name: string; subscribed_fields: string[] }[];
  }>(`/${pageId}/subscribed_apps`, pageToken);
  return data.data ?? [];
}

// ── Token exchange ────────────────────────────────────────────────────────────

export async function exchangeCodeForToken(
  code: string,
  redirectUri: string
): Promise<{ access_token: string; expires_in?: number }> {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  if (!appId || !appSecret) throw new Error("META_APP_ID / META_APP_SECRET not configured");

  const params = new URLSearchParams({ client_id: appId, client_secret: appSecret, redirect_uri: redirectUri, code });
  const res = await fetch(`${GRAPH}/oauth/access_token?${params}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(body?.error?.message ?? "Token exchange failed");
  }
  return res.json() as Promise<{ access_token: string; expires_in?: number }>;
}

// Exchange a short-lived user token for a long-lived token (~60 days).
// Must be called server-side; requires META_APP_SECRET.
export async function exchangeForLongLivedToken(
  shortLivedToken: string,
): Promise<{ access_token: string; token_type: string; expires_in: number }> {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  if (!appId || !appSecret) throw new Error("META_APP_ID / META_APP_SECRET not configured");

  const params = new URLSearchParams({
    grant_type:          "fb_exchange_token",
    client_id:           appId,
    client_secret:       appSecret,
    fb_exchange_token:   shortLivedToken,
  });

  const res = await fetch(`${GRAPH}/oauth/access_token?${params}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(body?.error?.message ?? "Long-lived token exchange failed");
  }
  return res.json() as Promise<{ access_token: string; token_type: string; expires_in: number }>;
}

// ── Ad Account Details (balance, status, funding) ────────────────────────────

export interface MetaAdAccountDetails {
  id: string;
  name: string;
  account_status: number;
  // Monetary amount in minor currency units. Its meaning varies by funding
  // method; manual-payment accounts can expose the real available credit only
  // in funding_source_details.display_string.
  balance: string;
  amount_spent: string;   // total spent in minor currency units (current billing period)
  spend_cap: string;      // postpaid account spending cap (0 = unlimited)
  currency: string;       // e.g. "BRL"
  funding_source_details?: {
    // type is returned as a numeric code by the Graph API:
    // Known values include 1=credit_card, 2=manual_pay, 4=prepay_credit,
    // 8=extended_credit, 9=tax_exempt, 12=agency_credit_line and
    // 20=manual funding with available credit in display_string.
    type: number | string;
    display_string?: string;
    id?: string;
  };
}

export async function getAdAccountDetails(
  adAccountId: string,
  token: string
): Promise<MetaAdAccountDetails> {
  const cleanId = adAccountId.replace(/^act_/, "");
  const fields = [
    "id", "name", "account_status",
    "balance", "amount_spent", "spend_cap",
    "currency",
    "funding_source_details",
  ].join(",");
  return metaGet<MetaAdAccountDetails>(`/act_${cleanId}?fields=${fields}`, token);
}

// ── Ad-level insights ─────────────────────────────────────────────────────────

export interface MetaAdInsightRow {
  ad_id: string;
  ad_name: string;
  campaign_id: string;
  campaign_name: string;
  spend: string;
  impressions: string;
  reach: string;
  clicks: string;
  inline_link_clicks?: string;
  ctr: string;
  unique_ctr?: string;
  cpc: string;
  actions?: MetaInsightAction[];
}

type CallToAction = { type?: string };

export type AdStorySpec = {
  link_data?: {
    picture?: string;
    image_url?: string;
    message?: string;
    name?: string;
    description?: string;
    call_to_action?: CallToAction;
    child_attachments?: Array<{ picture?: string; image_url?: string; video_id?: string; name?: string; description?: string }>;
  };
  video_data?: { image_url?: string; thumbnail_url?: string; video_id?: string; message?: string; title?: string; link_description?: string; call_to_action?: CallToAction };
  photo_data?: { images?: Array<{ url?: string }> };
  template_data?: { link_data?: { picture?: string; image_url?: string } };
};

export type AssetFeedSpec = {
  images?: Array<{ hash?: string; url?: string }>;
  videos?: Array<{ thumbnail_url?: string; video_id?: string }>;
  bodies?: Array<{ text?: string }>;
  titles?: Array<{ text?: string }>;
  descriptions?: Array<{ text?: string }>;
  call_to_action_types?: string[];
};

// Shared creative shape — used for nested creative in /ads AND standalone /{creative_id}
export interface MetaCreativeExtended {
  id?: string;
  thumbnail_url?: string;
  image_url?: string;
  image_hash?: string;
  /** Texto principal e título do criativo, quando a Meta os devolve fora do object_story_spec. */
  body?: string;
  title?: string;
  object_type?: string;
  object_story_spec?: AdStorySpec;
  asset_feed_spec?: AssetFeedSpec;
  effective_object_story_id?: string;
  degrees_of_freedom_spec?: Record<string, unknown>;
  instagram_permalink_url?: string;
}

export interface MetaAdWithCreative {
  id: string;
  name: string;
  status: string; // "ACTIVE" | "PAUSED" | "DELETED" | "ARCHIVED"
  effective_status?: string;
  campaign_id: string;
  adset_id?: string;
  creative?: MetaCreativeExtended;
}

export async function getAdInsights(
  adAccountId: string,
  token: string,
  since: string,
  until: string
): Promise<MetaAdInsightRow[]> {
  const cleanId = adAccountId.replace(/^act_/, "");
  const fields = [
    "ad_id", "ad_name",
    "campaign_id", "campaign_name",
    "spend", "impressions", "reach",
    "clicks", "inline_link_clicks",
    "ctr", "cpc",
    "actions",
  ].join(",");
  const timeRange = encodeURIComponent(JSON.stringify({ since, until }));

  const first = await metaGet<{ data: MetaAdInsightRow[]; paging?: { next?: string } }>(
    `/act_${cleanId}/insights?fields=${fields}&time_range=${timeRange}&time_increment=all&level=ad&limit=500`,
    token
  );

  const rows = [...(first.data ?? [])];
  let nextUrl = first.paging?.next;
  while (nextUrl) {
    const page = await fetch(nextUrl).then(r => r.json()) as { data: MetaAdInsightRow[]; paging?: { next?: string } };
    rows.push(...(page.data ?? []));
    nextUrl = page.paging?.next;
  }
  return rows;
}

export async function getAdsWithCreatives(
  adAccountId: string,
  token: string
): Promise<MetaAdWithCreative[]> {
  const cleanId = adAccountId.replace(/^act_/, "");
  // effective_object_story_spec cannot be fetched as a nested field in /ads — causes #100.
  // effective_object_story_id, degrees_of_freedom_spec, instagram_permalink_url added for diagnostic coverage.
  const fields = "id,name,status,effective_status,campaign_id,adset_id,creative{id,thumbnail_url,image_url,image_hash,body,title,object_story_spec,asset_feed_spec{images,videos,bodies,titles,descriptions,call_to_action_types},object_type,effective_object_story_id,degrees_of_freedom_spec,instagram_permalink_url}";
  // Include all effective statuses so archived/deleted ads from the insight period are captured
  const filtering = encodeURIComponent(JSON.stringify([
    { field: "effective_status", operator: "IN", value: ["ACTIVE", "PAUSED", "DELETED", "ARCHIVED", "IN_PROCESS", "WITH_ISSUES"] },
  ]));

  const first = await metaGet<{ data: MetaAdWithCreative[]; paging?: { next?: string } }>(
    `/act_${cleanId}/ads?fields=${fields}&filtering=${filtering}&limit=200`,
    token
  );

  const ads = [...(first.data ?? [])];
  let nextUrl = first.paging?.next;
  while (nextUrl) {
    const page = await fetch(nextUrl).then(r => r.json()) as { data: MetaAdWithCreative[]; paging?: { next?: string } };
    ads.push(...(page.data ?? []));
    nextUrl = page.paging?.next;
  }
  return ads;
}

// Fetch a single creative by ID — more fields available than when nested in /ads
export async function getCreativeById(
  creativeId: string,
  token: string
): Promise<MetaCreativeExtended | null> {
  const fields = [
    "id", "thumbnail_url", "image_url", "image_hash",
    "object_story_spec", "asset_feed_spec",
    "effective_object_story_id", "object_type",
    "degrees_of_freedom_spec", "instagram_permalink_url",
  ].join(",");
  try {
    return await metaGet<MetaCreativeExtended>(`/${creativeId}?fields=${fields}`, token);
  } catch (err) {
    console.warn(`[meta-api] getCreativeById(${creativeId}) failed:`, err);
    return null;
  }
}

// Batch-resolve image hashes to CDN URLs (one request, multiple hashes)
export async function getAdImageUrls(
  adAccountId: string,
  hashes: string[],
  token: string
): Promise<Map<string, string>> {
  if (hashes.length === 0) return new Map();
  const cleanId = adAccountId.replace(/^act_/, "");
  const hashParam = encodeURIComponent(JSON.stringify(hashes));
  try {
    const data = await metaGet<{ data: Array<{ hash: string; url: string }> }>(
      `/act_${cleanId}/adimages?hashes=${hashParam}&fields=hash,url`,
      token
    );
    const map = new Map<string, string>();
    for (const img of data.data ?? []) {
      if (img.hash && img.url) map.set(img.hash, img.url);
    }
    return map;
  } catch (err) {
    console.warn("[meta-api] getAdImageUrls failed:", err);
    return new Map();
  }
}

// Fetch preferred thumbnail URI for a Meta video
export async function getVideoThumbnail(videoId: string, token: string): Promise<string | null> {
  try {
    const data = await metaGet<{ data: Array<{ uri: string; is_preferred?: boolean }> }>(
      `/${videoId}/thumbnails?fields=uri,is_preferred`,
      token
    );
    const thumbs = data.data ?? [];
    return thumbs.find(t => t.is_preferred)?.uri ?? thumbs[0]?.uri ?? null;
  } catch {
    return null;
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

export function getActionCount(actions: MetaInsightAction[] | undefined, ...types: string[]): number {
  return (actions ?? []).reduce((sum, action) => {
    if (!types.includes(action.action_type)) return sum;
    const count = Number(action.value);
    return Number.isSafeInteger(count) && count >= 0 ? sum + count : sum;
  }, 0);
}

/** Media lead results, rather than unique CRM contacts.
 * Aggregate lead views overlap their form/pixel components: compare totals,
 * never sum an aggregate with its aliases. Conversation-start results are
 * included once; messaging contacts, replies, message depth and clicks are
 * different metrics and must not inflate this count.
 */
export function extractConversations(actions: MetaInsightAction[] | undefined): number {
 if (!actions?.length) return 0;
  const canonicalConversation = "onsite_conversion.messaging_conversation_started_7d";
  return actions.some(action => action.action_type === canonicalConversation)
    ? getActionCount(actions, canonicalConversation)
    : getActionCount(actions, "messaging_conversation_started_7d");
}

export function extractLeads(actions: MetaInsightAction[] | undefined): number {
  if (!actions?.length) return 0;
  const onsite = Math.max(
    getActionCount(actions, "onsite_conversion.lead_grouped"),
    getActionCount(actions, "leadgen.other"),
  );
  const website = getActionCount(actions, "offsite_conversion.fb_pixel_lead");
  const formAndWebsiteLeads = Math.max(getActionCount(actions, "lead"), onsite + website);
  const conversations = extractConversations(actions);
  return formAndWebsiteLeads + conversations;
}

/**
 * Extract the primary optimization result from Meta's `results` field.
 * This maps to "Resultados" in Meta Ads Manager — the metric the campaign
 * is optimized for (leads for lead campaigns, purchases for purchase, etc.).
 */
export function extractPrimaryResults(results: MetaInsightAction[] | undefined): number {
  if (!results || results.length === 0) return 0;
  return results.reduce((sum, r) => sum + parseInt(r.value, 10), 0);
}

export function mapCampaignStatus(s: string): string {
  return s === "ACTIVE" ? "ativa" : s === "PAUSED" ? "pausada" : "finalizada";
}

export function mapObjective(obj: string): string {
  const map: Record<string, string> = {
    LEAD_GENERATION:    "leads",
    OUTCOME_LEADS:      "leads",
    LINK_CLICKS:        "trafego",
    OUTCOME_TRAFFIC:    "trafego",
    CONVERSIONS:        "conversoes",
    OUTCOME_SALES:      "vendas",
    REACH:              "alcance",
    BRAND_AWARENESS:    "alcance",
    OUTCOME_AWARENESS:  "alcance",
    VIDEO_VIEWS:        "engajamento",
    POST_ENGAGEMENT:    "engajamento",
    OUTCOME_ENGAGEMENT: "engajamento",
  };
  return map[obj] ?? "outro";
}

async function metaPages<T>(path: string, token: string): Promise<T[]> {
 const all: T[] = [];
 let page = await metaGet<{data?:T[];paging?:{next?:string}}>(path,token);
 for (;;) {
  all.push(...(page.data ?? []));
  if (!page.paging?.next) return all;
  const response = await fetch(page.paging.next, {next:{revalidate:0}});
  if(!response.ok) throw new Error(`Meta API ${response.status} ao detalhar conversas`);
  page=await response.json();
 }
}
export async function getMessagingBreakdown(adAccountId:string,token:string,since:string,until:string,insights:MetaInsightRow[]):Promise<Map<string,MessagingResults>> {
 const totals=insights.filter(row=>extractConversations(row.actions)>0);
 const result=new Map<string,MessagingResults>();
 if(!totals.length)return result;
 const cleanId=adAccountId.replace(/^act_/, "");
 const timeRange=encodeURIComponent(JSON.stringify({since,until}));
 const [adsets, rows]=await Promise.all([
  metaPages<{id:string;destination_type?:string}>(`/act_${cleanId}/adsets?fields=id,destination_type&limit=500`,token),
  metaPages<{adset_id:string;campaign_id:string;date_start:string;actions?:MetaInsightAction[]}>(`/act_${cleanId}/insights?fields=adset_id,campaign_id,date_start,actions&time_range=${timeRange}&time_increment=1&level=adset&limit=500`,token),
 ]);
 const destinations=new Map(adsets.map(row=>[row.id,row.destination_type]));
 const grouped=new Map<string,{count:number;destination?:string}[]>();
 for(const row of rows){const key=`${row.campaign_id}:${row.date_start}`;const count=extractConversations(row.actions);if(count>0)grouped.set(key,[...(grouped.get(key)??[]),{count,destination:destinations.get(row.adset_id)}]);}
 for(const row of totals){const key=`${row.campaign_id}:${row.date_start}`;result.set(key,classifyMessaging(extractConversations(row.actions),grouped.get(key)??[]));}
 return result;
}


// ── Conjuntos de anúncios e métricas por anúncio (Gerenciador do Tráfego) ─────

export interface MetaAdSet {
  id: string;
  name: string;
  status: string;
  effective_status?: string;
  campaign_id: string;
  daily_budget?: string;    // centavos, como string
  lifetime_budget?: string; // centavos, como string
  optimization_goal?: string;
  targeting?: {
    age_min?: number;
    age_max?: number;
    geo_locations?: { cities?: Array<{ name?: string }>; regions?: Array<{ name?: string }>; countries?: string[] };
    custom_audiences?: Array<{ name?: string }>;
  };
}

async function paginarTudo<T>(path: string, token: string): Promise<T[]> {
  const first = await metaGet<{ data: T[]; paging?: { next?: string } }>(path, token);
  const rows = [...(first.data ?? [])];
  let nextUrl = first.paging?.next;
  while (nextUrl) {
    const response = await fetch(nextUrl, { next: { revalidate: 0 } });
    if (!response.ok) throw new Error(`Meta API ${response.status} ao paginar`);
    const page = await response.json() as { data?: T[]; paging?: { next?: string } };
    rows.push(...(page.data ?? []));
    nextUrl = page.paging?.next;
  }
  return rows;
}

export async function getAdSets(adAccountId: string, token: string): Promise<MetaAdSet[]> {
  const cleanId = adAccountId.replace(/^act_/, "");
  const fields = "id,name,status,effective_status,campaign_id,daily_budget,lifetime_budget,optimization_goal,targeting";
  const filtering = encodeURIComponent(JSON.stringify([
    { field: "effective_status", operator: "IN", value: ["ACTIVE", "PAUSED", "CAMPAIGN_PAUSED", "ARCHIVED", "IN_PROCESS", "WITH_ISSUES"] },
  ]));
  return paginarTudo<MetaAdSet>(`/act_${cleanId}/adsets?fields=${fields}&filtering=${filtering}&limit=200`, token);
}

export interface MetaAdDailyRow {
  date_start: string;
  ad_id: string;
  adset_id?: string;
  campaign_id?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  inline_link_clicks?: string;
  actions?: MetaInsightAction[];
  results?: MetaInsightAction[];
}

export async function getAdDailyInsights(adAccountId: string, token: string, since: string, until: string): Promise<MetaAdDailyRow[]> {
  const cleanId = adAccountId.replace(/^act_/, "");
  const fields = "date_start,ad_id,adset_id,campaign_id,spend,impressions,reach,clicks,inline_link_clicks,actions,results";
  const timeRange = encodeURIComponent(JSON.stringify({ since, until }));
  return paginarTudo<MetaAdDailyRow>(`/act_${cleanId}/insights?fields=${fields}&time_range=${timeRange}&time_increment=1&level=ad&limit=500`, token);
}
