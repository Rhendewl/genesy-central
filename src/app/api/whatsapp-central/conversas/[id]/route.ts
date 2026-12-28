import { NextRequest, NextResponse } from "next/server";
import { registrarEntrada, runFila } from "@/lib/whatsapp-central/engine";
import { MAX_CORPO, janelaAberta, normalizarMidia, renderizar } from "@/lib/whatsapp-central/rules";
import { PERFIL_ROTULO } from "@/lib/whatsapp-central/types";
import { CONTATO_COLUNAS, MENSAGEM_COLUNAS, MODELO_COLUNAS, carregarConfig, erro, requireWaAdmin, type ContatoLinha } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

async function contatoDoDono(db: Parameters<typeof carregarConfig>[0], ownerId: string, id: string) {
  const { data } = await db.from("wa_contatos").select(CONTATO_COLUNAS).eq("id", id).eq("owner_id", ownerId).maybeSingle();
  return data as ContatoLinha | null;
}

/** A conversa, o lead no CRM e o que pode ser enviado agora. Abrir marca como lida. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const contato = await contatoDoDono(db, ownerId, params.id);
  if (!contato) return erro("Conversa não encontrada", 404);
  const [mensagens, modelos, lead, config] = await Promise.all([
    db.from("wa_mensagens").select(MENSAGEM_COLUNAS).eq("contato_id", contato.id).order("created_at", { ascending: false }).limit(200),
    db.from("wa_modelos").select(MODELO_COLUNAS).eq("owner_id", ownerId).eq("status", "aprovado").order("nome").limit(100),
    contato.lead_id
      ? db.from("leads").select("id, name, perfil, source, pipeline_id, stage_id, assigned_to").eq("id", contato.lead_id).maybeSingle()
      : Promise.resolve({ data: null }),
    carregarConfig(db, ownerId),
  ]);
  if (contato.nao_lidas > 0) await db.from("wa_contatos").update({ nao_lidas: 0 }).eq("id", contato.id);
  const l = lead.data as Record<string, unknown> | null;
  // Consultas separadas (sem embed): não dependem de como as chaves do CRM estão declaradas.
  const [pipeline, etapa, perfil] = await Promise.all([
    l?.pipeline_id ? db.from("crm_pipelines").select("name").eq("id", l.pipeline_id).maybeSingle() : Promise.resolve({ data: null }),
    l?.stage_id ? db.from("crm_stages").select("name").eq("id", l.stage_id).maybeSingle() : Promise.resolve({ data: null }),
    l?.assigned_to ? db.from("user_profiles").select("full_name").eq("id", l.assigned_to).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return NextResponse.json({
    contato: { ...contato, nao_lidas: 0 },
    // Arquivo que o lead mandou: fica na Meta e abre por uma rota nossa.
    mensagens: ((mensagens.data ?? []) as unknown as (Record<string, unknown> & { id: string })[]).reverse().map(({ midia_provedor_id, ...m }) => (midia_provedor_id && !m.midia_url ? { ...m, midia_url: `/api/whatsapp-central/midia/${m.id}` } : m)),
    modelos: modelos.data ?? [],
    modo: config.modo,
    lead: l
      ? {
          id: l.id,
          nome: l.name,
          perfil: l.perfil,
          origem: l.source,
          pipeline_id: l.pipeline_id,
          pipeline: (pipeline.data?.name as string | undefined) ?? null,
          etapa: (etapa.data?.name as string | undefined) ?? null,
          responsavel: (perfil.data?.full_name as string | undefined) ?? null,
        }
      : null,
  });
}

/** Mensagem escrita por uma pessoa, ou (só na simulação) uma resposta do lead para testar. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId, userId } = auth;
  const contato = await contatoDoDono(db, ownerId, params.id);
  if (!contato) return erro("Conversa não encontrada", 404);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);

  if (typeof body.simular_resposta === "string") {
    const config = await carregarConfig(db, ownerId);
    if (config.modo !== "simulacao") return erro("Só disponível no modo simulação", 400);
    const texto = body.simular_resposta.trim();
    if (!texto) return erro("Escreva a resposta do lead", 400);
    const r = await registrarEntrada(db, ownerId, { phone: contato.phone, texto, nome: contato.nome });
    return NextResponse.json({ ok: true, parou: r.parou });
  }

  if (contato.opt_out_at) return erro("Este contato pediu para parar de receber mensagens", 400);
  let corpo = String(body.corpo ?? "").slice(0, MAX_CORPO);
  let midia = normalizarMidia(body);
  let modeloId: string | null = null;
  if (body.modelo_id) {
    const { data: modelo } = await db.from("wa_modelos").select(MODELO_COLUNAS).eq("id", String(body.modelo_id)).eq("owner_id", ownerId).eq("status", "aprovado").maybeSingle();
    if (!modelo) return erro("Modelo não encontrado ou ainda não aprovado", 400);
    if (!modelo.resposta_rapida) modeloId = String(modelo.id);
    if (!corpo.trim()) {
      corpo = String(modelo.corpo ?? "");
      midia = normalizarMidia(modelo as Record<string, unknown>);
    }
  }
  if (!corpo.trim() && !midia.midia_url) return erro("Escreva a mensagem ou anexe um arquivo", 400);
  const agora = new Date();
  if (!janelaAberta(contato.last_inbound_at, agora) && !modeloId) {
    return erro("A janela de 24h está fechada: fora dela só é possível enviar um modelo aprovado pela Meta", 400);
  }
  // {primeiro_nome}, {nome} e {perfil} valem também na resposta escrita à mão. O nome do CRM
  // tem prioridade; sem lead, vale o nome do perfil de WhatsApp do contato.
  const { data: lead } = contato.lead_id ? await db.from("leads").select("name, perfil").eq("id", contato.lead_id).eq("user_id", ownerId).maybeSingle() : { data: null };
  const variaveis = { nome: (lead?.name as string | null | undefined) || contato.nome || "", perfil: lead?.perfil ? PERFIL_ROTULO[String(lead.perfil)] ?? "" : "" };
  corpo = renderizar(corpo, variaveis);
  if (!corpo && !midia.midia_url) return erro("A mensagem ficou vazia depois de preencher as variáveis", 400);
  const { data, error } = await db
    .from("wa_mensagens")
    .insert({ owner_id: ownerId, contato_id: contato.id, lead_id: contato.lead_id, direcao: "saida", origem: "manual", modelo_id: modeloId, corpo, variaveis, ...midia, status: "fila", agendada_para: agora.toISOString(), criado_por: userId })
    .select(MENSAGEM_COLUNAS)
    .single();
  if (error) return erro(error.message);
  // Sai na hora, sem esperar o minuto da fila. Se falhar aqui, a fila tenta de novo sozinha.
  try {
    await runFila(db, { apenasId: String((data as { id: string }).id) });
    const { data: atual } = await db.from("wa_mensagens").select(MENSAGEM_COLUNAS).eq("id", String((data as { id: string }).id)).maybeSingle();
    if (atual) return NextResponse.json({ mensagem: atual });
  } catch (e) {
    console.error("[whatsapp-central/conversas] envio imediato", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ mensagem: data });
}

/** Assumir (pausa as automações para o contato), devolver ao automático, parar e reativar. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId, userId } = auth;
  const contato = await contatoDoDono(db, ownerId, params.id);
  if (!contato) return erro("Contato não encontrado", 404);
  const body = (await req.json().catch(() => null)) as { acao?: string } | null;
  const agora = new Date().toISOString();
  let aviso: string | null = null;
  let mudanca: Record<string, unknown>;
  switch (body?.acao) {
    case "assumir": {
      mudanca = { assumido_por: userId, assumido_em: agora, ia_pendente_desde: null };
      const { data: execs } = await db.from("wa_execucoes").update({ status: "parada" }).eq("contato_id", contato.id).eq("status", "ativa").select("id");
      const ids = (execs ?? []).map((e) => String(e.id));
      if (ids.length) await db.from("wa_mensagens").update({ status: "cancelada", motivo: "Atendimento assumido por uma pessoa" }).in("execucao_id", ids).in("status", ["fila", "aguardando_aprovacao"]);
      break;
    }
    case "devolver":
      // Volta para a IA também (ela só fala se o lead ainda estiver numa etapa dela).
      mudanca = { assumido_por: null, assumido_em: null, ...(contato.ia_estado === "transferida" ? { ia_estado: "ativa", ia_transferida_em: null } : {}) };
      break;
    case "parar":
      mudanca = { opt_out_at: agora, opt_out_motivo: "Marcado manualmente no painel" };
      await db.from("wa_mensagens").update({ status: "cancelada", motivo: "Pediu para parar de receber" }).eq("contato_id", contato.id).in("status", ["fila", "aguardando_aprovacao"]);
      await db.from("wa_execucoes").update({ status: "parada" }).eq("contato_id", contato.id).eq("status", "ativa");
      break;
    case "reativar":
      mudanca = { opt_out_at: null, opt_out_motivo: null };
      break;
    case "pagamento_confirmar":
    case "pagamento_recusar": {
      // Uma pessoa conferiu o comprovante. A IA volta à conversa para avisar o lead (e marcar o horário, se confirmou).
      if (!contato.ia_produto_id || !contato.ia_pagamento || contato.ia_pagamento === "confirmado") return erro("Esta conversa não tem pagamento para conferir", 400);
      const confirmou = body.acao === "pagamento_confirmar";
      const { data: ia } = await db.from("wa_ia_config").select("ativa").eq("owner_id", ownerId).maybeSingle();
      const comIa = Boolean(ia?.ativa) && !contato.assumido_por && contato.ia_estado !== "transferida" && janelaAberta(contato.last_inbound_at, new Date());
      mudanca = { ia_pagamento: confirmou ? "confirmado" : "nao_localizado", ...(comIa ? { ia_pendente_desde: agora } : {}) };
      if (contato.lead_id) {
        const [{ data: produto }, { data: perfil }] = await Promise.all([
          db.from("wa_ia_produtos").select("nome").eq("id", contato.ia_produto_id).maybeSingle(),
          db.from("user_profiles").select("full_name").eq("auth_user_id", userId).maybeSingle(),
        ]);
        await db.from("crm_lead_notes").insert({ lead_id: contato.lead_id, owner_id: ownerId, author_name: String(perfil?.full_name ?? "Equipe"), body: confirmou ? `Pagamento de ${produto?.nome ?? "produto"} confirmado.` : `Pagamento de ${produto?.nome ?? "produto"} não localizado: pedido novo comprovante ao lead.` });
      }
      aviso = comIa ? null : confirmou ? "Pagamento confirmado. A IA não está nesta conversa (desligada, assumida por uma pessoa ou fora da janela de 24h): combine o horário com o lead." : "Marcado como não localizado. A IA não está nesta conversa: avise o lead você.";
      break;
    }
    default:
      return erro("Ação desconhecida", 400);
  }
  const { data, error } = await db.from("wa_contatos").update(mudanca).eq("id", contato.id).select(CONTATO_COLUNAS).single();
  if (error) return erro(error.message);
  return NextResponse.json({ contato: data, aviso });
}
