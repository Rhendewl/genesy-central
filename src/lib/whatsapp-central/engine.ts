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
  MAX_TENTATIVAS, atrasoDeNovaTentativaMs, contemPalavra, decidirEnvio, dentroDoHorario, gatilhoAbreJanela, inicioDoDiaLocal,
  normalizarGatilhoConfig, normalizarPassos, pediuParaParar, renderizar,
} from "./rules";
import { CONTATO_COLUNAS, garantirContatos, linhaParaConfig, type ContatoLinha, type Destinatario, type WaDb } from "./server";
import { PERFIL_ROTULO, WA_CONFIG_PADRAO, type WaConfig, type WaGatilhoTipo, type WaMidia, type WaModeloStatus, type WaPasso } from "./types";

export interface EnvioProvedor {
  phone: string;
  corpo: string;
  midia: WaMidia;
  /** true: fora da janela de 24h, sai como modelo aprovado. */
  comoModelo: boolean;
  modeloProvedorId: string | null;
}

export type ResultadoProvedor = { ok: true; id: string } | { ok: false; erro: string; permanente: boolean };

export interface Provedor {
  nome: string;
  simulado: boolean;
  enviar(envio: EnvioProvedor): Promise<ResultadoProvedor>;
}

export const provedorSimulacao: Provedor = {
  nome: "simulacao",
  simulado: true,
  async enviar() {
    return { ok: true, id: `sim-${randomUUID()}` };
  },
};

/** Fase 2: devolver aqui o provedor da API oficial quando config.modo = "ativo". */
export function provedorDaConta(config: WaConfig): Provedor | null {
  return config.modo === "simulacao" ? provedorSimulacao : null;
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
  const phone = normalizeBrazilPhone(lead.contact);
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
  const { error: upsertErro } = await db
    .from("wa_contatos")
    .upsert({ owner_id: ownerId, phone, match_key: matchKey, nome: String(entrada.nome ?? "").slice(0, 120) }, { onConflict: "owner_id,match_key", ignoreDuplicates: true });
  if (upsertErro) throw new Error(upsertErro.message);
  const { data } = await db.from("wa_contatos").select(CONTATO_COLUNAS).eq("owner_id", ownerId).eq("match_key", matchKey).maybeSingle();
  const contato = data as ContatoLinha | null;
  if (!contato) return { contatoId: null, parou: false };

  const parou = pediuParaParar(texto);
  await db.from("wa_mensagens").insert({
    owner_id: ownerId, contato_id: contato.id, lead_id: contato.lead_id, direcao: "entrada", origem: "lead", corpo: texto, status: "recebida", agendada_para: agora.toISOString(), enviada_em: agora.toISOString(),
  });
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
  origem: "disparo" | "automacao" | "manual" | "lead";
  disparo_id: string | null;
  automacao_id: string | null;
  execucao_id: string | null;
  passo: number | null;
  modelo_id: string | null;
  corpo: string;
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
  if (m.origem === "manual") return false;
  if (m.origem !== "automacao" || !m.execucao_id || m.passo == null) return true;
  const { data } = await db.from("wa_execucoes").select("passos").eq("id", m.execucao_id).maybeSingle();
  return normalizarPassos(data?.passos)[m.passo]?.respeitar_horario !== false;
}

export async function runFila(db: WaDb, opcoes: { agora?: Date; limite?: number; provedor?: Provedor } = {}): Promise<FilaResultado> {
  const agora = opcoes.agora ?? new Date();
  const resultado: FilaResultado = { processadas: 0, enviadas: 0, adiadas: 0, aguardando_aprovacao: 0, puladas: 0, falhas: 0, retomadas: 0 };

  // Mensagem presa em "processando" (o servidor caiu no meio). Na simulação volta
  // para a fila; com a API oficial o resultado é incerto e reenviar duplicaria.
  const { data: presas } = await db.from("wa_mensagens").select("id, owner_id").eq("status", "processando").lt("processando_ate", agora.toISOString()).limit(200);
  const configs = new Map<string, WaConfig>();
  const configDe = async (ownerId: string) => {
    if (!configs.has(ownerId)) {
      const { data } = await db.from("wa_config").select("*").eq("owner_id", ownerId).maybeSingle();
      configs.set(ownerId, data ? linhaParaConfig(data) : { ...WA_CONFIG_PADRAO });
    }
    return configs.get(ownerId)!;
  };
  for (const presa of (presas ?? []) as { id: string; owner_id: string }[]) {
    const simulado = (await configDe(presa.owner_id)).modo === "simulacao";
    await db.from("wa_mensagens").update(simulado ? { status: "fila", processando_ate: null } : { status: "falhou", motivo: "Resultado do envio incerto", processando_ate: null }).eq("id", presa.id).eq("status", "processando");
  }

  const { data: vencidas, error } = await db
    .from("wa_mensagens")
    .select("id, owner_id, contato_id, origem, disparo_id, automacao_id, execucao_id, passo, modelo_id, corpo, midia_tipo, midia_url, midia_nome, status, tentativas")
    .in("status", ["fila", "aguardando_aprovacao"])
    .lte("agendada_para", agora.toISOString())
    .order("agendada_para", { ascending: true })
    .limit(opcoes.limite ?? 400);
  if (error) throw new Error(error.message);
  const fila = (vencidas ?? []) as MensagemFila[];

  const porDono = new Map<string, MensagemFila[]>();
  for (const m of fila) porDono.set(m.owner_id, [...(porDono.get(m.owner_id) ?? []), m]);
  const disparosTocados = new Set<string>();

  for (const [ownerId, mensagens] of Array.from(porDono.entries())) {
    const config = await configDe(ownerId);
    const provedor = opcoes.provedor ?? provedorDaConta(config);
    let saldo = config.max_por_minuto;

    const contatoIds = Array.from(new Set(mensagens.map((m) => m.contato_id)));
    const contatos = new Map<string, ContatoLinha>();
    for (let i = 0; i < contatoIds.length; i += 300) {
      const { data } = await db.from("wa_contatos").select(CONTATO_COLUNAS).in("id", contatoIds.slice(i, i + 300));
      for (const c of (data ?? []) as ContatoLinha[]) contatos.set(c.id, c);
    }
    const modeloIds = Array.from(new Set(mensagens.map((m) => m.modelo_id).filter((id): id is string => Boolean(id))));
    const modelos = new Map<string, { status: WaModeloStatus; provedor_id: string | null }>();
    if (modeloIds.length) {
      const { data } = await db.from("wa_modelos").select("id, status, provedor_id").in("id", modeloIds);
      for (const md of data ?? []) modelos.set(String(md.id), { status: md.status as WaModeloStatus, provedor_id: (md.provedor_id as string | null) ?? null });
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

      const envio = provedor
        ? await provedor.enviar({ phone: contato.phone, corpo: m.corpo, midia: { midia_tipo: m.midia_tipo, midia_url: m.midia_url, midia_nome: m.midia_nome }, comoModelo: decisao.comoModelo, modeloProvedorId: modelo?.provedor_id ?? null }).catch((e: unknown) => ({ ok: false as const, erro: e instanceof Error ? e.message : "Falha no envio", permanente: false }))
        : { ok: false as const, erro: "API oficial ainda não conectada", permanente: true };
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
      if (m.origem !== "manual") enviadasHoje.set(contato.id, (enviadasHoje.get(contato.id) ?? 0) + 1);
      resultado.enviadas++;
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
  if (agora.getUTCMinutes() % 15 === 0) resultado.retomadas = await iniciarRetomadas(db, agora);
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
