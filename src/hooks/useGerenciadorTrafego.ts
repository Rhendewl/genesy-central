"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";
import type { LinhaMetrica } from "@/lib/trafego-gerenciador";

export interface CampanhaG {
  id: string;
  name: string;
  status: string;
  objective: string | null;
  daily_budget: number | null;
  total_budget: number | null;
  thumbnail_url: string | null;
  external_id: string | null;
}

export interface ConjuntoG {
  id: string;
  campaign_id: string | null;
  external_id: string;
  name: string;
  status: string | null;
  effective_status: string | null;
  daily_budget: number | null;
  lifetime_budget: number | null;
  optimization_goal: string | null;
  publico: string | null;
}

export interface AnuncioG {
  id: string;
  campaign_id: string | null;
  adset_id: string | null;
  external_id: string;
  name: string;
  status: string | null;
  effective_status: string | null;
  formato: "video" | "imagem" | "carrossel" | null;
  thumbnail_url: string | null;
  permalink: string | null;
}

export type MetricaCampanha = LinhaMetrica & { campaign_id: string };
export type MetricaAnuncio = LinhaMetrica & { ad_id: string };

export interface DadosConta {
  campanhas: CampanhaG[];
  conjuntos: ConjuntoG[];
  anuncios: AnuncioG[];
  metricasCampanha: MetricaCampanha[];
  metricasAnuncio: MetricaAnuncio[];
}

const PAGINA = 1000;

/** PostgREST devolve no máximo 1000 linhas por vez; busca tudo em páginas. */
async function todas<T>(montar: (db: SupabaseClient) => { range: (a: number, b: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> }): Promise<T[]> {
  const db = getSupabaseClient();
  const out: T[] = [];
  for (let de = 0; de < 50 * PAGINA; de += PAGINA) {
    const { data, error } = await montar(db).range(de, de + PAGINA - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGINA) break;
  }
  return out;
}

/** Gasto do período por conta, para a lista de contas. */
export function useGastoPorConta(contaIds: string[], since: string, until: string, revisao = 0) {
  const [gasto, setGasto] = useState<Record<string, number>>({});
  const chave = contaIds.slice().sort().join(",");

  useEffect(() => {
    if (!chave) { setGasto({}); return; }
    let vivo = true;
    void (async () => {
      try {
        const rows = await todas<{ platform_account_id: string; spend: number }>(db => db
          .from("campaign_metrics").select("platform_account_id,spend")
          .in("platform_account_id", chave.split(",")).gte("date", since).lte("date", until)
          .order("date"));
        const out: Record<string, number> = {};
        for (const r of rows) out[r.platform_account_id] = (out[r.platform_account_id] ?? 0) + Number(r.spend || 0);
        if (vivo) setGasto(out);
      } catch { if (vivo) setGasto({}); }
    })();
    return () => { vivo = false; };
  }, [chave, since, until, revisao]);

  return gasto;
}

/** Campanhas, conjuntos, anúncios e métricas de uma conta no período. */
export function useDadosConta(contaId: string | null, desde: string, ate: string, revisao = 0) {
  const [dados, setDados] = useState<DadosConta | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!contaId) { setDados(null); return; }
    setCarregando(true);
    setErro(null);
    try {
      const [campanhas, conjuntos, anuncios, mc, ma] = await Promise.all([
        todas<CampanhaG>(db => db.from("campaigns")
          .select("id,name,status,objective,daily_budget,total_budget,thumbnail_url,external_id")
          .eq("platform_account_id", contaId).order("name")),
        todas<ConjuntoG>(db => db.from("meta_adsets")
          .select("id,campaign_id,external_id,name,status,effective_status,daily_budget,lifetime_budget,optimization_goal,publico")
          .eq("platform_account_id", contaId).order("name")),
        todas<AnuncioG>(db => db.from("meta_ads")
          .select("id,campaign_id,adset_id,external_id,name,status,effective_status,formato,thumbnail_url,permalink")
          .eq("platform_account_id", contaId).order("name")),
        todas<Record<string, unknown>>(db => db.from("campaign_metrics")
          .select("campaign_id,date,spend,impressions,reach,link_clicks,leads,conversions")
          .eq("platform_account_id", contaId).gte("date", desde).lte("date", ate).order("date")),
        todas<MetricaAnuncio>(db => db.from("meta_ad_metrics")
          .select("ad_id,date,spend,impressions,reach,link_clicks,leads,resultados")
          .eq("platform_account_id", contaId).gte("date", desde).lte("date", ate).order("date")),
      ]);
      const metricasCampanha = mc.map(r => ({ ...r, resultados: Number(r.conversions ?? 0) })) as unknown as MetricaCampanha[];
      setDados({ campanhas, conjuntos, anuncios, metricasCampanha, metricasAnuncio: ma });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar a conta");
    } finally {
      setCarregando(false);
    }
  }, [contaId, desde, ate]);

  useEffect(() => { void carregar(); }, [carregar, revisao]);

  return { dados, carregando, erro, recarregar: carregar };
}
