// ─────────────────────────────────────────────────────────────────────────────
// Meta Ads — sync de conjuntos, anúncios e métricas diárias por anúncio.
//
// Roda dentro do syncMetaAccount, depois das campanhas, e nunca derruba o sync
// principal: qualquer falha aqui vira só um aviso no log.
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  extractConversations,
  extractLeads,
  extractPrimaryResults,
  getAdDailyInsights,
  getAdSets,
  type MetaAdSet,
  type MetaAdWithCreative,
  type MetaCreativeExtended,
} from "@/lib/meta-api";

export interface AdSyncParams {
  supabase: SupabaseClient;
  userId: string;
  platformAccountId: string;
  adAccountId: string;
  accessToken: string;
  since: string;
  until: string;
  /** id externo da campanha → id interno */
  campMap: Map<string, string>;
  /** anúncios já buscados com criativo (os mesmos usados nas miniaturas) */
  ads: MetaAdWithCreative[];
  thumbnailOf: (creative: MetaAdWithCreative["creative"]) => string | null;
}

export interface AdSyncResult { adsets: number; ads: number; metricas: number }

const BATCH = 500;

/** Resumo curto do público de um conjunto: idade, lugares e públicos personalizados. */
export function resumoPublico(t: MetaAdSet["targeting"]): string | null {
  if (!t) return null;
  const partes: string[] = [];
  if (t.age_min || t.age_max) partes.push(`${t.age_min ?? 18}–${t.age_max && t.age_max < 65 ? t.age_max : "65+"}`);
  const lugares = [
    ...(t.geo_locations?.cities ?? []).map(c => c.name),
    ...(t.geo_locations?.regions ?? []).map(r => r.name),
  ].filter(Boolean) as string[];
  if (lugares.length) partes.push(lugares.slice(0, 2).join(", ") + (lugares.length > 2 ? ` +${lugares.length - 2}` : ""));
  else if (t.geo_locations?.countries?.length) partes.push(t.geo_locations.countries.join(", "));
  const publicos = (t.custom_audiences ?? []).map(a => a.name).filter(Boolean) as string[];
  if (publicos.length) partes.push(publicos.length === 1 ? publicos[0] : `${publicos.length} públicos personalizados`);
  return partes.length ? partes.join(" · ") : null;
}

/** Vídeo, imagem ou carrossel, a partir do criativo. */
export function formatoDoCriativo(c: MetaCreativeExtended | undefined): "video" | "imagem" | "carrossel" {
  if (!c) return "imagem";
  const spec = c.object_story_spec;
  if ((spec?.link_data?.child_attachments?.length ?? 0) > 1) return "carrossel";
  if (spec?.video_data || (c.asset_feed_spec?.videos?.length ?? 0) > 0 || c.object_type === "VIDEO") return "video";
  return "imagem";
}

const limpo = (v?: string | null) => {
  const t = (v ?? "").replace(/\s+\n/g, "\n").trim();
  return t ? t.slice(0, 4000) : null;
};

/** Copy do anúncio: texto principal, título, descrição e tipo de botão. */
export function copyDoCriativo(c: MetaCreativeExtended | undefined) {
  const link = c?.object_story_spec?.link_data;
  const video = c?.object_story_spec?.video_data;
  const feed = c?.asset_feed_spec;
  return {
    copy_texto: limpo(link?.message ?? video?.message ?? feed?.bodies?.[0]?.text ?? c?.body),
    copy_titulo: limpo(link?.name ?? video?.title ?? feed?.titles?.[0]?.text ?? c?.title ?? link?.child_attachments?.[0]?.name),
    copy_descricao: limpo(link?.description ?? video?.link_description ?? feed?.descriptions?.[0]?.text ?? link?.child_attachments?.[0]?.description),
    cta_tipo: link?.call_to_action?.type ?? video?.call_to_action?.type ?? feed?.call_to_action_types?.[0] ?? null,
  };
}

const COLUNAS_COPY = ["copy_texto", "copy_titulo", "copy_descricao", "cta_tipo"] as const;

const centavos = (v?: string) => (v ? Math.round(parseFloat(v)) / 100 : null);

export async function syncAdLevel(p: AdSyncParams): Promise<AdSyncResult> {
  const { supabase, userId, platformAccountId } = p;
  const result: AdSyncResult = { adsets: 0, ads: 0, metricas: 0 };
  if (p.ads.length === 0) return result;

  // 1. Conjuntos
  const adsets = await getAdSets(p.adAccountId, p.accessToken);
  const now = new Date().toISOString();
  const adsetRows = adsets.map(a => ({
    user_id: userId,
    platform_account_id: platformAccountId,
    campaign_id: p.campMap.get(a.campaign_id) ?? null,
    external_id: a.id,
    name: a.name,
    status: a.status,
    effective_status: a.effective_status ?? null,
    daily_budget: centavos(a.daily_budget),
    lifetime_budget: centavos(a.lifetime_budget),
    optimization_goal: a.optimization_goal ?? null,
    publico: resumoPublico(a.targeting),
    updated_at: now,
  }));
  const adsetIds = new Map<string, string>();
  for (let i = 0; i < adsetRows.length; i += BATCH) {
    const { data, error } = await supabase.from("meta_adsets")
      .upsert(adsetRows.slice(i, i + BATCH), { onConflict: "platform_account_id,external_id" })
      .select("id,external_id");
    if (error) throw new Error(`conjuntos: ${error.message}`);
    for (const r of data ?? []) adsetIds.set(r.external_id as string, r.id as string);
  }
  result.adsets = adsetIds.size;

  // 2. Anúncios
  const adRows = p.ads.map(ad => ({
    user_id: userId,
    platform_account_id: platformAccountId,
    campaign_id: p.campMap.get(ad.campaign_id) ?? null,
    adset_id: ad.adset_id ? adsetIds.get(ad.adset_id) ?? null : null,
    external_id: ad.id,
    name: ad.name,
    status: ad.status,
    effective_status: ad.effective_status ?? null,
    formato: formatoDoCriativo(ad.creative),
    thumbnail_url: p.thumbnailOf(ad.creative),
    permalink: ad.creative?.instagram_permalink_url ?? null,
    ...copyDoCriativo(ad.creative),
    updated_at: now,
  }));
  const adIds = new Map<string, string>();
  // Banco sem as colunas de copy (migration da leitura de criativos pendente): segue sem elas.
  let semCopy = false;
  for (let i = 0; i < adRows.length; i += BATCH) {
    const lote = adRows.slice(i, i + BATCH).map(r => (semCopy ? Object.fromEntries(Object.entries(r).filter(([k]) => !(COLUNAS_COPY as readonly string[]).includes(k))) : r));
    let { data, error } = await supabase.from("meta_ads")
      .upsert(lote, { onConflict: "platform_account_id,external_id" })
      .select("id,external_id");
    if (error && !semCopy && /copy_|cta_tipo/.test(error.message)) {
      semCopy = true;
      ({ data, error } = await supabase.from("meta_ads")
        .upsert(lote.map(r => Object.fromEntries(Object.entries(r).filter(([k]) => !(COLUNAS_COPY as readonly string[]).includes(k)))), { onConflict: "platform_account_id,external_id" })
        .select("id,external_id"));
    }
    if (error) throw new Error(`anúncios: ${error.message}`);
    for (const r of data ?? []) adIds.set(r.external_id as string, r.id as string);
  }
  result.ads = adIds.size;

  // 3. Métricas diárias por anúncio
  const rows = await getAdDailyInsights(p.adAccountId, p.accessToken, p.since, p.until);
  const metricRows = rows.flatMap(r => {
    const adId = adIds.get(r.ad_id);
    if (!adId) return [];
    const leads = extractLeads(r.actions);
    const resultados = extractPrimaryResults(r.results);
    return [{
      ad_id: adId,
      user_id: userId,
      platform_account_id: platformAccountId,
      date: r.date_start,
      spend: parseFloat(r.spend ?? "0") || 0,
      impressions: parseInt(r.impressions ?? "0", 10) || 0,
      reach: parseInt(r.reach ?? "0", 10) || 0,
      clicks: parseInt(r.clicks ?? "0", 10) || 0,
      link_clicks: parseInt(r.inline_link_clicks ?? "0", 10) || 0,
      leads,
      conversas: extractConversations(r.actions),
      resultados: resultados > 0 ? resultados : leads,
    }];
  });
  let ok = true;
  for (let i = 0; i < metricRows.length; i += BATCH) {
    const { error } = await supabase.from("meta_ad_metrics").upsert(metricRows.slice(i, i + BATCH), { onConflict: "ad_id,date" });
    if (error) { ok = false; console.warn("[meta-ad-sync] métricas:", error.message); }
    else result.metricas += Math.min(BATCH, metricRows.length - i);
  }

  // 4. A Meta é a fonte: remove do período linhas que deixaram de existir
  if (ok) {
    const chaves = new Set(metricRows.map(r => `${r.ad_id}:${r.date}`));
    const { data: existentes } = await supabase.from("meta_ad_metrics").select("ad_id,date")
      .eq("platform_account_id", platformAccountId).gte("date", p.since).lte("date", p.until);
    const velhas = (existentes ?? []).filter(r => !chaves.has(`${r.ad_id}:${r.date}`));
    for (const v of velhas) {
      await supabase.from("meta_ad_metrics").delete().eq("ad_id", v.ad_id as string).eq("date", v.date as string);
    }
  }

  return result;
}
