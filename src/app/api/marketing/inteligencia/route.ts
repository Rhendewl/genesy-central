import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { apiError, getMarketingServerContext } from "@/lib/marketing/server";
import { canAccess } from "@/lib/module-permissions";
import { todasAsLinhas } from "@/lib/gideon/leitura/tipos";
import { todayInFortaleza } from "@/lib/crm/sale";
import {
  montarMercado, resumirTrafego, resumirVgv,
  type AnuncioTrafego, type CampanhaTrafego, type LinhaIndicador, type MetricaAnuncio, type MetricaCampanha, type VendaInteligencia,
} from "@/lib/inteligencia/agregacao";
import { resumirCriativos } from "@/lib/inteligencia/criativos";
import { carregarCriativos } from "@/lib/inteligencia/criativos-dados";
import { iaCriativosDisponivel } from "@/lib/inteligencia/criativos-ia";

export const dynamic = "force-dynamic";

const CAMPOS_VENDA = "sale_value,sale_date,property_type,private_area_m2,property_city,neighborhood,construction_stage,buyer_city,buyer_state,buyer_country,buyer_age,purchase_purpose,household,payment_method,down_payment_percentage,lead_channel,purchase_reason";

function diasAtras(hoje: string, dias: number) {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

/** Tabela ou coluna que ainda não existe no banco (migration não aplicada). */
const faltaMigracao = (message: string) => /does not exist|could not find|schema cache/i.test(message);

export async function GET(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  try {
    const context = await getMarketingServerContext(supabase);
    if (!canAccess(context.permissions, "marketing.inteligencia", context.isAdmin)) {
      throw Object.assign(new Error("Sem acesso à Inteligência Imobiliária"), { status: 403 });
    }
    const dias = Math.min(90, Math.max(7, Number(req.nextUrl.searchParams.get("dias")) || 30));
    const hoje = todayInFortaleza();
    const inicioTrafego = diasAtras(hoje, dias - 1);
    const inicioVgv = diasAtras(hoje, 365);
    const owner = context.organizationId;
    const avisos: string[] = [];

    const [indicadores, vendas, campanhas, metricasCampanha, anuncios, metricasAnuncio, crm, criativos] = await Promise.all([
      supabase.from("market_indicators").select("city,neighborhood,metric,dimension,value,unit,reference_month,period_label,source,source_label,source_url,notes").order("reference_month", { ascending: false }).limit(3000)
        .then(({ data, error }) => {
          if (error) { if (faltaMigracao(error.message)) { avisos.push("migracao_pendente"); return []; } throw new Error(error.message); }
          return (data ?? []) as LinhaIndicador[];
        }),
      todasAsLinhas<VendaInteligencia>((db) => db.from("marketing_vgv_sales").select(CAMPOS_VENDA).gte("sale_date", inicioVgv).order("sale_date", { ascending: false }), supabase)
        .catch(async (error: Error) => {
          if (!faltaMigracao(error.message)) throw error;
          avisos.push("migracao_pendente");
          const { data } = await supabase.from("marketing_vgv_sales").select("sale_value,sale_date").gte("sale_date", inicioVgv).limit(5000);
          return (data ?? []) as VendaInteligencia[];
        }),
      todasAsLinhas<CampanhaTrafego>((db) => db.from("campaigns").select("id,name,objective").eq("user_id", owner), supabase),
      todasAsLinhas<MetricaCampanha>((db) => db.from("campaign_metrics").select("campaign_id,spend,leads,messaging_results").eq("user_id", owner).gte("date", inicioTrafego).lte("date", hoje), supabase),
      todasAsLinhas<AnuncioTrafego>((db) => db.from("meta_ads").select("id,campaign_id,formato").eq("user_id", owner), supabase).catch(() => []),
      todasAsLinhas<MetricaAnuncio>((db) => db.from("meta_ad_metrics").select("ad_id,spend,leads,conversas,resultados").eq("user_id", owner).gte("date", inicioTrafego).lte("date", hoje), supabase).catch(() => []),
      supabase.from("gideon_lead_origem").select("lead_id", { count: "exact", head: true }).eq("owner_id", owner).not("campaign_id", "is", null).gte("created_at", `${inicioTrafego}T00:00:00-03:00`)
        .then(({ count, error }) => (error ? null : count ?? 0)),
      carregarCriativos(supabase, owner, inicioTrafego, hoje).catch((e: Error) => {
        console.error("[inteligencia] criativos", e);
        return { criativos: [], migracaoPendente: false };
      }),
    ]);
    if (criativos.migracaoPendente) avisos.push("migracao_criativos_pendente");

    return NextResponse.json({
      atualizadoEm: new Date().toISOString(),
      dias,
      avisos: Array.from(new Set(avisos)),
      mercado: montarMercado(indicadores),
      vgv: resumirVgv(vendas),
      trafego: { ...resumirTrafego({ campanhas, anuncios, metricasAnuncio, metricasCampanha }), leadsNoCrm: crm },
      criativos: resumirCriativos(criativos.criativos, { dias, iaDisponivel: iaCriativosDisponivel() }),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const parsed = apiError(error);
    return NextResponse.json({ error: parsed.message }, { status: parsed.status });
  }
}
