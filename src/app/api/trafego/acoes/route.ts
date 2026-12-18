export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { decryptToken } from "@/lib/crypto";
import { MetaApiError, getMetaObjectState, updateMetaObject, mapCampaignStatus } from "@/lib/meta-api";
import { NOME_DO_NIVEL, TABELA_DO_NIVEL, camposParaMeta, situacao, traduzirErroDaMeta, type AcaoTrafego, type NivelAcao, type TipoOrcamento } from "@/lib/trafego-acoes";

const erro = (mensagem: string, status: number) => NextResponse.json({ error: mensagem }, { status });
const reais = (centavos?: string) => (centavos && Number(centavos) > 0 ? Number(centavos) / 100 : 0);

// POST /api/trafego/acoes
// Body: { platformAccountId, nivel, id, acao, valor?, tipo? }
// Pausa, ativa ou muda o orçamento de uma campanha, conjunto ou anúncio na Meta.
// Só o dono da conta conectada. Confere na Meta o que ficou e registra a mudança.
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { platformAccountId?: string; nivel?: NivelAcao; id?: string; acao?: AcaoTrafego; valor?: number; tipo?: TipoOrcamento } | null;
  if (!body?.platformAccountId || !body.id || !body.nivel || !(body.nivel in TABELA_DO_NIVEL) || !body.acao) return erro("Pedido incompleto", 400);
  const { nivel, acao } = body;
  const pedido = camposParaMeta({ nivel, acao, valor: body.valor, tipo: body.tipo });
  if ("erro" in pedido) return erro(pedido.erro, 400);

  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return erro("Não autenticado", 401);

  const { data: conta } = await supabase.from("ad_platform_accounts").select("id, account_id").eq("id", body.platformAccountId).eq("user_id", user.id).maybeSingle();
  if (!conta) return erro("Conta não encontrada", 404);

  const tabela = TABELA_DO_NIVEL[nivel];
  const { data: item } = await supabase.from(tabela).select("id, name, external_id").eq("id", body.id).eq("platform_account_id", conta.id).maybeSingle();
  if (!item?.external_id) return erro(`Não encontrei ${nivel === "campanha" ? "esta campanha" : nivel === "conjunto" ? "este conjunto" : "este anúncio"} nesta conta. Sincronize e tente de novo.`, 404);
  const externalId = String(item.external_id);

  const { data: tokenRow } = await supabase.from("meta_tokens").select("encrypted_token, token_expires_at").eq("platform_account_id", conta.id).eq("user_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (!tokenRow?.encrypted_token) return erro("A conta está sem conexão com a Meta. Reconecte em Integrações.", 400);
  if (tokenRow.token_expires_at && new Date(String(tokenRow.token_expires_at)) < new Date()) return erro("A conexão com a Meta venceu. Reconecte a conta em Integrações.", 401);
  const token = decryptToken(String(tokenRow.encrypted_token));
  const comOrcamento = nivel !== "anuncio";

  try {
    // Lê na Meta antes de mudar: o que está guardado aqui pode estar velho.
    const antes = await getMetaObjectState(externalId, token, comOrcamento);
    const sit = situacao(antes.status);
    if (acao !== "orcamento" && sit === "encerrado") return erro(`Na Meta, ${NOME_DO_NIVEL[nivel] === "campanha" ? "esta campanha está encerrada" : `este ${NOME_DO_NIVEL[nivel]} está encerrado`}. Não dá para pausar nem ativar por aqui.`, 409);
    if (acao === "orcamento") {
      const campo = body.tipo === "dia" ? "daily_budget" : "lifetime_budget";
      if (!reais(antes[campo])) {
        const outro = reais(antes[campo === "daily_budget" ? "lifetime_budget" : "daily_budget"]);
        return erro(outro ? `Na Meta, o orçamento deste item é ${body.tipo === "dia" ? "total, não diário" : "diário, não total"}. Sincronize a conta e tente de novo.` : `Na Meta, este item não tem orçamento próprio: ele é definido ${nivel === "campanha" ? "nos conjuntos" : "na campanha"}.`, 409);
      }
    }

    await updateMetaObject(externalId, token, pedido.campos);
    const depois = await getMetaObjectState(externalId, token, comOrcamento);

    // Guarda aqui o que a Meta confirmou, no formato de cada tabela.
    const atualizacao: Record<string, unknown> =
      nivel === "campanha"
        ? { status: mapCampaignStatus(depois.status ?? ""), daily_budget: reais(depois.daily_budget), total_budget: reais(depois.lifetime_budget) }
        : nivel === "conjunto"
          ? { status: depois.status ?? null, effective_status: depois.effective_status ?? null, daily_budget: reais(depois.daily_budget) || null, lifetime_budget: reais(depois.lifetime_budget) || null }
          : { status: depois.status ?? null, effective_status: depois.effective_status ?? null };
    const { error: erroLocal } = await supabase.from(tabela).update(atualizacao).eq("id", item.id);
    if (erroLocal) console.error("[trafego/acoes] atualização local:", erroLocal.message);

    const resumo = (e: typeof antes) => ({ status: e.status ?? null, effective_status: e.effective_status ?? null, ...(comOrcamento ? { orcamento_dia: reais(e.daily_budget), orcamento_total: reais(e.lifetime_budget) } : {}) });
    const { error: erroLog } = await supabase.from("trafego_acoes").insert({ user_id: user.id, platform_account_id: conta.id, nivel, item_id: item.id, external_id: externalId, nome: String(item.name ?? ""), acao, antes: resumo(antes), depois: resumo(depois) });
    if (erroLog) console.error("[trafego/acoes] registro:", erroLog.message);

    return NextResponse.json({ ok: true, status: depois.status ?? null, effective_status: depois.effective_status ?? null, orcamento_dia: reais(depois.daily_budget), orcamento_total: reais(depois.lifetime_budget) });
  } catch (e) {
    if (e instanceof MetaApiError) return erro(traduzirErroDaMeta(e.message, e.code), e.code === 190 ? 401 : 502);
    console.error("[trafego/acoes]", e);
    return erro("Não foi possível falar com a Meta agora. Tente de novo em instantes.", 502);
  }
}
