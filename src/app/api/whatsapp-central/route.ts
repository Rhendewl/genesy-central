import { NextResponse } from "next/server";
import { AUTOMACAO_COLUNAS, carregarConfig, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import { inicioDoDiaLocal } from "@/lib/whatsapp-central/rules";

export const dynamic = "force-dynamic";

const ENVIADAS = ["simulada", "enviada", "entregue", "lida"];

/** Visão geral: números dos últimos 7 dias, fila agora e automações. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const agora = new Date();
  const desde = new Date(agora.getTime() - 7 * 86_400_000).toISOString();
  const msgs = () => db.from("wa_mensagens").select("id", { count: "exact", head: true }).eq("owner_id", ownerId);
  const saida = () => msgs().eq("direcao", "saida");
  try {
    const [config, enviadas, entregues, lidas, falhas, fila, aguardando, hoje, respostas, aguardamVoce, pararam, automacoes, modelosAnalise, proximas] = await Promise.all([
      carregarConfig(db, ownerId),
      saida().in("status", ENVIADAS).gte("enviada_em", desde),
      saida().in("status", ["entregue", "lida"]).gte("enviada_em", desde),
      saida().eq("status", "lida").gte("enviada_em", desde),
      saida().eq("status", "falhou").gte("created_at", desde),
      msgs().in("status", ["fila", "processando"]),
      msgs().eq("status", "aguardando_aprovacao"),
      saida().in("status", ENVIADAS).gte("enviada_em", inicioDoDiaLocal(agora).toISOString()),
      db.from("wa_mensagens").select("contato_id").eq("owner_id", ownerId).eq("direcao", "entrada").gte("created_at", desde).limit(20000),
      db.from("wa_contatos").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).gt("nao_lidas", 0),
      db.from("wa_contatos").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).gte("opt_out_at", desde),
      db.from("wa_automacoes").select(AUTOMACAO_COLUNAS).eq("owner_id", ownerId).order("updated_at", { ascending: false }),
      db.from("wa_modelos").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).eq("status", "em_analise"),
      db.from("wa_mensagens").select("id, origem, corpo, agendada_para, status, wa_contatos(nome)").eq("owner_id", ownerId).in("status", ["fila", "aguardando_aprovacao"]).order("agendada_para").limit(6),
    ]);
    // Custo do mês: mensagens entregues que a Meta marcou como cobráveis, pelos preços informados pela conta.
    const l = new Date(agora.getTime() - 3 * 3600_000);
    const inicioDoMes = new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), 1, 3)).toISOString();
    const { data: cobradas } = await db.from("wa_mensagens").select("cobranca_categoria").eq("owner_id", ownerId).eq("direcao", "saida").eq("cobravel", true).gte("entregue_em", inicioDoMes).limit(50000);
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
    // Série dos últimos 14 dias (dia de Fortaleza): mensagens que saíram e leads que escreveram.
    const DIAS = 14;
    const inicioSerie = new Date(inicioDoDiaLocal(agora).getTime() - (DIAS - 1) * 86_400_000);
    const [{ data: saidas }, { data: entradas }] = await Promise.all([
      db.from("wa_mensagens").select("enviada_em").eq("owner_id", ownerId).eq("direcao", "saida").in("status", ENVIADAS).gte("enviada_em", inicioSerie.toISOString()).limit(50000),
      db.from("wa_mensagens").select("created_at, contato_id").eq("owner_id", ownerId).eq("direcao", "entrada").gte("created_at", inicioSerie.toISOString()).limit(50000),
    ]);
    const indiceDoDia = (iso: string | null) => (iso ? Math.floor((new Date(iso).getTime() - inicioSerie.getTime()) / 86_400_000) : -1);
    const serie = Array.from({ length: DIAS }, (_, i) => ({ dia: new Date(inicioSerie.getTime() + i * 86_400_000 + 12 * 3600_000).toISOString().slice(0, 10), enviadas: 0, responderam: 0 }));
    for (const m of saidas ?? []) {
      const i = indiceDoDia(m.enviada_em as string | null);
      if (serie[i]) serie[i].enviadas++;
    }
    const quemRespondeu = new Set<string>();
    for (const m of entradas ?? []) {
      const i = indiceDoDia(m.created_at as string | null);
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
      automacoes: (automacoes.data ?? []).map((a) => ({ id: a.id, nome: a.nome, status: a.status, gatilho_tipo: a.gatilho_tipo })),
    });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar");
  }
}
