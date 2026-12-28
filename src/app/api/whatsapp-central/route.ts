import { NextRequest, NextResponse } from "next/server";
import { AUTOMACAO_COLUNAS, carregarConfig, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import { inicioDoDiaLocal } from "@/lib/whatsapp-central/rules";
import { baldesDaSerie, indiceDoBalde, lerPeriodo, limitesUtc } from "@/lib/whatsapp-central/periodo";

export const dynamic = "force-dynamic";

const ENVIADAS = ["simulada", "enviada", "entregue", "lida"];

/**
 * Visão geral: números do período (?de=AAAA-MM-DD&ate=AAAA-MM-DD, dias de Fortaleza;
 * padrão: últimos 7 dias), fila agora e automações.
 */
export async function GET(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const agora = new Date();
  const { periodo } = lerPeriodo(req.nextUrl.searchParams.get("de"), req.nextUrl.searchParams.get("ate"), agora);
  const { inicio, fim } = limitesUtc(periodo);
  const desde = inicio.toISOString();
  const ate = fim.toISOString();
  const msgs = () => db.from("wa_mensagens").select("id", { count: "exact", head: true }).eq("owner_id", ownerId);
  const saida = () => msgs().eq("direcao", "saida");
  try {
    const [config, enviadas, entregues, lidas, falhas, fila, aguardando, hoje, respostas, aguardamVoce, pararam, automacoes, modelosAnalise, proximas] = await Promise.all([
      carregarConfig(db, ownerId),
      saida().in("status", ENVIADAS).gte("enviada_em", desde).lt("enviada_em", ate),
      saida().in("status", ["entregue", "lida"]).gte("enviada_em", desde).lt("enviada_em", ate),
      saida().eq("status", "lida").gte("enviada_em", desde).lt("enviada_em", ate),
      saida().eq("status", "falhou").gte("created_at", desde).lt("created_at", ate),
      msgs().in("status", ["fila", "processando"]),
      msgs().eq("status", "aguardando_aprovacao"),
      saida().in("status", ENVIADAS).gte("enviada_em", inicioDoDiaLocal(agora).toISOString()),
      db.from("wa_mensagens").select("contato_id").eq("owner_id", ownerId).eq("direcao", "entrada").gte("created_at", desde).lt("created_at", ate).limit(20000),
      db.from("wa_contatos").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).gt("nao_lidas", 0),
      db.from("wa_contatos").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).gte("opt_out_at", desde).lt("opt_out_at", ate),
      db.from("wa_automacoes").select(AUTOMACAO_COLUNAS).eq("owner_id", ownerId).order("updated_at", { ascending: false }),
      db.from("wa_modelos").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).eq("status", "em_analise"),
      db.from("wa_mensagens").select("id, origem, corpo, agendada_para, status, wa_contatos(nome)").eq("owner_id", ownerId).in("status", ["fila", "aguardando_aprovacao"]).order("agendada_para").limit(6),
    ]);
    // Custo do período: mensagens entregues que a Meta marcou como cobráveis, pelos preços informados pela conta.
    const { data: cobradas } = await db.from("wa_mensagens").select("cobranca_categoria").eq("owner_id", ownerId).eq("direcao", "saida").eq("cobravel", true).gte("entregue_em", desde).lt("entregue_em", ate).limit(50000);
    const porCategoria = { marketing: 0, utilidade: 0, servico: 0 };
    for (const m of cobradas ?? []) {
      const c = String(m.cobranca_categoria ?? "").toLowerCase();
      if (c === "marketing" || c === "marketing_lite") porCategoria.marketing++;
      else if (c === "utility") porCategoria.utilidade++;
      else if (c === "service") porCategoria.servico++;
    }
    const precos = { marketing: config.preco_marketing, utilidade: config.preco_utilidade, servico: config.preco_servico };
    const semPreco = (Object.keys(porCategoria) as (keyof typeof porCategoria)[]).some((k) => porCategoria[k] > 0 && precos[k] == null);
    const total = (Object.keys(porCategoria) as (keyof typeof porCategoria)[]).reduce((t, k) => t + porCategoria[k] * (precos[k] ?? 0), 0);
    // Série do período (dia de Fortaleza; acima de 62 dias, por semana): mensagens que saíram e leads que escreveram.
    const { baldes: serie, passo } = baldesDaSerie(periodo);
    const [{ data: saidas }, { data: entradas }] = await Promise.all([
      db.from("wa_mensagens").select("enviada_em").eq("owner_id", ownerId).eq("direcao", "saida").in("status", ENVIADAS).gte("enviada_em", desde).lt("enviada_em", ate).limit(50000),
      db.from("wa_mensagens").select("created_at, contato_id").eq("owner_id", ownerId).eq("direcao", "entrada").gte("created_at", desde).lt("created_at", ate).limit(50000),
    ]);
    for (const m of saidas ?? []) {
      const i = indiceDoBalde(m.enviada_em as string | null, periodo, passo);
      if (serie[i]) serie[i].enviadas++;
    }
    const quemRespondeu = new Set<string>();
    for (const m of entradas ?? []) {
      const i = indiceDoBalde(m.created_at as string | null, periodo, passo);
      const chave = `${i}:${m.contato_id}`;
      if (serie[i] && !quemRespondeu.has(chave)) {
        quemRespondeu.add(chave);
        serie[i].responderam++;
      }
    }
    const primeiroErro = [enviadas, entregues, lidas, falhas, fila, aguardando, hoje].find((r) => r.error)?.error ?? respostas.error ?? automacoes.error;
    if (primeiroErro) return erro(primeiroErro.message);
    return NextResponse.json({
      config,
      numeros: {
        enviadas: enviadas.count ?? 0,
        entregues: entregues.count ?? 0,
        lidas: lidas.count ?? 0,
        falhas: falhas.count ?? 0,
        responderam: new Set((respostas.data ?? []).map((r) => r.contato_id)).size,
        aguardam_voce: aguardamVoce.count ?? 0,
        pediram_para_parar: pararam.count ?? 0,
        enviadas_hoje: hoje.count ?? 0,
      },
      fila: { na_fila: fila.count ?? 0, aguardando_aprovacao: aguardando.count ?? 0, modelos_em_analise: modelosAnalise.count ?? 0, proximas: proximas.data ?? [] },
      custo: { ...porCategoria, total: Math.round(total * 100) / 100, incompleto: semPreco },
      serie,
      periodo: { ...periodo, passo },
      automacoes: (automacoes.data ?? []).map((a) => ({ id: a.id, nome: a.nome, status: a.status, gatilho_tipo: a.gatilho_tipo })),
    });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar");
  }
}
