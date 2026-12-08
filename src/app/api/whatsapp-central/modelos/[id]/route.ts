import { NextRequest, NextResponse } from "next/server";
import { submeterModelo } from "@/lib/whatsapp-central/engine";
import { apagarModelo } from "@/lib/whatsapp-central/meta";
import { MAX_CORPO, normalizarMidia } from "@/lib/whatsapp-central/rules";
import { MODELO_COLUNAS, carregarConexao, carregarConfig, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

/** Editar o texto de um modelo o devolve para rascunho: a Meta aprova o texto exato. */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  const { data: atual } = await db.from("wa_modelos").select(MODELO_COLUNAS).eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!atual) return erro("Modelo não encontrado", 404);
  const nome = String(body.nome ?? "").trim().slice(0, 120);
  const corpo = String(body.corpo ?? "").slice(0, MAX_CORPO);
  const midia = normalizarMidia(body);
  if (!nome) return erro("Dê um nome ao modelo", 400);
  if (!corpo.trim() && !midia.midia_url) return erro("Escreva a mensagem ou anexe um arquivo", 400);
  const mudou = corpo !== atual.corpo || midia.midia_url !== atual.midia_url;
  const { data, error } = await db
    .from("wa_modelos")
    .update({
      nome,
      categoria: body.categoria === "utilidade" ? "utilidade" : "marketing",
      corpo,
      ...midia,
      ...(atual.resposta_rapida ? { grupo: String(body.grupo ?? "").trim().slice(0, 40) || null } : {}),
      ...(mudou && !atual.resposta_rapida ? { status: "rascunho", motivo_recusa: null } : {}),
    })
    .eq("id", params.id)
    .select(MODELO_COLUNAS)
    .single();
  if (error) return erro(error.message);
  return NextResponse.json({ modelo: data });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { acao?: string; motivo?: string } | null;
  const { data: atual } = await db.from("wa_modelos").select("id, status, resposta_rapida").eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!atual) return erro("Modelo não encontrado", 404);
  if (atual.resposta_rapida) return erro("Respostas rápidas não passam por aprovação", 400);
  let mudanca: Record<string, unknown>;
  if (body?.acao === "enviar_analise") {
    mudanca = { status: "em_analise", motivo_recusa: null };
  } else if (body?.acao === "aprovar_simulacao" || body?.acao === "recusar_simulacao") {
    // Na fase 1 não há Meta do outro lado: a decisão é simulada pelo painel, para
    // testar o caminho completo. Com a API conectada, quem decide é o webhook.
    const config = await carregarConfig(db, ownerId);
    if (config.modo !== "simulacao") return erro("Com a API oficial conectada, a aprovação vem da Meta", 400);
    mudanca = body.acao === "aprovar_simulacao" ? { status: "aprovado", motivo_recusa: null } : { status: "recusado", motivo_recusa: String(body.motivo ?? "Recusado na simulação").slice(0, 200) };
  } else {
    return erro("Ação desconhecida", 400);
  }
  const { error } = await db.from("wa_modelos").update(mudanca).eq("id", params.id);
  if (error) return erro(error.message);
  // Com a API conectada, "enviar para análise" manda o modelo para a Meta de verdade.
  const envio = body.acao === "enviar_analise" ? await submeterModelo(db, ownerId, params.id) : { enviado: false as const, erro: undefined };
  const { data } = await db.from("wa_modelos").select(MODELO_COLUNAS).eq("id", params.id).single();
  if (envio.erro) return NextResponse.json({ modelo: data, aviso: envio.erro });
  if (mudanca.status === "aprovado") {
    // As mensagens que esperavam este modelo voltam para a frente da fila.
    await db.from("wa_mensagens").update({ status: "fila", agendada_para: new Date().toISOString(), motivo: null }).eq("modelo_id", params.id).eq("status", "aguardando_aprovacao");
  }
  return NextResponse.json({ modelo: data });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { count } = await db.from("wa_mensagens").select("id", { count: "exact", head: true }).eq("modelo_id", params.id).in("status", ["fila", "aguardando_aprovacao", "processando"]);
  if ((count ?? 0) > 0) return erro("Há mensagens na fila usando este modelo. Cancele o disparo ou pause a automação antes.", 400);
  const { data: modelo } = await db.from("wa_modelos").select("provedor_nome").eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (modelo?.provedor_nome) {
    const { config, conexao } = await carregarConexao(db, ownerId);
    if (config.modo === "ativo" && conexao) await apagarModelo(conexao, String(modelo.provedor_nome)).catch(() => undefined);
  }
  const { error } = await db.from("wa_modelos").delete().eq("id", params.id).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
