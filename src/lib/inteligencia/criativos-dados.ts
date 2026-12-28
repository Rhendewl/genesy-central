import type { SupabaseClient } from "@supabase/supabase-js";
import { todasAsLinhas } from "@/lib/gideon/leitura/tipos";
import {
  MODELO_LOCAL, ehModeloLocal, montarCriativos, normalizarLeitura,
  type AnuncioCriativo, type CampanhaCriativo, type CriativoResumo, type LeituraCriativo, type MetricaCriativo,
} from "./criativos";

const COLUNAS_LEITURA = "ad_id,texto_imagem,headline,gancho,gancho_secundario,frase_gancho,angulo,promessa,oferta,gatilhos,cta,publico,visual,tese,imagem_lida,modelo";
const faltaMigracao = (message: string) => /does not exist|could not find|schema cache/i.test(message);

/** Anúncios com gasto no período, com métricas, copy e leitura. `migracaoPendente` quando a tabela de leituras ainda não existe. */
export async function carregarCriativos(supabase: SupabaseClient, owner: string, inicio: string, fim: string): Promise<{ criativos: CriativoResumo[]; migracaoPendente: boolean }> {
  let migracaoPendente = false;
  const [anuncios, metricas, campanhas, contas, leituras] = await Promise.all([
    todasAsLinhas<AnuncioCriativo>((db) => db.from("meta_ads").select("id,name,campaign_id,platform_account_id,formato,thumbnail_url,permalink,copy_texto,copy_titulo,copy_descricao,cta_tipo").eq("user_id", owner), supabase)
      .catch(async (e: Error) => {
        if (!faltaMigracao(e.message)) throw e;
        migracaoPendente = true;
        return todasAsLinhas<AnuncioCriativo>((db) => db.from("meta_ads").select("id,name,campaign_id,platform_account_id,formato,thumbnail_url,permalink").eq("user_id", owner), supabase);
      }),
    todasAsLinhas<MetricaCriativo>((db) => db.from("meta_ad_metrics").select("ad_id,spend,impressions,link_clicks,leads,conversas").eq("user_id", owner).gte("date", inicio).lte("date", fim), supabase),
    todasAsLinhas<CampanhaCriativo>((db) => db.from("campaigns").select("id,name,objective").eq("user_id", owner), supabase),
    supabase.from("ad_platform_accounts").select("id,account_name").eq("user_id", owner).then(({ data }) => (data ?? []) as Array<{ id: string; account_name: string }>),
    todasAsLinhas<Record<string, unknown> & { ad_id: string; imagem_lida: boolean; modelo: string | null }>((db) => db.from("creative_readings").select(COLUNAS_LEITURA).eq("user_id", owner).not("gancho", "is", null), supabase)
      .catch((e: Error) => {
        if (!faltaMigracao(e.message)) throw e;
        migracaoPendente = true;
        return [];
      }),
  ]);
  const mapa = new Map<string, LeituraCriativo>(leituras.map((l) => {
    const local = ehModeloLocal(l.modelo);
    return [l.ad_id, { ...normalizarLeitura(l, Boolean(l.imagem_lida), local ? "local" : "ia"), desatualizada: local && l.modelo !== MODELO_LOCAL }];
  }));
  return { criativos: montarCriativos({ anuncios, metricas, campanhas, contas, leituras: mapa }), migracaoPendente };
}
