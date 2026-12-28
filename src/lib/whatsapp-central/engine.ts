// Central do WhatsApp — fila única de envio, automações e entrada de mensagens.
//
// Fase 1: o único provedor é o de simulação. Ele não chama rede nenhuma; a
// mensagem passa por todas as regras (parar, horário, limite, janela de 24h,
// modelo aprovado) e termina como "simulada". A API oficial entra como mais um
// Provedor, sem mudar o resto.

import { randomUUID } from "node:crypto";
import { leadOriginKey } from "@/lib/crm/lead-filters";
import { persistOperationalAlert } from "@/lib/notifications/operational-alert";
import { normalizeBrazilPhone, phoneMatchKey } from "@/lib/whatsapp-nurture/rules";
import {
  MAX_TENTATIVAS, atrasoDeNovaTentativaMs, comNonoDigito, contemPalavra, decidirEnvio, falhaDeEntrega, dentroDoHorario, gatilhoAbreJanela, inicioDoDiaLocal,
  normalizarGatilhoConfig, normalizarPassos, pediuParaParar, renderizar,
} from "./rules";
import { MetaErro, apagarModelo, criarModelo, enviarMensagem, lerModelo, mostrarDigitando, problemasDoModelo, type Conexao, type EntradaDoWebhook, type ModeloDoWebhook, type StatusDoWebhook, type VariaveisDaMensagem } from "./meta";
import { CONTATO_COLUNAS, conexaoDaLinha, garantirContatos, linhaParaConfig, type ContatoLinha, type Destinatario, type WaDb } from "./server";
import { marcarParaIa } from "./ia-server";
import { aplicarAcoesDoDisparo, carregarAcoesDoDisparo, porNaLinhaDoDisparo, tratarNaoEntregue, type DisparoComAcoes } from "./acoes-server";
import { PERFIL_ROTULO, WA_CONFIG_PADRAO, type WaConfig, type WaGatilhoTipo, type WaMidia, type WaMidiaTipo, type WaModeloStatus, type WaPasso } from "./types";

export interface EnvioProvedor {
  phone: string;
  corpo: string;
  midia: WaMidia;
  /** Preenchido quando a mensagem sai como modelo aprovado (fora da janela de 24h). */
  modelo: { nome: string | null; idioma: string; corpo: string; variaveis: VariaveisDaMensagem } | null;
}

export type ResultadoProvedor = { ok: true; id: string } | { ok: false; erro: string; permanente: boolean };

export interface Provedor {
  nome: string;
  simulado: boolean;
  enviar(envio: EnvioProvedor): Promise<ResultadoProvedor>;
  /** Mostra "digitando…" na conversa, a partir da última mensagem do lead. Falha em silêncio. */
  digitando?(wamidDoLead: string): Promise<void>;
}

/** Quanto tempo a IA "digita" uma mensagem antes de ela sair: curto para frase curta, até 4 s. */
export const tempoDeDigitacaoMs = (texto: string): number => Math.min(4000, 700 + texto.length * 25);
/** Teto de espera por rodada, para a fila não estourar o tempo do servidor. */
const DIGITACAO_MAX_POR_RODADA_MS = 24_000;

export const provedorSimulacao: Provedor = {
  nome: "simulacao",
  simulado: true,
  async enviar() {
    return { ok: true, id: `sim-${randomUUID()}` };
  },
};

/** Envia de verdade, pela API oficial da Meta. */
export function provedorMeta(conexao: Conexao): Provedor {
  return {
    nome: "meta",
    simulado: false,
    async enviar(envio) {
      if (envio.modelo && !envio.modelo.nome) return { ok: false, erro: "O modelo ainda não foi enviado à Meta", permanente: true };
      try {
        const id = await enviarMensagem(conexao, { phone: envio.phone, corpo: envio.corpo, midia: envio.midia, modelo: envio.modelo ? { ...envio.modelo, nome: envio.modelo.nome! } : null });
        return { ok: true, id };
      } catch (e) {
        if (e instanceof MetaErro) return { ok: false, erro: e.message, permanente: e.permanente };
        return { ok: false, erro: e instanceof Error ? e.message : "Falha no envio", permanente: false };
      }
    },
    async digitando(wamidDoLead) {
      await mostrarDigitando(conexao, wamidDoLead).catch(() => undefined);
    },
  };
}

/** Simulação até a conta ser ativada; depois, a API da Meta (null se a conexão sumiu). */
export function provedorDaConta(config: WaConfig, conexao: Conexao | null = null): Provedor | null {
  if (config.modo === "simulacao") return provedorSimulacao;
  return conexao ? provedorMeta(conexao) : null;
}

const perfilLegivel = (perfil: string | null | undefined) => (perfil ? PERFIL_ROTULO[perfil] ?? "" : "");
const previa = (corpo: string, midiaNome: string | null) => (corpo.trim() || (midiaNome ? `Arquivo: ${midiaNome}` : "")).slice(0, 140);

// ── Disparos ──────────────────────────────────────────────────────────────────

export interface DisparoParaFila extends WaMidia {
  id: string;
  corpo: string;
  modelo_id: string | null;
  ritmo_por_minuto: number;
}

/** Cria uma mensagem por destinatário, espaçadas pelo ritmo do disparo. */
export async function enfileirarDisparo(db: WaDb, ownerId: string, disparo: DisparoParaFila, destinatarios: Destinatario[], contatos: Map<string, ContatoLinha>, inicio: Date, criadoPor: string): Promise<number> {
  const mapa = await garantirContatos(db, ownerId, destinatarios, contatos);
  const ritmo = Math.max(1, disparo.ritmo_por_minuto);
  const linhas = destinatarios.flatMap((d, i) => {
    const contato = mapa.get(d.match_key);
    if (!contato || contato.opt_out_at) return [];
    return [{
      owner_id: ownerId,
      contato_id: contato.id,
      lead_id: d.lead_id,
      direcao: "saida",
      origem: "disparo",
      disparo_id: disparo.id,
      modelo_id: disparo.modelo_id,
      corpo: renderizar(disparo.corpo, { nome: d.nome, perfil: perfilLegivel(d.perfil) }),
      variaveis: { nome: d.nome, perfil: perfilLegivel(d.perfil) },
      midia_tipo: disparo.midia_tipo,
      midia_url: disparo.midia_url,
      midia_nome: disparo.midia_nome,
      status: "fila",
      agendada_para: new Date(inicio.getTime() + Math.floor(i / ritmo) * 60_000).toISOString(),
      criado_por: criadoPor,
    }];
  });
  for (let i = 0; i < linhas.length; i += 500) {
    const { error } = await db.from("wa_mensagens").upsert(linhas.slice(i, i + 500), { onConflict: "disparo_id,contato_id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  return linhas.length;
}

// ── Automações ────────────────────────────────────────────────────────────────

interface ExecucaoLinha {
  id: string;
  owner_id: string;
  automacao_id: string;
  contato_id: string;
  lead_id: string | null;
  status: string;
  passo: number;
  passos: unknown;
}

interface AutomacaoLinha {
  id: string;
  owner_id: string;
  gatilho_tipo: WaGatilhoTipo;
  gatilho_config: unknown;
  passos: unknown;
  parar_ao_responder: boolean;
}

async function enfileirarPasso(db: WaDb, exec: Pick<ExecucaoLinha, "id" | "owner_id" | "automacao_id" | "contato_id" | "lead_id">, indice: number, passo: WaPasso, dados: { nome: string; perfil: string | null }, base: Date) {
  const { error } = await db.from("wa_mensagens").upsert(
    {
      owner_id: exec.owner_id,
      contato_id: exec.contato_id,
      lead_id: exec.lead_id,
      direcao: "saida",
      origem: "automacao",
      automacao_id: exec.automacao_id,
      execucao_id: exec.id,
      passo: indice,
      modelo_id: passo.modelo_id,
      corpo: renderizar(passo.corpo, { nome: dados.nome, perfil: perfilLegivel(dados.perfil) }),
      variaveis: { nome: dados.nome, perfil: perfilLegivel(dados.perfil) },
      midia_tipo: passo.midia_tipo,
      midia_url: passo.midia_url,
      midia_nome: passo.midia_nome,
      status: "fila",
      agendada_para: new Date(base.getTime() + passo.atraso_minutos * 60_000).toISOString(),
    },
    { onConflict: "execucao_id,passo", ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
}

/** Coloca a pessoa na automação (uma vez só) e agenda a primeira mensagem. */
export async function iniciarExecucao(db: WaDb, automacao: AutomacaoLinha, contato: ContatoLinha, lead: { id: string | null; perfil: string | null }, agora: Date): Promise<boolean> {
  if (contato.opt_out_at) return false;
  const passos = normalizarPassos(automacao.passos);
  if (!passos.length) return false;
  const { data, error } = await db
    .from("wa_execucoes")
    .insert({ owner_id: automacao.owner_id, automacao_id: automacao.id, contato_id: contato.id, lead_id: lead.id, status: "ativa", passo: 0, passos })
    .select("id, owner_id, automacao_id, contato_id, lead_id")
    .single();
  if (error) {
    if (error.code === "23505") return false;
    throw new Error(error.message);
  }
  await enfileirarPasso(db, data as ExecucaoLinha, 0, passos[0], { nome: contato.nome, perfil: lead.perfil }, agora);
  return true;
}

async function avancarExecucao(db: WaDb, execucaoId: string, passoEnviado: number, contato: ContatoLinha, agora: Date) {
  const { data } = await db.from("wa_execucoes").select("id, owner_id, automacao_id, contato_id, lead_id, status, passo, passos").eq("id", execucaoId).maybeSingle();
  const exec = data as ExecucaoLinha | null;
  if (!exec || exec.status !== "ativa") return;
  const passos = normalizarPassos(exec.passos);
  const proximo = passos[passoEnviado + 1];
  if (!proximo) {
    await db.from("wa_execucoes").update({ status: "concluida", passo: passoEnviado }).eq("id", exec.id).eq("status", "ativa");
    return;
  }
  let perfil: string | null = null;
  if (exec.lead_id) {
    const { data: lead } = await db.from("leads").select("perfil").eq("id", exec.lead_id).maybeSingle();
    perfil = (lead?.perfil as string | null) ?? null;
  }
  await db.from("wa_execucoes").update({ passo: passoEnviado + 1 }).eq("id", exec.id);
  await enfileirarPasso(db, exec, passoEnviado + 1, proximo, { nome: contato.nome, perfil }, agora);
}

async function encerrarExecucao(db: WaDb, execucaoId: string, status: "parada" | "falhou" | "respondeu") {
  await db.from("wa_execucoes").update({ status }).eq("id", execucaoId).eq("status", "ativa");
  await db.from("wa_mensagens").update({ status: "cancelada", motivo: "Sequência encerrada" }).eq("execucao_id", execucaoId).in("status", ["fila", "aguardando_aprovacao"]);
}

interface LeadDoGatilho {
  id: string;
  user_id: string;
  name: string | null;
  contact: string | null;
  pipeline_id: string | null;
  stage_id: string | null;
  perfil: string | null;
  source: string | null;
  origin_id: string | null;
  created_at: string;
}

function contidoOuLivre(lista: string[] | undefined, valor: string | null | undefined): boolean {
  return !lista?.length || (valor != null && lista.includes(valor));
}

export function gatilhoCasa(automacao: Pick<AutomacaoLinha, "gatilho_tipo" | "gatilho_config">, lead: Pick<LeadDoGatilho, "pipeline_id" | "stage_id" | "perfil" | "source" | "origin_id">, extra: { stageId?: string | null; tagId?: string | null }): boolean {
  const config = normalizarGatilhoConfig(automacao.gatilho_tipo, automacao.gatilho_config);
  switch (automacao.gatilho_tipo) {
    case "lead_novo":
      return (
        contidoOuLivre(config.pipeline_ids, lead.pipeline_id) &&
        contidoOuLivre(config.origens, leadOriginKey({ origin_id: lead.origin_id, source: lead.source ?? "" })) &&
        contidoOuLivre(config.perfis, lead.perfil)
      );
    case "entrou_etapa":
      return Boolean(config.stage_ids?.length) && config.stage_ids!.includes(extra.stageId ?? lead.stage_id ?? "");
    case "tag_adicionada":
      return Boolean(config.tag_ids?.length) && config.tag_ids!.includes(extra.tagId ?? "");
    default:
      return false;
  }
}

/** Chamado pelo consumer do EventBus quando algo acontece com um lead no CRM. */
export async function aoEventoDoLead(db: WaDb, tipo: "lead_novo" | "entrou_etapa" | "tag_adicionada", evento: { leadId: string; stageId?: string | null; tagId?: string | null }, agora = new Date()): Promise<number> {
  const { data: leadData } = await db.from("leads").select("id, user_id, name, contact, pipeline_id, stage_id, perfil, source, origin_id, created_at").eq("id", evento.leadId).maybeSingle();
  const lead = leadData as LeadDoGatilho | null;
  if (!lead?.user_id) return 0;
  const { data: automacoes } = await db
    .from("wa_automacoes")
    .select("id, owner_id, gatilho_tipo, gatilho_config, passos, parar_ao_responder")
    .eq("owner_id", lead.user_id)
    .eq("status", "ativa")
    .eq("gatilho_tipo", tipo);
  const casam = ((automacoes ?? []) as AutomacaoLinha[]).filter((a) => gatilhoCasa(a, lead, evento));
  if (!casam.length) return 0;
  const normalizado = normalizeBrazilPhone(lead.contact);
  const phone = normalizado ? comNonoDigito(normalizado) : null;
  const matchKey = phone ? phoneMatchKey(phone) : null;
  if (!phone || !matchKey) return 0;
  const destinatario: Destinatario = { lead_id: lead.id, nome: lead.name ?? "", phone, match_key: matchKey, perfil: lead.perfil, origem: lead.source, criado_em: lead.created_at };
  const contato = (await garantirContatos(db, lead.user_id, [destinatario])).get(matchKey);
  if (!contato) return 0;
  let iniciadas = 0;
  for (const automacao of casam) {
    if (await iniciarExecucao(db, automacao, contato, { id: lead.id, perfil: lead.perfil }, agora)) iniciadas++;
  }
  return iniciadas;
}

// ── Entrada (resposta do lead) ────────────────────────────────────────────────

export interface Entrada {
  phone: string;
  texto: string;
  nome?: string | null;
  /** Id da mensagem na Meta: a mesma mensagem nunca entra duas vezes. */
  wamid?: string | null;
  /** Foto, vídeo ou documento que veio na mensagem (o arquivo fica na Meta). */
  midia?: { id: string; tipo: WaMidiaTipo; nome: string | null } | null;
}

/**
 * Mensagem recebida do lead. Na fase 1 só chega pelo botão "Simular resposta";
 * na fase 2 é o webhook da API oficial que chama esta função.
 */
export async function registrarEntrada(db: WaDb, ownerId: string, entrada: Entrada, agora = new Date()): Promise<{ contatoId: string | null; parou: boolean }> {
  const phone = normalizeBrazilPhone(entrada.phone);
  const matchKey = phone ? phoneMatchKey(phone) : null;
  if (!phone || !matchKey) return { contatoId: null, parou: false };
  const texto = String(entrada.texto ?? "").slice(0, 4000);
  if (entrada.wamid) {
    const { data: repetida } = await db.from("wa_mensagens").select("id, contato_id").eq("provedor_msg_id", entrada.wamid).maybeSingle();
    if (repetida) return { contatoId: String(repetida.contato_id), parou: false };
  }
  const { error: upsertErro } = await db
    .from("wa_contatos")
    .upsert({ owner_id: ownerId, phone, match_key: matchKey, nome: String(entrada.nome ?? "").slice(0, 120) }, { onConflict: "owner_id,match_key", ignoreDuplicates: true });
  if (upsertErro) throw new Error(upsertErro.message);
  const { data } = await db.from("wa_contatos").select(CONTATO_COLUNAS).eq("owner_id", ownerId).eq("match_key", matchKey).maybeSingle();
  const contato = data as ContatoLinha | null;
  if (!contato) return { contatoId: null, parou: false };

  const parou = pediuParaParar(texto);
  const { error: erroEntrada } = await db.from("wa_mensagens").insert({
    owner_id: ownerId, contato_id: contato.id, lead_id: contato.lead_id, direcao: "entrada", origem: "lead", corpo: texto, status: "recebida", agendada_para: agora.toISOString(), enviada_em: agora.toISOString(), provedor_msg_id: entrada.wamid ?? null,
    ...(entrada.midia ? { midia_tipo: entrada.midia.tipo, midia_nome: entrada.midia.nome, midia_provedor_id: entrada.midia.id } : {}),
  });
  if (erroEntrada) {
    // 23505: outro processo gravou a mesma mensagem da Meta ao mesmo tempo.
    if (erroEntrada.code === "23505") return { contatoId: contato.id, parou: false };
    throw new Error(erroEntrada.message);
  }
  if (!contato.nome && entrada.nome) await db.from("wa_contatos").update({ nome: String(entrada.nome).slice(0, 120) }).eq("id", contato.id);
  await db
    .from("wa_contatos")
    .update({
      last_inbound_at: agora.toISOString(),
      nao_lidas: (contato.nao_lidas ?? 0) + 1,
      ultima_previa: previa(texto, null),
      ultima_em: agora.toISOString(),
      ...(parou ? { opt_out_at: agora.toISOString(), opt_out_motivo: "Pediu para parar pelo WhatsApp" } : {}),
    })
    .eq("id", contato.id);

  // Encerra as sequências em andamento (todas, se pediu para parar).
  const { data: execs } = await db.from("wa_execucoes").select("id, automacao_id").eq("contato_id", contato.id).eq("status", "ativa");
  const emAndamento = (execs ?? []) as { id: string; automacao_id: string }[];
  const continuam = new Set<string>();
  if (emAndamento.length && !parou) {
    const { data: semParada } = await db.from("wa_automacoes").select("id").in("id", emAndamento.map((e) => e.automacao_id)).eq("parar_ao_responder", false);
    for (const a of semParada ?? []) continuam.add(String(a.id));
  }
  for (const exec of emAndamento) {
    if (!continuam.has(exec.automacao_id)) await encerrarExecucao(db, exec.id, parou ? "parada" : "respondeu");
  }
  if (parou) {
    await db.from("wa_mensagens").update({ status: "cancelada", motivo: "Pediu para parar de receber" }).eq("contato_id", contato.id).in("status", ["fila", "aguardando_aprovacao"]);
    return { contatoId: contato.id, parou: true };
  }

  // Automações que começam com a mensagem do lead.
  const { data: configRow } = await db.from("wa_config").select("*").eq("owner_id", ownerId).maybeSingle();
  const config = linhaParaConfig(configRow);
  const { data: automacoes } = await db
    .from("wa_automacoes")
    .select("id, owner_id, gatilho_tipo, gatilho_config, passos, parar_ao_responder")
    .eq("owner_id", ownerId)
    .eq("status", "ativa")
    .in("gatilho_tipo", ["mensagem_recebida", "fora_horario"]);
  const atualizado: ContatoLinha = { ...contato, last_inbound_at: agora.toISOString() };
  for (const automacao of (automacoes ?? []) as AutomacaoLinha[]) {
    const casa =
      automacao.gatilho_tipo === "fora_horario"
        ? !dentroDoHorario(config, agora)
        : contemPalavra(texto, normalizarGatilhoConfig("mensagem_recebida", automacao.gatilho_config).palavras);
    if (casa) await iniciarExecucao(db, automacao, atualizado, { id: contato.lead_id, perfil: null }, agora);
  }

  // Atendimento por IA: responde depois de uma pausa curta, se estiver ligado.
  const comIa = await marcarParaIa(db, ownerId, contato, agora).catch((e) => {
    console.error("[whatsapp-central/ia] marcar", e);
    return false;
  });
  if (comIa) return { contatoId: contato.id, parou: false };

  await persistOperationalAlert(db, {
    ownerUserId: ownerId,
    roles: ["admin"],
    eventId: `wa-central-resposta:${contato.id}:${agora.toISOString().slice(0, 13)}`,
    source: "whatsapp_central",
    title: `${contato.nome || "Um contato"} respondeu no WhatsApp`,
    body: texto ? texto.slice(0, 140) : "Nova mensagem na Central do WhatsApp.",
    actionUrl: `/whatsapp?aba=conversas&contato=${contato.id}`,
  }).catch(() => undefined);
  return { contatoId: contato.id, parou: false };
}

// ── Fila ──────────────────────────────────────────────────────────────────────

interface MensagemFila extends WaMidia {
  id: string;
  owner_id: string;
  contato_id: string;
  origem: "disparo" | "automacao" | "manual" | "lead" | "ia" | "lembrete";
  reuniao_id: string | null;
  disparo_id: string | null;
  automacao_id: string | null;
  execucao_id: string | null;
  passo: number | null;
  modelo_id: string | null;
  corpo: string;
  variaveis: VariaveisDaMensagem | null;
  status: string;
  tentativas: number;
}

export interface FilaResultado {
  processadas: number;
  enviadas: number;
  adiadas: number;
  aguardando_aprovacao: number;
  puladas: number;
  falhas: number;
  retomadas: number;
}

const ENVIADAS = ["simulada", "enviada", "entregue", "lida"];

async function passoRespeitaHorario(db: WaDb, m: MensagemFila): Promise<boolean> {
  if (m.origem === "manual" || m.origem === "ia" || m.origem === "lembrete") return false;
  if (m.origem !== "automacao" || !m.execucao_id || m.passo == null) return true;
  const { data } = await db.from("wa_execucoes").select("passos").eq("id", m.execucao_id).maybeSingle();
  return normalizarPassos(data?.passos)[m.passo]?.respeitar_horario !== false;
}

export async function runFila(db: WaDb, opcoes: { agora?: Date; limite?: number; provedor?: Provedor; /** Processa só esta mensagem (resposta escrita à mão sai na hora). */ apenasId?: string } = {}): Promise<FilaResultado> {
  const agora = opcoes.agora ?? new Date();
  const resultado: FilaResultado = { processadas: 0, enviadas: 0, adiadas: 0, aguardando_aprovacao: 0, puladas: 0, falhas: 0, retomadas: 0 };

  // Mensagem presa em "processando" (o servidor caiu no meio). Na simulação volta
  // para a fila; com a API oficial o resultado é incerto e reenviar duplicaria.
  const { data: presas } = await db.from("wa_mensagens").select("id, owner_id").eq("status", "processando").lt("processando_ate", agora.toISOString()).limit(200);
  const configs = new Map<string, WaConfig>();
  const conexoes = new Map<string, Conexao | null>();
  const configDe = async (ownerId: string) => {
    if (!configs.has(ownerId)) {
      const { data } = await db.from("wa_config").select("*").eq("owner_id", ownerId).maybeSingle();
      configs.set(ownerId, data ? linhaParaConfig(data) : { ...WA_CONFIG_PADRAO });
      conexoes.set(ownerId, conexaoDaLinha(data));
    }
    return configs.get(ownerId)!;
  };
  for (const presa of (presas ?? []) as { id: string; owner_id: string }[]) {
    const simulado = (await configDe(presa.owner_id)).modo === "simulacao";
    await db.from("wa_mensagens").update(simulado ? { status: "fila", processando_ate: null } : { status: "falhou", motivo: "Resultado do envio incerto", processando_ate: null }).eq("id", presa.id).eq("status", "processando");
  }

  let consulta = db
    .from("wa_mensagens")
    .select("id, owner_id, contato_id, origem, reuniao_id, disparo_id, automacao_id, execucao_id, passo, modelo_id, corpo, variaveis, midia_tipo, midia_url, midia_nome, status, tentativas")
    .in("status", ["fila", "aguardando_aprovacao"])
    .lte("agendada_para", agora.toISOString());
  if (opcoes.apenasId) consulta = consulta.eq("id", opcoes.apenasId);
  const { data: vencidas, error } = await consulta.order("agendada_para", { ascending: true }).limit(opcoes.limite ?? 400);
  if (error) throw new Error(error.message);
  const fila = (vencidas ?? []) as MensagemFila[];

  const porDono = new Map<string, MensagemFila[]>();
  for (const m of fila) porDono.set(m.owner_id, [...(porDono.get(m.owner_id) ?? []), m]);
  const disparosTocados = new Set<string>();
  const acoesDosDisparos = new Map<string, DisparoComAcoes | null>();
  const produtoDosDisparos = new Map<string, string | null>();
  const ultimaDoLead = new Map<string, string | null>();
  let digitacaoGasta = 0;

  for (const [ownerId, mensagens] of Array.from(porDono.entries())) {
    const config = await configDe(ownerId);
    const provedor = opcoes.provedor ?? provedorDaConta(config, conexoes.get(ownerId) ?? null);
    let saldo = config.max_por_minuto;

    const contatoIds = Array.from(new Set(mensagens.map((m) => m.contato_id)));
    const contatos = new Map<string, ContatoLinha>();
    for (let i = 0; i < contatoIds.length; i += 300) {
      const { data } = await db.from("wa_contatos").select(CONTATO_COLUNAS).in("id", contatoIds.slice(i, i + 300));
      for (const c of (data ?? []) as ContatoLinha[]) contatos.set(c.id, c);
    }
    const modeloIds = Array.from(new Set(mensagens.map((m) => m.modelo_id).filter((id): id is string => Boolean(id))));
    const modelos = new Map<string, { status: WaModeloStatus; provedor_nome: string | null; idioma: string; corpo: string }>();
    if (modeloIds.length) {
      const { data } = await db.from("wa_modelos").select("id, status, provedor_nome, idioma, corpo").in("id", modeloIds);
      for (const md of data ?? []) modelos.set(String(md.id), { status: md.status as WaModeloStatus, provedor_nome: (md.provedor_nome as string | null) ?? null, idioma: String(md.idioma ?? "pt_BR"), corpo: String(md.corpo ?? "") });
    }
    const enviadasHoje = new Map<string, number>();
    for (let i = 0; i < contatoIds.length; i += 300) {
      const { data } = await db
        .from("wa_mensagens")
        .select("contato_id")
        .in("contato_id", contatoIds.slice(i, i + 300))
        .eq("direcao", "saida")
        .in("origem", ["disparo", "automacao"])
        .in("status", ENVIADAS)
        .gte("enviada_em", inicioDoDiaLocal(agora).toISOString())
        .limit(5000);
      for (const linha of data ?? []) enviadasHoje.set(String(linha.contato_id), (enviadasHoje.get(String(linha.contato_id)) ?? 0) + 1);
    }

    for (const m of mensagens) {
      if (m.disparo_id) disparosTocados.add(m.disparo_id);
      const contato = contatos.get(m.contato_id);
      if (!contato) continue;
      // Lembrete de uma chamada que foi desmarcada ou já começou não sai.
      if (m.origem === "lembrete") {
        const { data: reuniao } = m.reuniao_id ? await db.from("wa_reunioes").select("status, inicio").eq("id", m.reuniao_id).maybeSingle() : { data: null };
        const motivo = !reuniao || reuniao.status !== "marcada" ? "A chamada foi desmarcada" : new Date(String(reuniao.inicio)).getTime() <= agora.getTime() ? "A chamada já começou" : null;
        if (motivo) {
          await db.from("wa_mensagens").update({ status: "cancelada", motivo, processando_ate: null }).eq("id", m.id).eq("status", m.status);
          continue;
        }
      }
      const modelo = m.modelo_id ? modelos.get(m.modelo_id) ?? null : null;
      const decisao = decidirEnvio({
        agora,
        config,
        origem: m.origem,
        respeitarHorario: await passoRespeitaHorario(db, m),
        contato,
        enviadasHoje: enviadasHoje.get(contato.id) ?? 0,
        modeloStatus: modelo?.status ?? null,
      });
      if (decisao.acao === "enviar" && saldo <= 0) continue; // sem saldo neste minuto: fica para a próxima rodada

      const { data: pega } = await db
        .from("wa_mensagens")
        .update({ status: "processando", processando_ate: new Date(agora.getTime() + 5 * 60_000).toISOString() })
        .eq("id", m.id)
        .eq("status", m.status)
        .select("id")
        .maybeSingle();
      if (!pega) continue;
      resultado.processadas++;

      if (decisao.acao === "adiar") {
        await db.from("wa_mensagens").update({ status: "fila", agendada_para: decisao.para.toISOString(), motivo: decisao.motivo, processando_ate: null }).eq("id", m.id);
        resultado.adiadas++;
        continue;
      }
      if (decisao.acao === "aguardar_aprovacao") {
        await db.from("wa_mensagens").update({ status: "aguardando_aprovacao", agendada_para: new Date(agora.getTime() + 10 * 60_000).toISOString(), motivo: "Aguardando aprovação do modelo pela Meta", processando_ate: null }).eq("id", m.id);
        resultado.aguardando_aprovacao++;
        continue;
      }
      if (decisao.acao === "pular" || decisao.acao === "falhar") {
        await db.from("wa_mensagens").update({ status: decisao.acao === "pular" ? "pulada" : "falhou", motivo: decisao.motivo, processando_ate: null }).eq("id", m.id);
        if (m.execucao_id) await encerrarExecucao(db, m.execucao_id, decisao.acao === "pular" ? "parada" : "falhou");
        if (decisao.acao === "pular") resultado.puladas++;
        else resultado.falhas++;
        continue;
      }

      const comoModelo = decisao.comoModelo && modelo ? { nome: modelo.provedor_nome, idioma: modelo.idioma, corpo: modelo.corpo, variaveis: m.variaveis ?? {} } : null;
      // Resposta da IA: aparece "digitando…" e a mensagem sai depois do tempo de quem escreve.
      if (m.origem === "ia" && provedor?.digitando && !provedor.simulado && digitacaoGasta < DIGITACAO_MAX_POR_RODADA_MS) {
        if (!ultimaDoLead.has(contato.id)) {
          const { data: ultima } = await db.from("wa_mensagens").select("provedor_msg_id").eq("contato_id", contato.id).eq("direcao", "entrada").not("provedor_msg_id", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
          ultimaDoLead.set(contato.id, (ultima?.provedor_msg_id as string | null | undefined) ?? null);
        }
        const wamid = ultimaDoLead.get(contato.id);
        if (wamid) {
          const espera = Math.min(tempoDeDigitacaoMs(m.corpo), DIGITACAO_MAX_POR_RODADA_MS - digitacaoGasta);
          await provedor.digitando(wamid);
          await new Promise((r) => setTimeout(r, espera));
          digitacaoGasta += espera;
        }
      }
      const envio = provedor
        ? await provedor.enviar({ phone: contato.phone, corpo: m.corpo, midia: { midia_tipo: m.midia_tipo, midia_url: m.midia_url, midia_nome: m.midia_nome }, modelo: comoModelo }).catch((e: unknown) => ({ ok: false as const, erro: e instanceof Error ? e.message : "Falha no envio", permanente: false }))
        : { ok: false as const, erro: "API oficial não conectada", permanente: true };
      if (!envio.ok) {
        const tentativas = m.tentativas + 1;
        if (envio.permanente || tentativas >= MAX_TENTATIVAS) {
          await db.from("wa_mensagens").update({ status: "falhou", motivo: envio.erro.slice(0, 300), tentativas, processando_ate: null }).eq("id", m.id);
          if (m.execucao_id) await encerrarExecucao(db, m.execucao_id, "falhou");
          resultado.falhas++;
        } else {
          await db.from("wa_mensagens").update({ status: "fila", motivo: envio.erro.slice(0, 300), tentativas, agendada_para: new Date(agora.getTime() + atrasoDeNovaTentativaMs(tentativas)).toISOString(), processando_ate: null }).eq("id", m.id);
          resultado.adiadas++;
        }
        continue;
      }

      saldo--;
      await db
        .from("wa_mensagens")
        .update({ status: provedor?.simulado ? "simulada" : "enviada", motivo: null, enviada_em: agora.toISOString(), provedor_msg_id: envio.id, tentativas: m.tentativas + 1, processando_ate: null })
        .eq("id", m.id);
      await db.from("wa_contatos").update({ last_outbound_at: agora.toISOString(), ultima_previa: previa(m.corpo, m.midia_nome), ultima_em: agora.toISOString() }).eq("id", contato.id);
      if (m.origem === "disparo" || m.origem === "automacao") enviadasHoje.set(contato.id, (enviadasHoje.get(contato.id) ?? 0) + 1);
      resultado.enviadas++;
      // Disparo com objetivo: quem recebeu entra na linha do produto, para a IA atender por ela.
      if (m.disparo_id) await porNaLinhaDoDisparo(db, ownerId, m.disparo_id, contato.id, produtoDosDisparos).catch((e) => console.error("[whatsapp-central] linha do disparo", e));
      // Ações do disparo no CRM (mover de etapa, lembrete). Na simulação nada muda no CRM.
      if (m.disparo_id && contato.lead_id && !provedor?.simulado) {
        try {
          if (!acoesDosDisparos.has(m.disparo_id)) acoesDosDisparos.set(m.disparo_id, await carregarAcoesDoDisparo(db, ownerId, m.disparo_id));
          const acoes = acoesDosDisparos.get(m.disparo_id);
          if (acoes) await aplicarAcoesDoDisparo(db, ownerId, acoes, contato.lead_id, agora);
        } catch (e) {
          console.error("[whatsapp-central] ações do disparo", e);
        }
      }
      if (m.execucao_id && m.passo != null) await avancarExecucao(db, m.execucao_id, m.passo, contato, agora);
    }
  }

  // Situação dos disparos tocados nesta rodada.
  for (const disparoId of Array.from(disparosTocados)) {
    const { count } = await db.from("wa_mensagens").select("id", { count: "exact", head: true }).eq("disparo_id", disparoId).in("status", ["fila", "processando", "aguardando_aprovacao"]);
    if ((count ?? 0) === 0) {
      await db.from("wa_disparos").update({ status: "concluido", concluido_em: agora.toISOString() }).eq("id", disparoId).in("status", ["agendado", "enviando"]);
    } else {
      await db.from("wa_disparos").update({ status: "enviando", iniciado_em: agora.toISOString() }).eq("id", disparoId).eq("status", "agendado");
    }
  }

  // "Sem resposta há X dias": conferido a cada 15 minutos.
  if (!opcoes.apenasId && agora.getUTCMinutes() % 15 === 0) {
    resultado.retomadas = await iniciarRetomadas(db, agora);
    // Rede de segurança: se o webhook de aprovação não chegar, a situação dos modelos é lida da Meta.
    await sincronizarModelos(db).catch((e) => console.error("[whatsapp-central] modelos", e));
  }
  return resultado;
}

/** Quem recebeu mensagem, não respondeu e cruzou o prazo nos últimos 2 dias. */
export async function iniciarRetomadas(db: WaDb, agora: Date): Promise<number> {
  const { data: automacoes } = await db.from("wa_automacoes").select("id, owner_id, gatilho_tipo, gatilho_config, passos, parar_ao_responder").eq("status", "ativa").eq("gatilho_tipo", "sem_resposta");
  let iniciadas = 0;
  for (const automacao of (automacoes ?? []) as AutomacaoLinha[]) {
    const config = normalizarGatilhoConfig("sem_resposta", automacao.gatilho_config);
    const limite = new Date(agora.getTime() - (config.dias ?? 7) * 86_400_000);
    const { data } = await db
      .from("wa_contatos")
      .select(CONTATO_COLUNAS)
      .eq("owner_id", automacao.owner_id)
      .is("opt_out_at", null)
      .lte("last_outbound_at", limite.toISOString())
      .gte("last_outbound_at", new Date(limite.getTime() - 2 * 86_400_000).toISOString())
      .limit(200);
    let candidatos = ((data ?? []) as ContatoLinha[]).filter((c) => !c.last_inbound_at || new Date(c.last_inbound_at) < new Date(c.last_outbound_at ?? 0));
    if (config.stage_ids?.length && candidatos.length) {
      const leadIds = candidatos.map((c) => c.lead_id).filter((id): id is string => Boolean(id));
      const { data: leads } = leadIds.length ? await db.from("leads").select("id, stage_id").in("id", leadIds) : { data: [] };
      const etapa = new Map((leads ?? []).map((l) => [String(l.id), l.stage_id as string | null]));
      candidatos = candidatos.filter((c) => c.lead_id && config.stage_ids!.includes(etapa.get(c.lead_id) ?? ""));
    }
    for (const contato of candidatos) {
      if (await iniciarExecucao(db, automacao, contato, { id: contato.lead_id, perfil: null }, agora)) iniciadas++;
    }
  }
  return iniciadas;
}

/** Texto livre só vale dentro da janela de 24h; fora dela a automação precisa de modelo. */
export function passoPrecisaDeModelo(tipo: WaGatilhoTipo): boolean {
  return !gatilhoAbreJanela(tipo);
}

// ── API oficial: modelos e webhook ────────────────────────────────────────────

async function conexaoDoDono(db: WaDb, ownerId: string): Promise<{ config: WaConfig; conexao: Conexao | null }> {
  const { data } = await db.from("wa_config").select("*").eq("owner_id", ownerId).maybeSingle();
  return { config: linhaParaConfig(data), conexao: conexaoDaLinha(data) };
}

/** Mensagens que esperavam um modelo voltam para a frente da fila quando ele é aprovado. */
async function liberarMensagensDoModelo(db: WaDb, modeloId: string) {
  await db.from("wa_mensagens").update({ status: "fila", agendada_para: new Date().toISOString(), motivo: null }).eq("modelo_id", modeloId).eq("status", "aguardando_aprovacao");
}

/**
 * Envia o modelo para análise da Meta. Na simulação não faz nada (a aprovação é
 * pelos botões do painel). Devolve o motivo quando a Meta ou as regras recusam.
 */
export async function submeterModelo(db: WaDb, ownerId: string, modeloId: string): Promise<{ enviado: boolean; erro?: string }> {
  const { config, conexao } = await conexaoDoDono(db, ownerId);
  if (config.modo !== "ativo") return { enviado: false };
  const { data: modelo } = await db.from("wa_modelos").select("id, nome, categoria, idioma, corpo, midia_tipo, midia_url, midia_nome, resposta_rapida, provedor_nome").eq("id", modeloId).eq("owner_id", ownerId).maybeSingle();
  if (!modelo || modelo.resposta_rapida) return { enviado: false };
  const recusar = async (motivo: string) => {
    await db.from("wa_modelos").update({ status: "recusado", motivo_recusa: motivo.slice(0, 300) }).eq("id", modeloId);
    return { enviado: false, erro: motivo };
  };
  if (!conexao) return recusar("A conta não está conectada à API oficial");
  const problemas = problemasDoModelo(String(modelo.corpo ?? ""), Boolean(modelo.midia_url));
  if (problemas.length) return recusar(problemas[0]);
  try {
    // O texto de um modelo aprovado não pode ser trocado na Meta: a versão antiga sai e entra a nova.
    if (modelo.provedor_nome) await apagarModelo(conexao, String(modelo.provedor_nome)).catch(() => undefined);
    const criado = await criarModelo(conexao, {
      id: randomUUID(), nome: String(modelo.nome ?? ""), categoria: modelo.categoria === "utilidade" ? "utilidade" : "marketing", idioma: String(modelo.idioma ?? "pt_BR"), corpo: String(modelo.corpo ?? ""),
      midia_tipo: modelo.midia_tipo, midia_url: modelo.midia_url, midia_nome: modelo.midia_nome,
    });
    await db.from("wa_modelos").update({ status: criado.status, motivo_recusa: null, provedor_id: criado.id, provedor_nome: criado.nome, enviado_em: new Date().toISOString(), ...(criado.categoria ? { categoria: criado.categoria } : {}) }).eq("id", modeloId);
    if (criado.status === "aprovado") await liberarMensagensDoModelo(db, modeloId);
    return { enviado: true };
  } catch (e) {
    return recusar(e instanceof Error ? e.message : "A Meta recusou o modelo");
  }
}

async function aplicarSituacaoDoModelo(db: WaDb, filtro: { ownerId?: string; idNaMeta: string }, situacao: { status: WaModeloStatus | null; motivo: string | null; categoria: "marketing" | "utilidade" | null }) {
  let q = db.from("wa_modelos").select("id, status").eq("provedor_id", filtro.idNaMeta);
  if (filtro.ownerId) q = q.eq("owner_id", filtro.ownerId);
  const { data } = await q.maybeSingle();
  if (!data) return;
  const mudanca: Record<string, unknown> = {};
  if (situacao.status && situacao.status !== data.status) {
    mudanca.status = situacao.status;
    mudanca.motivo_recusa = situacao.status === "recusado" ? situacao.motivo ?? "Recusado pela Meta" : null;
  }
  if (situacao.categoria) mudanca.categoria = situacao.categoria;
  if (!Object.keys(mudanca).length) return;
  await db.from("wa_modelos").update(mudanca).eq("id", data.id);
  if (mudanca.status === "aprovado") await liberarMensagensDoModelo(db, String(data.id));
}

/** Confere na Meta os modelos que ainda estão em análise (até 30 por rodada). */
export async function sincronizarModelos(db: WaDb): Promise<number> {
  const { data } = await db.from("wa_modelos").select("id, owner_id, provedor_id").eq("status", "em_analise").not("provedor_id", "is", null).order("enviado_em", { ascending: true }).limit(30);
  const conexoes = new Map<string, Conexao | null>();
  let conferidos = 0;
  for (const modelo of data ?? []) {
    const ownerId = String(modelo.owner_id);
    if (!conexoes.has(ownerId)) {
      const { config, conexao } = await conexaoDoDono(db, ownerId);
      conexoes.set(ownerId, config.modo === "ativo" ? conexao : null);
    }
    const conexao = conexoes.get(ownerId);
    if (!conexao) continue;
    const situacao = await lerModelo(conexao, String(modelo.provedor_id)).catch(() => null);
    if (!situacao) continue;
    await aplicarSituacaoDoModelo(db, { ownerId, idNaMeta: String(modelo.provedor_id) }, situacao);
    conferidos++;
  }
  return conferidos;
}

const ORDEM_STATUS: Record<string, number> = { processando: 0, enviada: 1, entregue: 2, lida: 3 };

/** Entregue, lida ou falhou, vindos do webhook. Nunca volta atrás (lida não vira entregue). */
export async function aplicarStatus(db: WaDb, evento: StatusDoWebhook): Promise<boolean> {
  const { data: m } = await db.from("wa_mensagens").select("id, status, execucao_id, entregue_em").eq("provedor_msg_id", evento.wamid).eq("direcao", "saida").maybeSingle();
  if (!m) return false;
  const cobranca = { ...(evento.cobravel != null ? { cobravel: evento.cobravel } : {}), ...(evento.categoria ? { cobranca_categoria: evento.categoria } : {}) };
  if (evento.status === "falhou") {
    if (m.status === "entregue" || m.status === "lida") return false;
    await db.from("wa_mensagens").update({ status: "falhou", motivo: evento.erro ?? "A Meta não conseguiu entregar", erro_codigo: evento.erroCodigo, ...cobranca }).eq("id", m.id);
    // Número sem WhatsApp: corrige o nono dígito e reenvia, ou marca o lead no CRM.
    const reenviada = falhaDeEntrega(evento.erroCodigo, evento.erro) ? await tratarNaoEntregue(db, String(m.id)).catch((e) => (console.error("[whatsapp-central] não entregue", e), false)) : false;
    if (m.execucao_id && !reenviada) await encerrarExecucao(db, String(m.execucao_id), "falhou");
    return true;
  }
  const atual = ORDEM_STATUS[String(m.status)];
  const novo = ORDEM_STATUS[evento.status];
  if (atual == null || novo <= atual) {
    if (Object.keys(cobranca).length) await db.from("wa_mensagens").update(cobranca).eq("id", m.id);
    return false;
  }
  await db
    .from("wa_mensagens")
    .update({ status: evento.status, ...cobranca, ...(evento.status === "entregue" ? { entregue_em: evento.em.toISOString() } : {}), ...(evento.status === "lida" ? { lida_em: evento.em.toISOString(), ...(m.entregue_em ? {} : { entregue_em: evento.em.toISOString() }) } : {}) })
    .eq("id", m.id);
  return true;
}

export interface WebhookResultado { entradas: number; status: number; modelos: number; ignorados: number }

/** Aplica os eventos do webhook da Meta. Só age para contas com a conexão ativa. */
export async function processarWebhook(db: WaDb, eventos: { entradas: EntradaDoWebhook[]; status: StatusDoWebhook[]; modelos: ModeloDoWebhook[] }): Promise<WebhookResultado> {
  const r: WebhookResultado = { entradas: 0, status: 0, modelos: 0, ignorados: 0 };
  const donos = new Map<string, string | null>();
  const donoDoNumero = async (phoneNumberId: string) => {
    if (!donos.has(phoneNumberId)) {
      const { data } = await db.from("wa_config").select("owner_id, modo").eq("phone_number_id", phoneNumberId).maybeSingle();
      donos.set(phoneNumberId, data && data.modo === "ativo" ? String(data.owner_id) : null);
    }
    return donos.get(phoneNumberId) ?? null;
  };
  for (const e of eventos.entradas) {
    const ownerId = await donoDoNumero(e.phoneNumberId);
    if (!ownerId) {
      r.ignorados++;
      continue;
    }
    const res = await registrarEntrada(db, ownerId, { phone: e.de, texto: e.texto, nome: e.nome, wamid: e.wamid, midia: e.midia }, e.em);
    if (res.contatoId) r.entradas++;
    else r.ignorados++;
  }
  for (const s of eventos.status) {
    if (!(await donoDoNumero(s.phoneNumberId))) {
      r.ignorados++;
      continue;
    }
    if (await aplicarStatus(db, s)) r.status++;
  }
  for (const m of eventos.modelos) {
    await aplicarSituacaoDoModelo(db, { idNaMeta: m.idNaMeta }, m);
    r.modelos++;
  }
  return r;
}
