import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptToken } from "@/lib/crypto";
import { syncMetaAccount } from "@/lib/meta-sync";
import { DEFAULT_COMMERCIAL_TEMPLATES, extractDevelopmentName } from "@/lib/clientes/commercial-intelligence";
import type { CommercialDevelopment } from "@/types/commercial-intelligence";

export type CommercialMetricRow = {
  campaignId: string;
  campaignName: string;
  platformAccountId: string | null;
  date: string;
  spend: number;
  leads: number;
  impressions: number;
  clicks: number;
};

/**
 * Regra do formulário: só entram campanhas que estiveram ativas (gasto ou
 * impressão) e geraram leads no período. Vale para qualquer objetivo.
 */
export function groupLeadCampaigns(rows: CommercialMetricRow[], parserPattern?: string, parserGroup?: number): CommercialDevelopment[] {
  const byCampaign = new Map<string, CommercialMetricRow>();
  for (const row of rows) {
    const current = byCampaign.get(row.campaignId);
    if (!current) { byCampaign.set(row.campaignId, { ...row }); continue; }
    current.spend += row.spend;
    current.leads += row.leads;
    current.impressions += row.impressions;
    current.clicks += row.clicks;
  }
  const groups = new Map<string, CommercialDevelopment>();
  for (const campaign of Array.from(byCampaign.values())) {
    if (campaign.leads <= 0 || (campaign.spend <= 0 && campaign.impressions <= 0)) continue;
    const name = extractDevelopmentName(campaign.campaignName, parserPattern, parserGroup);
    if (!name) continue;
    const accounts = groups.get(name)?.platformAccountIds ?? [];
    const current = groups.get(name) ?? { name, campaignIds: [], campaignNames: [], spend: 0, leads: 0, impressions: 0, clicks: 0, platformAccountIds: accounts };
    current.campaignIds.push(campaign.campaignId);
    current.campaignNames.push(campaign.campaignName);
    if (campaign.platformAccountId && !accounts.includes(campaign.platformAccountId)) accounts.push(campaign.platformAccountId);
    current.spend += campaign.spend;
    current.leads += campaign.leads;
    current.impressions += campaign.impressions;
    current.clicks += campaign.clicks;
    groups.set(name, current);
  }
  return Array.from(groups.values()).sort((a, b) => b.leads - a.leads || a.name.localeCompare(b.name));
}

const PAGE = 1000;

/** Lê as métricas pela conta, em páginas. Falha com erro: nunca devolve lista vazia por consulta recusada. */
export async function loadLeadDevelopments(db: SupabaseClient, params: {
  accountIds: string[]; since: string; until: string; parserPattern?: string; parserGroup?: number;
}) {
  const rows: CommercialMetricRow[] = [];
  for (let from = 0; params.accountIds.length; from += PAGE) {
    const { data, error } = await db
      .from("campaign_metrics")
      .select("id,campaign_id,date,spend,leads,impressions,clicks,campaigns!inner(name,platform_account_id)")
      .in("campaigns.platform_account_id", params.accountIds)
      .gte("date", params.since)
      .lte("date", params.until)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Falha ao ler as métricas das campanhas: ${error.message}`);
    for (const row of data ?? []) {
      const joined = row.campaigns as unknown as { name: string; platform_account_id: string | null } | Array<{ name: string; platform_account_id: string | null }>;
      const campaign = Array.isArray(joined) ? joined[0] : joined;
      rows.push({
        campaignId: row.campaign_id, campaignName: campaign?.name ?? "", platformAccountId: campaign?.platform_account_id ?? null, date: row.date,
        spend: Number(row.spend), leads: Number(row.leads), impressions: Number(row.impressions), clicks: Number(row.clicks),
      });
    }
    if ((data ?? []).length < PAGE) break;
  }
  return {
    developments: groupLeadCampaigns(rows, params.parserPattern, params.parserGroup),
    totalLeads: rows.reduce((sum, row) => sum + row.leads, 0),
    activeDays: new Set(rows.filter((row) => row.spend > 0 || row.impressions > 0 || row.leads > 0).map((row) => row.date)).size,
  };
}

/** Atualiza as contas na Meta. Com maxAgeHours, pula as sincronizadas há menos tempo. Devolve quantas falharam. */
export async function syncCommercialAccounts(db: SupabaseClient, params: {
  userId: string; accountIds: string[]; since: string; until: string; maxAgeHours?: number;
}): Promise<number> {
  if (!params.accountIds.length) return 0;
  const [{ data: accounts }, { data: tokens }] = await Promise.all([
    db.from("ad_platform_accounts").select("id,account_id,client_id,status,include_in_expenses,last_sync_at").in("id", params.accountIds).eq("user_id", params.userId).eq("status", "connected"),
    db.from("meta_tokens").select("platform_account_id,encrypted_token,token_expires_at").in("platform_account_id", params.accountIds).eq("user_id", params.userId),
  ]);
  const tokenByAccount = new Map((tokens ?? []).map((token) => [token.platform_account_id as string, token]));
  let failed = 0;
  for (const account of accounts ?? []) {
    if (params.maxAgeHours && account.last_sync_at && Date.now() - new Date(account.last_sync_at).getTime() < params.maxAgeHours * 3_600_000) continue;
    const token = tokenByAccount.get(account.id);
    if (!token?.encrypted_token || (token.token_expires_at && new Date(token.token_expires_at) <= new Date())) { failed++; continue; }
    try {
      await syncMetaAccount({
        supabase: db, userId: params.userId, platformAccountId: account.id, adAccountId: account.account_id,
        clientId: account.client_id, includeInExpenses: account.include_in_expenses,
        accessToken: decryptToken(token.encrypted_token), since: params.since, until: params.until,
      });
    } catch { failed++; }
  }
  return failed;
}

/** Modelo único desde dez/2026: toda coleta usa o padrão, ou a versão editada dele. */
export async function resolveCommercialTemplate(db: SupabaseClient, userId: string) {
  const fallback = DEFAULT_COMMERCIAL_TEMPLATES[0];
  const { data } = await db.from("commercial_templates").select("id,name,questions,logic_rules,is_active")
    .eq("user_id", userId).eq("is_system", true).eq("week_number", fallback.week).maybeSingle();
  const override = data?.is_active === false ? null : data;
  return {
    id: (override?.id ?? null) as string | null,
    name: (override?.name ?? fallback.name) as string,
    questions: override?.questions ?? fallback.questions,
    logicRules: override?.logic_rules ?? [],
  };
}
