import { NextRequest, NextResponse } from "next/server";
import { enfileirarDisparo, submeterModelo } from "@/lib/whatsapp-central/engine";
import { problemasDoModelo } from "@/lib/whatsapp-central/meta";
import { MAX_CORPO, filtrosVazios, normalizarAcoesDoDisparo, normalizarFiltros, normalizarMidia } from "@/lib/whatsapp-central/rules";
import { DISPARO_COLUNAS, MODELO_COLUNAS, carregarConfig, erro, funilDe, montarPublico, requireWaAdmin, type LinhaFunil } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Disparos da conta, do mais novo ao mais antigo, com o funil de cada um. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { data, error } = await db.from("wa_disparos").select(DISPARO_COLUNAS).eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(100);
  if (error) return erro(error.message);
  const ids = (data ?? []).map((d) => String(d.id));
  const porDisparo = new Map<string, LinhaFunil[]>();
  if (ids.length) {
    const { data: mensagens } = await db.from("wa_mensagens").select("disparo_id, status, enviada_em, wa_contatos(last_inbound_at)").in("disparo_id", ids).limit(50000);
    for (const m of (mensagens ?? []) as unknown as (LinhaFunil & { disparo_id: string })[]) porDisparo.set(m.disparo_id, [...(porDisparo.get(m.disparo_id) ?? []), m]);
  }
  return NextResponse.json({ disparos: (data ?? []).map((d) => ({ ...d, funil: funilDe(porDisparo.get(String(d.id)) ?? []) })) });
}

/** Cria o disparo e coloca uma mensagem por destinatário na fila. */
export async function POST(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId, userId } = auth;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  const filtros = normalizarFiltros(body.filtros);
  if (filtrosVazios(filtros)) return erro("Escolha ao menos um filtro para definir quem recebe", 400);
  const nome = String(body.nome ?? "").trim().slice(0, 120) || `Disparo de ${new Date().toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" })}`;
  const ritmo = Math.min(600, Math.max(1, Math.round(Number(body.ritmo_por_minuto)) || 20));
  const agora = new Date();
  let inicio = agora;
  if (body.quando === "agendar") {
    const data = new Date(String(body.agendado_para ?? ""));
    if (!Number.isFinite(data.getTime())) return erro("Escolha o dia e a hora do disparo", 400);
    if (data.getTime() < agora.getTime() - 60_000) return erro("O horário escolhido já passou", 400);
    inicio = data;
  }

  // Objetivo do disparo: o produto que a IA vai vender a quem responder.
  let produtoId: string | null = null;
  if (typeof body.produto_id === "string" && body.produto_id) {
    const { data: produto } = await db.from("wa_ia_produtos").select("id").eq("id", body.produto_id).eq("owner_id", ownerId).eq("ativo", true).maybeSingle();
    if (!produto) return erro("O produto escolhido como objetivo não existe mais", 400);
    produtoId = String(produto.id);
  }

  // O que acontece no CRM depois que a mensagem de cada lead sai.
  const acoes = normalizarAcoesDoDisparo(body.acoes);
  if (acoes.mover_para_stage_id) {
    const { data: etapa } = await db.from("crm_stages").select("id, is_won, is_lost").eq("id", acoes.mover_para_stage_id).eq("user_id", ownerId).eq("is_active", true).maybeSingle();
    if (!etapa) return erro("A etapa de destino não existe mais. Escolha outra.", 400);
    if (etapa.is_won || etapa.is_lost) return erro("O disparo não move para etapas de venda ou de perda. Escolha outra etapa.", 400);
  }
  if (acoes.lembrete && new Date(acoes.lembrete.quando).getTime() <= inicio.getTime()) return erro("O lembrete precisa ser para depois do início do disparo", 400);

  let corpo = String(body.corpo ?? "").slice(0, MAX_CORPO);
  let midia = normalizarMidia(body);
  let modeloId: string | null = null;
  if (body.modo === "modelo") {
    const { data: modelo } = await db.from("wa_modelos").select(MODELO_COLUNAS).eq("id", String(body.modelo_id ?? "")).eq("owner_id", ownerId).maybeSingle();
    if (!modelo) return erro("Modelo não encontrado", 400);
    if (modelo.status === "recusado") return erro("Este modelo foi recusado pela Meta. Escolha outro ou escreva a mensagem.", 400);
    corpo = String(modelo.corpo ?? "");
    midia = normalizarMidia(modelo as Record<string, unknown>);
    modeloId = String(modelo.id);
  }
  if (!corpo.trim() && !midia.midia_url) return erro("Escreva a mensagem ou anexe um arquivo", 400);

  try {
    const publico = await montarPublico(db, ownerId, filtros, agora);
    if (!publico.destinatarios.length) return erro("Nenhum lead com WhatsApp válido neste filtro", 400);

    // Texto livre para quem está fora da janela de 24h precisa da aprovação da
    // Meta: o texto vira um modelo em análise, ligado às mensagens do disparo.
    if (!modeloId && publico.resumo.fora_da_janela > 0) {
      const ativo = (await carregarConfig(db, ownerId)).modo === "ativo";
      const problemas = ativo ? problemasDoModelo(corpo, Boolean(midia.midia_url)) : [];
      if (problemas.length) return erro(`${problemas[0]}. Este texto precisa virar um modelo porque ${publico.resumo.fora_da_janela} leads estão fora da janela de 24h.`, 400);
      const { data: novo, error: erroModelo } = await db
        .from("wa_modelos")
        .insert({ owner_id: ownerId, nome: `Disparo: ${nome}`.slice(0, 120), categoria: "marketing", corpo, ...midia, status: "em_analise", origem: "disparo" })
        .select("id")
        .single();
      if (erroModelo) return erro(erroModelo.message);
      modeloId = String(novo.id);
      const envio = await submeterModelo(db, ownerId, modeloId);
      if (envio.erro) {
        await db.from("wa_modelos").delete().eq("id", modeloId);
        return erro(`A Meta não aceitou o texto: ${envio.erro}`, 400);
      }
    }

    const { data: disparo, error } = await db
      .from("wa_disparos")
      .insert({ owner_id: ownerId, nome, filtros, modelo_id: modeloId, corpo, ...midia, status: "agendado", agendado_para: inicio.toISOString(), ritmo_por_minuto: ritmo, criado_por: userId, acoes, produto_id: produtoId })
      .select(DISPARO_COLUNAS)
      .single();
    if (error) return erro(error.message);
    const total = await enfileirarDisparo(db, ownerId, { id: String(disparo.id), corpo, modelo_id: modeloId, ritmo_por_minuto: ritmo, ...midia }, publico.destinatarios, publico.contatos, inicio, userId);
    await db.from("wa_disparos").update({ total }).eq("id", disparo.id);
    return NextResponse.json({ disparo: { ...disparo, total }, resumo: publico.resumo, modelo_em_analise: Boolean(modeloId && body.modo !== "modelo") });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Não foi possível criar o disparo");
  }
}
