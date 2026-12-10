import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { apiError, getMarketingServerContext } from "@/lib/marketing/server";
import { canAccess } from "@/lib/module-permissions";
import { todayInFortaleza } from "@/lib/crm/sale";
import { escolherParaLer } from "@/lib/inteligencia/criativos";
import { carregarCriativos } from "@/lib/inteligencia/criativos-dados";
import { iaCriativosDisponivel, lerCriativo } from "@/lib/inteligencia/criativos-ia";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

const PARALELO = 3;

function diasAtras(hoje: string, dias: number) {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Lê com IA os próximos criativos ainda sem leitura (os que mais trazem resultado
 * primeiro). Cada chamada lê um lote pequeno; a tela chama de novo enquanto houver
 * pendentes.
 */
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  try {
    const context = await getMarketingServerContext(supabase);
    if (!canAccess(context.permissions, "marketing.inteligencia", context.isAdmin)) {
      throw Object.assign(new Error("Sem acesso à Inteligência Imobiliária"), { status: 403 });
    }
    if (!iaCriativosDisponivel()) throw Object.assign(new Error("A leitura de criativos precisa da chave da IA (ANTHROPIC_API_KEY) no servidor"), { status: 503 });
    const body = await req.json().catch(() => ({})) as { dias?: number; limite?: number };
    const dias = Math.min(90, Math.max(7, Number(body.dias) || 30));
    const limite = Math.min(9, Math.max(1, Number(body.limite) || 6));
    const hoje = todayInFortaleza();
    const owner = context.organizationId;

    const { criativos, migracaoPendente } = await carregarCriativos(supabase, owner, diasAtras(hoje, dias - 1), hoje);
    if (migracaoPendente) throw Object.assign(new Error("O banco ainda não tem a tabela de leituras de criativos (migration 20261211120000_inteligencia_criativos.sql)"), { status: 409 });

    const fila = escolherParaLer(criativos, limite);
    let lidos = 0;
    const falhas: Array<{ nome: string; motivo: string }> = [];
    for (let i = 0; i < fila.length; i += PARALELO) {
      await Promise.all(fila.slice(i, i + PARALELO).map(async (c) => {
        try {
          const { leitura, modelo } = await lerCriativo(c);
          const { error } = await supabase.from("creative_readings").upsert({ ad_id: c.id, user_id: owner, ...leitura, modelo, erro: null, lido_em: new Date().toISOString() }, { onConflict: "ad_id" });
          if (error) throw new Error(error.message);
          lidos += 1;
        } catch (e) {
          console.error("[inteligencia/criativos] leitura", c.id, e);
          const motivo = e instanceof Error ? e.message : String(e);
          falhas.push({ nome: c.nome, motivo: motivo.replace(/sk-[A-Za-z0-9_-]+/g, "***").slice(0, 240) });
        }
      }));
    }
    const pendentes = criativos.filter((c) => !c.leitura).length - lidos;
    return NextResponse.json({ lidos, falhas, pendentes: Math.max(0, pendentes), total: criativos.length });
  } catch (error) {
    const parsed = apiError(error);
    return NextResponse.json({ error: parsed.message }, { status: parsed.status });
  }
}
