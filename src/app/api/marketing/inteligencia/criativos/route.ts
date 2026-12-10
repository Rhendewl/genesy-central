import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { apiError, getMarketingServerContext } from "@/lib/marketing/server";
import { canAccess } from "@/lib/module-permissions";
import { todayInFortaleza } from "@/lib/crm/sale";
import { escolherParaLer, type CriativoResumo } from "@/lib/inteligencia/criativos";
import { carregarCriativos } from "@/lib/inteligencia/criativos-dados";
import { baixarArte, erroDeConta, iaCriativosDisponivel, lerComIa, lerSemIa } from "@/lib/inteligencia/criativos-ia";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

const PARALELO = 3;
/** Depois de um erro de conta da IA (sem crédito, chave inválida), lê sem IA por este tempo. */
const PAUSA_IA_MS = 15 * 60 * 1000;
let iaPausadaAte = 0;
let motivoPausa = "";

function diasAtras(hoje: string, dias: number) {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/sk-[A-Za-z0-9_-]+/g, "***").slice(0, 240);

/**
 * Lê os próximos criativos ainda sem leitura (os que mais trazem resultado
 * primeiro). Usa a IA quando ela está disponível e, se ela falhar, o OCR com
 * regras. Com a IA de volta, também refaz com IA as leituras feitas sem ela.
 * Cada chamada lê um lote pequeno; a tela chama de novo enquanto houver pendentes.
 */
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  try {
    const context = await getMarketingServerContext(supabase);
    if (!canAccess(context.permissions, "marketing.inteligencia", context.isAdmin)) {
      throw Object.assign(new Error("Sem acesso à Inteligência Imobiliária"), { status: 403 });
    }
    const body = await req.json().catch(() => ({})) as { dias?: number; limite?: number };
    const dias = Math.min(90, Math.max(7, Number(body.dias) || 30));
    const limite = Math.min(9, Math.max(1, Number(body.limite) || 6));
    const hoje = todayInFortaleza();
    const owner = context.organizationId;

    const { criativos, migracaoPendente } = await carregarCriativos(supabase, owner, diasAtras(hoje, dias - 1), hoje);
    if (migracaoPendente) throw Object.assign(new Error("O banco ainda não tem a tabela de leituras de criativos (migration 20261211120000_inteligencia_criativos.sql)"), { status: 409 });

    let usarIa = iaCriativosDisponivel() && Date.now() >= iaPausadaAte;
    const fila = escolherParaLer(criativos, limite, usarIa);
    let lidos = 0, lidosIa = 0, lidosLocal = 0, lidosNovos = 0;
    const falhas: Array<{ nome: string; motivo: string }> = [];

    const gravar = async (c: CriativoResumo, r: Awaited<ReturnType<typeof lerSemIa>>) => {
      const { metodo: _metodo, desatualizada: _desatualizada, ...leitura } = r.leitura;
      const { error } = await supabase.from("creative_readings").upsert({ ad_id: c.id, user_id: owner, ...leitura, modelo: r.modelo, erro: null, lido_em: new Date().toISOString() }, { onConflict: "ad_id" });
      if (error) throw new Error(error.message);
    };

    for (let i = 0; i < fila.length; i += PARALELO) {
      await Promise.all(fila.slice(i, i + PARALELO).map(async (c) => {
        // melhoria: já tem leitura local atual e só a IA pode melhorar; desatualizada é refeita de qualquer jeito
        const melhoria = Boolean(c.leitura && !c.leitura.desatualizada);
        try {
          const arte = await baixarArte(c.thumbnail);
          if (usarIa) {
            try {
              await gravar(c, await lerComIa(c, arte));
              lidos += 1; lidosIa += 1;
              if (!c.leitura || c.leitura.desatualizada) lidosNovos += 1;
              return;
            } catch (e) {
              console.error("[inteligencia/criativos] IA", c.id, e);
              if (erroDeConta(e)) {
                usarIa = false;
                iaPausadaAte = Date.now() + PAUSA_IA_MS;
                motivoPausa = mensagem(e);
              }
              if (melhoria) return; // já tem leitura local; tenta melhorar outra hora
            }
          }
          if (melhoria) return;
          await gravar(c, await lerSemIa(c, arte));
          lidos += 1; lidosLocal += 1; lidosNovos += 1;
        } catch (e) {
          console.error("[inteligencia/criativos] leitura", c.id, e);
          falhas.push({ nome: c.nome, motivo: mensagem(e) });
        }
      }));
    }
    const pendentes = criativos.filter((c) => !c.leitura || c.leitura.desatualizada).length - lidosNovos;
    return NextResponse.json({
      lidos, lidosIa, lidosLocal, falhas,
      pendentes: Math.max(0, pendentes),
      total: criativos.length,
      ia: iaCriativosDisponivel() ? (Date.now() < iaPausadaAte ? { estado: "pausada", motivo: motivoPausa } : { estado: "ativa" }) : { estado: "sem_chave" },
    });
  } catch (error) {
    const parsed = apiError(error);
    return NextResponse.json({ error: parsed.message }, { status: parsed.status });
  }
}
