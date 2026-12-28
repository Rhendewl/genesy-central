// Central do WhatsApp — atendimento por IA: chamada ao modelo, fila de respostas
// e o que acontece no CRM quando ela decide.

import Anthropic from "@anthropic-ai/sdk";
import { LeadScoreEngine } from "@/lib/crm/lead-score-engine";
import { LeadService } from "@/lib/crm/lead-service";
import { getPlatformEventBus } from "@/lib/event-bus/platform";
import { persistOperationalAlert } from "@/lib/notifications/operational-alert";
import {
  FERRAMENTA_RESPONDER, IA_MAX_DOCUMENTOS_CARACTERES, IA_MAX_HISTORICO, IA_MAX_OBSERVACOES, WA_IA_CONFIG_PADRAO, montarSistemaEmPartes, montarTranscricao, fichaEmLinhas, normalizarFicha, normalizarIaConfig, normalizarResposta, notaDaFicha,
  type ContextoDaIa, type DocumentoDaIa, type FalaDaConversa,
} from "./ia";
import { contextoDeReuniao, marcarReuniao, type ReuniaoMarcada } from "./agenda-server";
import { agendarLembretes } from "./lembretes-server";
import { aplicarPagamento, falaSemOLead, lerPagamento, mandouAnexo, normalizarProduto, pagamentoPronto, pendenciasDoProduto, type WaIaPagamento, type WaIaProduto } from "./produtos";
import { dentroDoHorario, janelaAberta, proximoHorario } from "./rules";
import { CONTATO_COLUNAS, linhaParaConfig, type ContatoLinha, type WaDb } from "./server";
import { WA_IA_FICHA_VAZIA, type WaIaConfig, type WaIaResposta } from "./types";

export const IA_MODELO = () => process.env.WHATSAPP_IA_MODEL || "claude-sonnet-5-5";
export const iaTemChave = () => Boolean(process.env.ANTHROPIC_API_KEY);
const IA_MAX_TENTATIVAS = 3;

export async function carregarIa(db: WaDb, ownerId: string): Promise<WaIaConfig> {
  const { data, error } = await db.from("wa_ia_config").select("*").eq("owner_id", ownerId).maybeSingle();
  if (error || !data) return { ...WA_IA_CONFIG_PADRAO };
  return normalizarIaConfig(data);
}

/** Documentos ativos da conta, na ordem em que foram enviados, até o limite de leitura. */
export async function carregarDocumentos(db: WaDb, ownerId: string): Promise<DocumentoDaIa[]> {
  const { data, error } = await db.from("wa_ia_documentos").select("nome, texto").eq("owner_id", ownerId).eq("ativo", true).order("created_at", { ascending: true }).limit(50);
  if (error || !data) return [];
  const docs: DocumentoDaIa[] = [];
  let total = 0;
  for (const d of data as DocumentoDaIa[]) {
    if (total + d.texto.length > IA_MAX_DOCUMENTOS_CARACTERES) break;
    total += d.texto.length;
    docs.push({ nome: d.nome, texto: d.texto });
  }
  return docs;
}

/** Observações ativas do dono, das mais antigas para as mais novas. */
export async function carregarObservacoes(db: WaDb, ownerId: string): Promise<string[]> {
  const { data, error } = await db.from("wa_ia_observacoes").select("texto").eq("owner_id", ownerId).eq("ativo", true).order("created_at", { ascending: true }).limit(IA_MAX_OBSERVACOES);
  return error || !data ? [] : (data as { texto: string }[]).map((o) => o.texto);
}

/** Produtos ativos e completos que a IA pode vender além do serviço mensal. */
export async function carregarProdutos(db: WaDb, ownerId: string): Promise<WaIaProduto[]> {
  const { data, error } = await db.from("wa_ia_produtos").select("*").eq("owner_id", ownerId).eq("ativo", true).order("created_at", { ascending: true });
  if (error) return [];
  return ((data ?? []) as { id: string }[]).map((linha) => normalizarProduto(linha, String(linha.id))).filter((p) => pendenciasDoProduto(p).length === 0);
}

/** O que a IA lê além da configuração: documentos e correções. */
export async function carregarConhecimento(db: WaDb, ownerId: string): Promise<{ documentos: DocumentoDaIa[]; observacoes: string[] }> {
  const [documentos, observacoes] = await Promise.all([carregarDocumentos(db, ownerId), carregarObservacoes(db, ownerId)]);
  return { documentos, observacoes };
}

/** Uma resposta do modelo, já conferida. Lança erro se a IA não puder ser chamada. */
export async function gerarResposta(config: WaIaConfig, ctx: ContextoDaIa, falas: FalaDaConversa[], conhecimento: { documentos?: DocumentoDaIa[]; observacoes?: string[] } = {}): Promise<WaIaResposta> {
  if (!iaTemChave()) throw new Error("O servidor está sem a chave da IA");
  const { fixo, variavel } = montarSistemaEmPartes(config, ctx, conhecimento.documentos ?? [], conhecimento.observacoes ?? []);
  const ai = new Anthropic({ timeout: 45_000, maxRetries: 1 });
  // tool_choice fica em "auto": os modelos atuais (Sonnet 5.5 em diante) recusam o uso
  // forçado de ferramenta com erro 400. A instrução de usar a ferramenta vai no pedido.
  const res = await ai.messages.create({
    model: IA_MODELO(),
    max_tokens: 4000,
    // A parte fixa (personagem, base, documentos) é igual em todas as conversas: marcada para
    // cache, o provedor cobra uma fração dela nas respostas seguintes dentro de alguns minutos.
    system: [
      { type: "text", text: fixo, cache_control: { type: "ephemeral" } },
      { type: "text", text: variavel },
    ],
    tools: [FERRAMENTA_RESPONDER as unknown as Anthropic.Tool],
    tool_choice: { type: "auto" },
    messages: [{ role: "user", content: montarTranscricao(falas, config.nome) }],
  });
  const uso = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === FERRAMENTA_RESPONDER.name);
  // Sem a ferramenta, o texto que ela escreveu vira a mensagem e a conversa segue (ficha e decisão não mudam).
  const solto = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
  if (!uso && !solto) throw new Error("A IA não devolveu uma resposta");
  const resposta = normalizarResposta(uso ? uso.input : { mensagens: [solto], decisao: "continuar", ficha: ctx.ficha }, ctx.ficha, config, { lista: ctx.produtos ?? [], atualId: ctx.produtoId ?? null });
  if (!resposta.mensagens.length) throw new Error("A IA devolveu uma resposta vazia");
  return resposta;
}

/**
 * Chamado quando o lead escreve: a IA responde depois de uma pausa curta.
 * Devolve true quando a conversa ficou com ela (aí ninguém é avisado da resposta).
 */
export async function marcarParaIa(db: WaDb, ownerId: string, contato: Pick<ContatoLinha, "id" | "assumido_por" | "ia_estado">, agora: Date): Promise<boolean> {
  if (contato.assumido_por || contato.ia_estado === "transferida" || !iaTemChave()) return false;
  const { data } = await db.from("wa_ia_config").select("ativa").eq("owner_id", ownerId).maybeSingle();
  if (!data?.ativa) return false;
  const { error } = await db.from("wa_contatos").update({ ia_pendente_desde: agora.toISOString() }).eq("id", contato.id);
  return !error;
}

/** A IA não vai responder este contato: avisa a equipe, como acontece sem IA. */
async function avisarQueRespondeu(db: WaDb, contato: Pick<ContatoLinha, "id" | "owner_id" | "nome" | "ultima_previa">, agora: Date) {
  await persistOperationalAlert(db, {
    ownerUserId: contato.owner_id, roles: ["admin"], eventId: `wa-central-resposta:${contato.id}:${agora.toISOString().slice(0, 13)}`, source: "whatsapp_central",
    title: `${contato.nome || "Um contato"} respondeu no WhatsApp`, body: contato.ultima_previa || "Nova mensagem na Central do WhatsApp.", actionUrl: `/whatsapp?aba=conversas&contato=${contato.id}`,
  }).catch(() => undefined);
}

/** O lead avisou que pagou: quem recebe o aviso abre a conversa e responde se o valor entrou. */
async function avisarParaVerificar(db: WaDb, contato: Pick<ContatoLinha, "id" | "owner_id">, quem: string, produto: string, comComprovante: boolean, agora: Date) {
  await persistOperationalAlert(db, {
    ownerUserId: contato.owner_id, roles: ["admin"], eventId: `wa-central-ia-comprovante:${contato.id}:${agora.toISOString().slice(0, 16)}`, source: "whatsapp_central",
    title: `O pagamento de ${quem} entrou?`, body: `${comComprovante ? "Mandou o comprovante" : "Disse que pagou"} de ${produto}. Toque para confirmar e liberar o agendamento.`, actionUrl: `/whatsapp?aba=conversas&contato=${contato.id}`,
  }).catch(() => undefined);
}

export async function moverLead(db: WaDb, ownerId: string, leadId: string, stageId: string, nota: string): Promise<boolean> {
  const { data, error } = await db.rpc("wa_ia_move_lead", { p_owner_id: ownerId, p_lead_id: leadId, p_stage_id: stageId, p_note: nota.slice(0, 2000) });
  const linha = (data as { pipeline_id: string; from_stage_id: string | null }[] | null)?.[0];
  if (error || !linha) {
    console.error("[whatsapp-central/ia] mover lead", error?.message);
    return false;
  }
  if (linha.from_stage_id === stageId) return true;
  const [{ data: etapa }, { count }] = await Promise.all([
    db.from("crm_stages").select("order_index").eq("id", stageId).maybeSingle(),
    db.from("crm_stages").select("id", { count: "exact", head: true }).eq("pipeline_id", linha.pipeline_id).eq("is_active", true),
  ]);
  if (etapa) await db.from("leads").update({ ie_score: LeadScoreEngine.calculateIE(Number(etapa.order_index), count ?? 0) }).eq("id", leadId);
  const bus = getPlatformEventBus();
  try {
    if (linha.from_stage_id) await bus.publish("lead.stage.left", { leadId, pipelineId: linha.pipeline_id, stageId: linha.from_stage_id, toStageId: stageId, userId: "" });
    await bus.publish("lead.stage.entered", { leadId, pipelineId: linha.pipeline_id, stageId, fromStageId: linha.from_stage_id ?? null, userId: "" });
  } catch (e) {
    console.error("[whatsapp-central/ia] eventos do CRM", e);
  }
  return true;
}

async function anotarNoLead(db: WaDb, ownerId: string, leadId: string, autor: string, corpo: string) {
  await db.from("crm_lead_notes").insert({ lead_id: leadId, owner_id: ownerId, author_name: `${autor} (atendimento automático)`, body: corpo.slice(0, 9000) });
}

export interface IaResultado { respondidas: number; qualificados: number; nutricao: number; encaminhados: number; ignoradas: number; falhas: number }

type ContatoIa = ContatoLinha & { ia_pendente_desde: string | null; ia_tentativas: number };
const ENVIADAS_OU_RECEBIDAS = ["simulada", "enviada", "entregue", "lida", "recebida"];

/** Responde um contato. Devolve o que foi feito; lança erro se o modelo falhar. */
async function responderContato(db: WaDb, contato: ContatoIa, agora: Date): Promise<keyof IaResultado> {
  const ownerId = contato.owner_id;
  const config = await carregarIa(db, ownerId);
  if (!config.ativa || contato.opt_out_at || contato.assumido_por || contato.ia_estado === "transferida") return "ignoradas";
  if (!janelaAberta(contato.last_inbound_at, agora)) return "ignoradas";

  if (config.so_no_horario) {
    const { data: regras } = await db.from("wa_config").select("*").eq("owner_id", ownerId).maybeSingle();
    const horario = linhaParaConfig(regras);
    if (!dentroDoHorario(horario, agora)) {
      await db.from("wa_contatos").update({ ia_pendente_desde: proximoHorario(horario, agora).toISOString() }).eq("id", contato.id);
      return "ignoradas";
    }
  }

  const { data: leadRow } = contato.lead_id
    ? await db.from("leads").select("id, name, perfil, perfil_manual, source, stage_id").eq("id", contato.lead_id).eq("user_id", ownerId).maybeSingle()
    : { data: null };
  const lead = leadRow as { id: string; name: string | null; perfil: string | null; perfil_manual: boolean | null; source: string | null; stage_id: string | null } | null;
  if (!lead && !config.atende_sem_lead) {
    await avisarQueRespondeu(db, contato, agora);
    return "ignoradas";
  }
  // Produtos além do serviço mensal, e a linha em que este contato está (um disparo com objetivo põe ele nela).
  const produtos = await carregarProdutos(db, ownerId);
  const produtoAtual = produtos.find((p) => p.id === contato.ia_produto_id) ?? null;
  // A regra principal de transferência: fora das etapas dela, a IA não fala.
  // Na etapa de nutrição ela segue respondendo dúvidas, sem levar para reunião.
  // Quem está na linha de um produto é atendido em qualquer etapa: o disparo foi para ele.
  const etapasDela = config.stage_nutricao_id ? [...config.stage_ids, config.stage_nutricao_id] : config.stage_ids;
  if (lead && !produtoAtual && (!lead.stage_id || !etapasDela.includes(lead.stage_id))) {
    // Saiu das etapas dela: a conversa volta a aparecer como aguardando uma pessoa.
    if (contato.ia_estado) await db.from("wa_contatos").update({ ia_estado: null }).eq("id", contato.id);
    await avisarQueRespondeu(db, contato, agora);
    return "ignoradas";
  }

  const desde = new Date(agora.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const { count: respostasHoje } = await db.from("wa_mensagens").select("id", { count: "exact", head: true }).eq("contato_id", contato.id).eq("origem", "ia").gte("created_at", desde);
  if ((respostasHoje ?? 0) >= config.max_respostas_dia) {
    await persistOperationalAlert(db, {
      ownerUserId: ownerId, roles: ["admin"], eventId: `wa-central-ia-limite:${contato.id}:${agora.toISOString().slice(0, 10)}`, source: "whatsapp_central",
      title: `${config.nome} parou de responder ${contato.nome || "um contato"}`, body: "A conversa passou do limite diário de respostas automáticas.", actionUrl: `/whatsapp?aba=conversas&contato=${contato.id}`,
    }).catch(() => undefined);
    return "ignoradas";
  }

  const { data: msgs } = await db
    .from("wa_mensagens")
    .select("direcao, origem, corpo, midia_nome, status, created_at")
    .eq("contato_id", contato.id)
    .in("status", ENVIADAS_OU_RECEBIDAS)
    .order("created_at", { ascending: false })
    .limit(IA_MAX_HISTORICO);
  const falas: FalaDaConversa[] = ((msgs ?? []) as { direcao: string; origem: string; corpo: string; midia_nome: string | null }[])
    .reverse()
    .map((m) => ({ de: m.direcao === "entrada" ? ("lead" as const) : ("nos" as const), texto: m.corpo || (m.midia_nome ? `[arquivo: ${m.midia_nome}]` : "") }))
    .filter((f) => f.texto);
  if (!falas.length) return "ignoradas";
  // Produto com pagamento antes de marcar: onde o pagamento deste lead está.
  const pagaAntes = Boolean(produtoAtual?.pagamento_antes && pagamentoPronto(produtoAtual));
  let pagamento: WaIaPagamento | null = pagaAntes ? lerPagamento(contato.ia_pagamento) : null;
  const quemE = contato.nome || lead?.name || "Um contato";
  if (falas[falas.length - 1].de !== "lead") {
    // Ela só fala sem o lead ter escrito quando uma pessoa acabou de conferir o pagamento.
    if (!falaSemOLead(pagamento)) return "ignoradas";
  } else if (produtoAtual && (pagamento === "aguardando_comprovante" || pagamento === "nao_localizado")) {
    // Uma foto ou um documento depois dos dados de pagamento é tratado como comprovante: uma pessoa confere.
    if (mandouAnexo(falas)) {
      pagamento = "em_validacao";
      await db.from("wa_contatos").update({ ia_pagamento: pagamento }).eq("id", contato.id);
      await avisarParaVerificar(db, contato, quemE, produtoAtual.nome, true, agora);
    }
  }

  const { data: etapa } = lead?.stage_id ? await db.from("crm_stages").select("name").eq("id", lead.stage_id).maybeSingle() : { data: null };
  const fichaAnterior = normalizarFicha(contato.ia_ficha, WA_IA_FICHA_VAZIA);
  const jaFalou = ((msgs ?? []) as { origem: string }[]).some((m) => m.origem === "ia");
  // Com a agenda ligada, ela vê os horários livres e marca a reunião sozinha.
  // Com pagamento antes de marcar, os horários só aparecem para ela depois da confirmação.
  const agenda = pagaAntes && pagamento !== "confirmado" ? null : await contextoDeReuniao(db, ownerId, contato.id, agora, produtoAtual).catch((e) => (console.error("[whatsapp-central/ia] agenda", e), null));
  const resposta = await gerarResposta(
    config,
    {
      lead: lead ? { nome: lead.name, perfil: lead.perfil, origem: lead.source, etapa: (etapa?.name as string | undefined) ?? null } : null,
      ficha: fichaAnterior,
      estado: contato.ia_estado === "nutricao" ? "nutricao" : "ativa",
      primeiraResposta: !jaFalou,
      reuniao: agenda?.contexto ?? null,
      produtos,
      produtoId: produtoAtual?.id ?? null,
      pagamento,
      // Só as perguntas dela contam: a mensagem de um disparo ou de uma pessoa não entra.
      perguntasFeitas: ((msgs ?? []) as { origem: string; corpo: string | null }[]).filter((m) => m.origem === "ia" && (m.corpo ?? "").includes("?")).length,
    },
    falas,
    await carregarConhecimento(db, ownerId),
  );

  // Enquanto o modelo pensava, uma pessoa pode ter assumido ou o lead pode ter escrito de novo.
  const { data: atual } = await db.from("wa_contatos").select("assumido_por, opt_out_at, ia_pendente_desde").eq("id", contato.id).maybeSingle();
  if (atual?.assumido_por || atual?.opt_out_at) return "ignoradas";
  if (atual?.ia_pendente_desde) return "ignoradas"; // chegou mensagem nova: a próxima rodada responde com tudo

  // A linha em que a conversa ficou depois desta resposta (ela pode ter oferecido um produto, ou voltado ao serviço).
  const produtoDaLinha = produtos.find((p) => p.id === resposta.linha) ?? null;
  // A agenda consultada só vale se for a da linha em que a conversa ficou.
  const agendaDaLinha = agenda && agenda.disponivel.produtoId === (produtoDaLinha?.id ?? null) ? agenda : null;
  // Pagamento antes de marcar: vale para a linha em que a conversa ficou (se ela mudou de linha agora, começa do zero).
  const pagaAntesNaLinha = Boolean(produtoDaLinha?.pagamento_antes && pagamentoPronto(produtoDaLinha));
  const cobranca = aplicarPagamento(resposta, produtoDaLinha, produtoDaLinha?.id === produtoAtual?.id ? pagamento : null);
  resposta.mensagens = cobranca.mensagens;
  const pagamentoNovo = cobranca.pagamento;
  // O lead disse que pagou, sem anexo: o aviso para verificar sai agora.
  if (pagamentoNovo === "em_validacao" && pagamento !== "em_validacao" && produtoDaLinha) await avisarParaVerificar(db, contato, quemE, produtoDaLinha.nome, false, agora);
  const aceitouAgora = cobranca.aceitouAgora;
  // Aceitou e ainda não tem pagamento confirmado: ela segue na conversa, sem marcar horário.
  const aguardandoPagamento = cobranca.aguardando;
  // Lead qualificado (ou que aceitou o produto) com agenda ligada: ela segue na conversa até marcar. Só então passa para uma pessoa.
  const podeMarcar = Boolean(!aguardandoPagamento && agendaDaLinha && !agendaDaLinha.contexto.marcada && agendaDaLinha.contexto.horarios);
  let marcada: ReuniaoMarcada | null = null;
  if (resposta.decisao === "qualificado" && podeMarcar && agenda && resposta.reuniao) {
    marcada = await marcarReuniao(db, ownerId, agenda.disponivel, resposta.reuniao, {
      contatoId: contato.id, leadId: lead?.id ?? null, nome: lead?.name || contato.nome || contato.phone, telefone: contato.phone, resumo: resposta.resumo, ficha: fichaEmLinhas(resposta.ficha),
    }).catch((e) => (console.error("[whatsapp-central/ia] marcar reunião", e), null));
    if (marcada) {
      const local = marcada.formato === "presencial" ? (agenda.disponivel.config.endereco_presencial ? `Endereço: ${agenda.disponivel.config.endereco_presencial}` : "") : marcada.meet_url ? `Link da reunião: ${marcada.meet_url}` : "";
      resposta.mensagens = [
        ...resposta.mensagens.slice(0, 2),
        [`${produtoDaLinha ? produtoDaLinha.nome : "Reunião"} confirmada: ${marcada.quando}.`, local].filter(Boolean).join("\n"),
        // Chave Pix ou link do cartão: texto fixo do cadastro do produto, nunca escrito pelo modelo. Quem pagou antes não recebe de novo.
        ...(produtoDaLinha && !pagaAntesNaLinha && pagamentoPronto(produtoDaLinha) ? [produtoDaLinha.mensagem_pagamento] : []),
      ];
      // Os lembretes do produto entram na fila para sair antes da chamada.
      if (produtoDaLinha?.lembretes.length) {
        await agendarLembretes(db, ownerId, produtoDaLinha, marcada, { id: contato.id, lead_id: contato.lead_id, nome: lead?.name || contato.nome }, agora).catch((e) => console.error("[whatsapp-central/ia] lembretes", e));
      }
    } else {
      // O horário foi ocupado entre a oferta e a escolha, ou o Google recusou: não confirma o que não marcou.
      resposta.mensagens = ["Esse horário acabou de ser preenchido aqui na agenda. Pode ser em outro? Me diz um dia que fica bom que eu te passo as opções."];
    }
  }
  // Aceitou o produto nesta mesma resposta em que a linha mudou: os horários dele entram na próxima.
  const aguardaAgendaDoProduto = Boolean(produtoDaLinha?.agenda_ativa && !agendaDaLinha);
  const agendando = resposta.decisao === "qualificado" && !marcada && !aguardandoPagamento && (podeMarcar || aguardaAgendaDoProduto);

  const linhas = resposta.mensagens.map((corpo, i) => ({
    owner_id: ownerId, contato_id: contato.id, lead_id: contato.lead_id, direcao: "saida", origem: "ia", corpo, status: "fila", agendada_para: new Date(agora.getTime() + i * 1000).toISOString(),
  }));
  const { error: erroFila } = await db.from("wa_mensagens").insert(linhas);
  if (erroFila) throw new Error(erroFila.message);

  const decisao = resposta.decisao;
  const estado = agendando || aguardandoPagamento ? "ativa" : decisao === "qualificado" || decisao === "encaminhar" ? "transferida" : decisao === "nao_qualificado" ? "nutricao" : contato.ia_estado === "nutricao" ? "nutricao" : "ativa";
  await db
    .from("wa_contatos")
    .update({
      ia_estado: estado, ia_produto_id: produtoDaLinha?.id ?? null,
      // Marcou a chamada: o pagamento confirmado foi usado e não vale para uma segunda marcação.
      ia_pagamento: marcada ? null : pagamentoNovo, ia_ficha: resposta.ficha, ia_resumo: resposta.resumo || contato.ia_resumo, ia_motivo: resposta.motivo || null, ia_tentativas: 0,
      ...(estado === "transferida" ? { ia_transferida_em: agora.toISOString() } : {}),
    })
    .eq("id", contato.id);

  const perfilCrm = resposta.ficha.perfil === "imobiliaria" || resposta.ficha.perfil === "construtora" || resposta.ficha.perfil === "corretor" ? resposta.ficha.perfil : null;
  if (lead && perfilCrm && !lead.perfil && !lead.perfil_manual) await db.from("leads").update({ perfil: perfilCrm }).eq("id", lead.id);

  const mudouDeEstado = estado !== contato.ia_estado;
  const quem = quemE;
  if (aguardandoPagamento && produtoDaLinha) {
    // Avisa uma vez, quando ele aceita: daqui até o comprovante ela cuida da conversa.
    if (aceitouAgora) {
      if (lead) await anotarNoLead(db, ownerId, lead.id, config.nome, notaDaFicha(config.nome, `Aceitou ${produtoDaLinha.nome}. Recebeu os dados de pagamento e falta mandar o comprovante`, resposta));
      await persistOperationalAlert(db, {
        ownerUserId: ownerId, roles: ["admin"], eventId: `wa-central-ia-aceitou:${contato.id}:${produtoDaLinha.id}`, source: "whatsapp_central",
        title: `${quem} aceitou ${produtoDaLinha.nome}`, body: `${config.nome} enviou os dados de pagamento e está aguardando o comprovante.`, actionUrl: `/whatsapp?aba=conversas&contato=${contato.id}`,
      }).catch(() => undefined);
    }
    return "respondidas";
  }
  if (agendando) {
    // Avisa uma vez que há um qualificado em agendamento, para ninguém ser pego de surpresa.
    await persistOperationalAlert(db, {
      ownerUserId: ownerId, roles: ["admin"], eventId: `wa-central-ia-agendando:${contato.id}`, source: "whatsapp_central",
      title: produtoDaLinha ? `${quem} aceitou ${produtoDaLinha.nome}` : `Lead qualificado: ${quem}`, body: `${config.nome} está combinando o horário${produtoDaLinha ? "" : " da reunião"}.`, actionUrl: `/whatsapp?aba=conversas&contato=${contato.id}`,
    }).catch(() => undefined);
    return "respondidas";
  }
  if (decisao === "qualificado" && mudouDeEstado && produtoDaLinha) {
    // Venda de um produto: a pessoa do time confirma o pagamento (e o horário, se a agenda do produto estiver desligada).
    const pago = pagamentoNovo === "confirmado";
    const titulo = marcada ? `${produtoDaLinha.nome} marcada para ${marcada.quando} com ${marcada.com}. ${pago ? "Pagamento confirmado" : "Falta confirmar o pagamento"}` : pago ? `Pagou ${produtoDaLinha.nome}. Falta combinar o horário` : `Aceitou ${produtoDaLinha.nome}. Falta combinar horário e pagamento`;
    // Quem comprou sem ser lead no CRM (escreveu direto no número) ganha o cartão agora, já na etapa do produto.
    let leadId = lead?.id ?? null;
    let criadoAgora = false;
    if (!leadId && produtoDaLinha.stage_agendado_id && (marcada || pago)) {
      const criado = await new LeadService(db).createLead({
        user_id: ownerId, stageId: produtoDaLinha.stage_agendado_id, name: contato.nome || contato.phone, contact: contato.phone, email: resposta.reuniao?.email ?? null,
        source: "whatsapp", deal_value: produtoDaLinha.valor, perfil: perfilCrm,
      }).catch((e) => (console.error("[whatsapp-central/ia] criar lead", e), null));
      if (criado?.ok && criado.leadId) {
        leadId = criado.leadId;
        criadoAgora = true;
        await db.from("wa_contatos").update({ lead_id: leadId }).eq("id", contato.id);
        await db.from("wa_mensagens").update({ lead_id: leadId }).eq("contato_id", contato.id).is("lead_id", null);
        if (marcada?.id) await db.from("wa_reunioes").update({ lead_id: leadId }).eq("id", marcada.id);
      } else if (criado?.error) console.error("[whatsapp-central/ia] criar lead", criado.error);
    }
    if (leadId) {
      const nota = notaDaFicha(config.nome, titulo, resposta);
      await anotarNoLead(db, ownerId, leadId, config.nome, marcada?.meet_url ? `${nota}\n\nLink da reunião: ${marcada.meet_url}` : nota);
      // O valor do negócio entra no cartão quando a venda fecha (chamada marcada ou pagamento confirmado).
      if (!criadoAgora && produtoDaLinha.valor > 0 && (marcada || pago)) await db.from("leads").update({ deal_value: produtoDaLinha.valor }).eq("id", leadId).eq("user_id", ownerId).or("deal_value.is.null,deal_value.eq.0"); // um valor já lançado à mão fica
      if (!criadoAgora && marcada && produtoDaLinha.stage_agendado_id) await moverLead(db, ownerId, leadId, produtoDaLinha.stage_agendado_id, `${produtoDaLinha.nome} marcada por ${config.nome} para ${marcada.quando}`);
    }
    await persistOperationalAlert(db, {
      ownerUserId: ownerId, roles: ["admin"], eventId: `wa-central-ia-produto:${contato.id}:${produtoDaLinha.id}`, source: "whatsapp_central",
      title: marcada ? `${produtoDaLinha.nome} marcada: ${quem}, ${marcada.quando}` : `${quem} aceitou ${produtoDaLinha.nome}`, body: marcada ? (pago ? "Pagamento já confirmado. Os lembretes saem sozinhos antes da chamada." : "Confirme o pagamento na conversa.") : pago ? "Pagamento confirmado. Combine o horário na conversa." : "Combine o horário e o pagamento na conversa.", actionUrl: `/whatsapp?aba=conversas&contato=${contato.id}`,
    }).catch(() => undefined);
    return "qualificados";
  }
  if (decisao === "qualificado" && mudouDeEstado) {
    if (lead) {
      const nota = notaDaFicha(config.nome, marcada ? `Lead qualificado, reunião marcada para ${marcada.quando} com ${marcada.com}` : "Lead qualificado: ficha de qualificação", resposta);
      await anotarNoLead(db, ownerId, lead.id, config.nome, marcada?.meet_url ? `${nota}\n\nLink da reunião: ${marcada.meet_url}` : nota);
      const destino = (marcada && agenda?.disponivel.config.stage_reuniao_id) || config.stage_qualificado_id;
      if (destino) await moverLead(db, ownerId, lead.id, destino, marcada ? `Reunião marcada por ${config.nome} para ${marcada.quando}` : `Qualificado por ${config.nome} no WhatsApp`);
    }
    await persistOperationalAlert(db, {
      ownerUserId: ownerId, roles: ["admin"], eventId: `wa-central-ia-qualificado:${contato.id}`, source: "whatsapp_central",
      title: marcada ? `Reunião marcada: ${quem}, ${marcada.quando}` : `Lead qualificado: ${quem}`, body: (resposta.resumo || "A ficha de qualificação está na conversa.").slice(0, 180), actionUrl: `/whatsapp?aba=conversas&contato=${contato.id}`,
    }).catch(() => undefined);
    return "qualificados";
  }
  if (decisao === "encaminhar" && mudouDeEstado) {
    if (lead) await anotarNoLead(db, ownerId, lead.id, config.nome, notaDaFicha(config.nome, "Conversa passada para a equipe", resposta));
    await persistOperationalAlert(db, {
      ownerUserId: ownerId, roles: ["admin"], eventId: `wa-central-ia-encaminhar:${contato.id}:${agora.toISOString().slice(0, 10)}`, source: "whatsapp_central",
      title: `${quem} precisa de uma pessoa`, body: (resposta.motivo || resposta.resumo || "Assunto que não é venda.").slice(0, 180), actionUrl: `/whatsapp?aba=conversas&contato=${contato.id}`,
    }).catch(() => undefined);
    return "encaminhados";
  }
  if (decisao === "nao_qualificado" && mudouDeEstado) {
    if (lead) {
      await anotarNoLead(db, ownerId, lead.id, config.nome, notaDaFicha(config.nome, produtoDaLinha ? `Não quis ${produtoDaLinha.nome}: segue em nutrição` : "Lead não qualificado: segue em nutrição", resposta));
      if (config.stage_nutricao_id) await moverLead(db, ownerId, lead.id, config.stage_nutricao_id, `Não qualificado por ${config.nome}: segue em nutrição`);
    }
    return "nutricao";
  }
  if (lead && !jaFalou && config.stage_em_contato_id && lead.stage_id !== config.stage_em_contato_id && config.stage_ids.includes(config.stage_em_contato_id)) {
    await moverLead(db, ownerId, lead.id, config.stage_em_contato_id, `${config.nome} iniciou o atendimento no WhatsApp`);
  }
  return "respondidas";
}

/** Contatos que escreveram e já passaram da pausa. Roda a cada minuto, antes da fila. */
export async function runIa(db: WaDb, opcoes: { agora?: Date; limite?: number } = {}): Promise<IaResultado> {
  const agora = opcoes.agora ?? new Date();
  const resultado: IaResultado = { respondidas: 0, qualificados: 0, nutricao: 0, encaminhados: 0, ignoradas: 0, falhas: 0 };
  if (!iaTemChave()) return resultado;
  const { data: ativas } = await db.from("wa_ia_config").select("owner_id, espera_segundos").eq("ativa", true);
  for (const dono of (ativas ?? []) as { owner_id: string; espera_segundos: number }[]) {
    const corte = new Date(agora.getTime() - Math.max(0, Number(dono.espera_segundos) || 0) * 1000).toISOString();
    const { data } = await db
      .from("wa_contatos")
      .select(`${CONTATO_COLUNAS}, ia_pendente_desde, ia_tentativas`)
      .eq("owner_id", dono.owner_id)
      .lte("ia_pendente_desde", corte)
      .order("ia_pendente_desde", { ascending: true })
      .limit(opcoes.limite ?? 8);
    for (const contato of (data ?? []) as unknown as ContatoIa[]) {
      // Só um processo pega cada contato.
      const { data: pego } = await db.from("wa_contatos").update({ ia_pendente_desde: null }).eq("id", contato.id).eq("ia_pendente_desde", contato.ia_pendente_desde).select("id").maybeSingle();
      if (!pego) continue;
      try {
        resultado[await responderContato(db, contato, agora)]++;
      } catch (e) {
        resultado.falhas++;
        console.error("[whatsapp-central/ia] resposta", e instanceof Error ? e.message : e);
        const tentativas = (contato.ia_tentativas ?? 0) + 1;
        if (tentativas < IA_MAX_TENTATIVAS) {
          await db.from("wa_contatos").update({ ia_tentativas: tentativas, ia_pendente_desde: agora.toISOString() }).eq("id", contato.id).is("ia_pendente_desde", null);
        } else {
          await db.from("wa_contatos").update({ ia_tentativas: 0 }).eq("id", contato.id);
          await persistOperationalAlert(db, {
            ownerUserId: contato.owner_id, roles: ["admin"], eventId: `wa-central-ia-falha:${contato.id}:${agora.toISOString().slice(0, 13)}`, source: "whatsapp_central",
            title: `A IA não conseguiu responder ${contato.nome || "um contato"}`, body: "Abra a conversa e responda por ela.", actionUrl: `/whatsapp?aba=conversas&contato=${contato.id}`,
          }).catch(() => undefined);
        }
      }
    }
  }
  return resultado;
}
