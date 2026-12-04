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
      automacoes: (automacoes.data ?? []).map((a) => ({ id: a.id, nome: a.nome, status: a.status, gatilho_tipo: a.gatilho_tipo })),
    });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar");
  }
}
