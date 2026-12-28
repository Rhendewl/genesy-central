import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { isAdministrativeMember } from "@/lib/user-access";
import { decryptToken } from "@/lib/crypto";
import { leadOriginKey } from "@/lib/crm/lead-filters";
import { normalizeBrazilPhone, phoneMatchKey } from "@/lib/whatsapp-nurture/rules";
import type { Conexao } from "./meta";
import { comNonoDigito, janelaAberta } from "./rules";
import { WA_CONFIG_PADRAO, type WaConfig, type WaFiltros, type WaIaEstado, type WaIaFicha, type WaPublicoResumo } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WaDb = SupabaseClient<any, any, any>;

export const WA_BUCKET = "wa-midia";

export const CONTATO_COLUNAS =
  "id, owner_id, phone, match_key, nome, lead_id, opt_in_at, opt_in_origem, opt_out_at, opt_out_motivo, last_inbound_at, last_outbound_at, assumido_por, assumido_em, nao_lidas, ultima_previa, ultima_em, ia_estado, ia_ficha, ia_resumo, ia_motivo, ia_transferida_em, ia_produto_id, ia_pagamento";
export const MODELO_COLUNAS =
  "id, nome, categoria, idioma, corpo, midia_tipo, midia_url, midia_nome, status, motivo_recusa, origem, resposta_rapida, grupo, provedor_id, provedor_nome, enviado_em, created_at, updated_at";
export const DISPARO_COLUNAS =
  "id, nome, filtros, modelo_id, corpo, midia_tipo, midia_url, midia_nome, status, agendado_para, ritmo_por_minuto, total, iniciado_em, concluido_em, created_at, acoes, produto_id";
export const AUTOMACAO_COLUNAS = "id, nome, status, gatilho_tipo, gatilho_config, passos, parar_ao_responder, created_at, updated_at";
export const MENSAGEM_COLUNAS =
  "id, contato_id, direcao, origem, disparo_id, automacao_id, corpo, midia_tipo, midia_url, midia_nome, midia_provedor_id, status, motivo, agendada_para, enviada_em, created_at";

export function erro(mensagem: string, status = 500) {
  return NextResponse.json({ error: mensagem }, { status });
}

/** Rotas do painel: só dono, admin ou sócio ativo da equipe. */
export async function requireWaAdmin(): Promise<{ db: WaDb; ownerId: string; userId: string } | { response: NextResponse }> {
  const session = await createServerSupabaseClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return { response: erro("Não autenticado", 401) };
  const db = createAdminSupabaseClientSemCache();
  const { data } = await db.from("user_profiles").select("owner_id, role, job_title, is_active").eq("auth_user_id", user.id);
  const profile = (data ?? []).find((item) => item.is_active) ?? null;
  if (!profile || !isAdministrativeMember(profile, profile.owner_id === user.id)) {
    return { response: erro("Acesso restrito a administradores", 403) };
  }
  return { db, ownerId: profile.owner_id as string, userId: user.id };
}

export function linhaParaConfig(row: Record<string, unknown> | null | undefined): WaConfig {
  if (!row) return { ...WA_CONFIG_PADRAO };
  const n = (v: unknown, padrao: number) => (Number.isFinite(Number(v)) ? Number(v) : padrao);
  return {
    modo: row.modo === "ativo" ? "ativo" : "simulacao",
    provedor: (row.provedor as string | null) || null,
    numero: (row.numero as string | null) || null,
    remetente: String(row.remetente ?? ""),
    hora_inicio: n(row.hora_inicio, WA_CONFIG_PADRAO.hora_inicio),
    hora_fim: n(row.hora_fim, WA_CONFIG_PADRAO.hora_fim),
    envia_domingo: row.envia_domingo !== false,
    max_por_minuto: n(row.max_por_minuto, WA_CONFIG_PADRAO.max_por_minuto),
    limite_contato_dia: n(row.limite_contato_dia, WA_CONFIG_PADRAO.limite_contato_dia),
    waba_id: (row.waba_id as string | null) || null,
    phone_number_id: (row.phone_number_id as string | null) || null,
    tem_token: Boolean(row.token_encrypted),
    nome_verificado: (row.nome_verificado as string | null) || null,
    qualidade: (row.qualidade as string | null) || null,
    conectado_em: (row.conectado_em as string | null) || null,
    conexao_erro: (row.conexao_erro as string | null) || null,
    preco_marketing: preco(row.preco_marketing),
    preco_utilidade: preco(row.preco_utilidade),
    preco_servico: preco(row.preco_servico),
  };
}

function preco(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Dados para falar com a Meta, com o token decifrado. null: a conta não está conectada. */
export function conexaoDaLinha(row: Record<string, unknown> | null | undefined): Conexao | null {
  if (!row?.waba_id || !row.phone_number_id || !row.token_encrypted) return null;
  try {
    return { wabaId: String(row.waba_id), phoneNumberId: String(row.phone_number_id), token: decryptToken(String(row.token_encrypted)) };
  } catch {
    return null;
  }
}

export async function carregarConexao(db: WaDb, ownerId: string): Promise<{ config: WaConfig; conexao: Conexao | null }> {
  const { data } = await db.from("wa_config").select("*").eq("owner_id", ownerId).maybeSingle();
  return { config: linhaParaConfig(data), conexao: conexaoDaLinha(data) };
}

export async function carregarConfig(db: WaDb, ownerId: string): Promise<WaConfig> {
  const { data } = await db.from("wa_config").select("*").eq("owner_id", ownerId).maybeSingle();
  return linhaParaConfig(data);
}

export interface LeadDoPublico {
  id: string;
  name: string;
  contact: string | null;
  pipeline_id: string | null;
  stage_id: string | null;
  perfil: string | null;
  tags: string[] | null;
  source: string | null;
  origin_id: string | null;
  campaign_name: string | null;
  assigned_to: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface Destinatario {
  lead_id: string;
  nome: string;
  phone: string;
  match_key: string;
  perfil: string | null;
  origem: string | null;
  criado_em: string;
}

const LEAD_COLUNAS = "id, name, contact, pipeline_id, stage_id, perfil, tags, source, origin_id, campaign_name, assigned_to, created_at, updated_at";
const PAGINA = 1000;
export const MAX_LEADS_PUBLICO = 20000;

/** Leads do CRM que passam nos filtros (OU dentro da categoria, E entre categorias). */
export async function carregarLeadsDoPublico(db: WaDb, ownerId: string, filtros: WaFiltros): Promise<LeadDoPublico[]> {
  const leads: LeadDoPublico[] = [];
  for (let inicio = 0; inicio < MAX_LEADS_PUBLICO; inicio += PAGINA) {
    let q = db.from("leads").select(LEAD_COLUNAS).eq("user_id", ownerId).order("created_at", { ascending: true }).order("id", { ascending: true }).range(inicio, inicio + PAGINA - 1);
    if (filtros.pipeline_ids.length) q = q.in("pipeline_id", filtros.pipeline_ids);
    if (filtros.stage_ids.length) q = q.in("stage_id", filtros.stage_ids);
    if (filtros.perfis.length) q = q.in("perfil", filtros.perfis);
    if (filtros.responsaveis.length) q = q.in("assigned_to", filtros.responsaveis);
    if (filtros.campanhas.length) q = q.in("campaign_name", filtros.campanhas);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const pagina = (data ?? []) as LeadDoPublico[];
    for (const lead of pagina) {
      if (filtros.tags.length && !(lead.tags ?? []).some((t) => filtros.tags.includes(t))) continue;
      if (filtros.origens.length && !filtros.origens.includes(leadOriginKey({ origin_id: lead.origin_id, source: lead.source ?? "" }))) continue;
      leads.push(lead);
    }
    if (pagina.length < PAGINA) break;
  }
  return leads;
}

/** Um destinatário por número (o lead mais antigo fica), só com WhatsApp válido. */
export function destinatariosDosLeads(leads: LeadDoPublico[]): { destinatarios: Destinatario[]; semWhatsapp: number; repetidos: number } {
  const porNumero = new Map<string, Destinatario>();
  let semWhatsapp = 0;
  let repetidos = 0;
  for (const lead of leads) {
    const normalizado = normalizeBrazilPhone(lead.contact);
    const phone = normalizado ? comNonoDigito(normalizado) : null;
    const matchKey = phone ? phoneMatchKey(phone) : null;
    if (!phone || !matchKey) {
      semWhatsapp++;
      continue;
    }
    if (porNumero.has(matchKey)) {
      repetidos++;
      continue;
    }
    porNumero.set(matchKey, { lead_id: lead.id, nome: lead.name ?? "", phone, match_key: matchKey, perfil: lead.perfil, origem: lead.source, criado_em: lead.created_at });
  }
  return { destinatarios: Array.from(porNumero.values()), semWhatsapp, repetidos };
}

export interface ContatoLinha {
  id: string;
  owner_id: string;
  phone: string;
  match_key: string;
  nome: string;
  lead_id: string | null;
  opt_in_at: string | null;
  opt_in_origem: string | null;
  opt_out_at: string | null;
  opt_out_motivo: string | null;
  last_inbound_at: string | null;
  last_outbound_at: string | null;
  assumido_por: string | null;
  assumido_em: string | null;
  nao_lidas: number;
  ultima_previa: string | null;
  ultima_em: string | null;
  ia_estado: WaIaEstado | null;
  ia_ficha: WaIaFicha | null;
  ia_resumo: string | null;
  ia_motivo: string | null;
  ia_transferida_em: string | null;
  ia_produto_id: string | null;
  ia_pagamento: string | null;
}

export async function contatosPorNumero(db: WaDb, ownerId: string, matchKeys: string[]): Promise<Map<string, ContatoLinha>> {
  const mapa = new Map<string, ContatoLinha>();
  for (let i = 0; i < matchKeys.length; i += 300) {
    const { data, error } = await db.from("wa_contatos").select(CONTATO_COLUNAS).eq("owner_id", ownerId).in("match_key", matchKeys.slice(i, i + 300));
    if (error) throw new Error(error.message);
    for (const c of (data ?? []) as ContatoLinha[]) mapa.set(c.match_key, c);
  }
  return mapa;
}

export interface Publico {
  resumo: WaPublicoResumo;
  /** Quem de fato recebe: número válido, sem repetição e sem pedido de parar. */
  destinatarios: Destinatario[];
  contatos: Map<string, ContatoLinha>;
}

export async function montarPublico(db: WaDb, ownerId: string, filtros: WaFiltros, agora = new Date()): Promise<Publico> {
  const leads = await carregarLeadsDoPublico(db, ownerId, filtros);
  const { destinatarios: todos, semWhatsapp, repetidos } = destinatariosDosLeads(leads);
  const contatos = await contatosPorNumero(db, ownerId, todos.map((d) => d.match_key));
  let pararam = 0;
  let dentro = 0;
  const destinatarios: Destinatario[] = [];
  for (const d of todos) {
    const contato = contatos.get(d.match_key);
    if (contato?.opt_out_at) {
      pararam++;
      continue;
    }
    if (janelaAberta(contato?.last_inbound_at, agora)) dentro++;
    destinatarios.push(d);
  }
  return {
    destinatarios,
    contatos,
    resumo: {
      leads: leads.length,
      destinatarios: destinatarios.length,
      sem_whatsapp: semWhatsapp,
      repetidos,
      pediram_para_parar: pararam,
      dentro_da_janela: dentro,
      fora_da_janela: destinatarios.length - dentro,
      amostra: destinatarios.slice(0, 5).map((d) => ({ nome: d.nome, phone: d.phone })),
    },
  };
}

/** Cria os contatos que faltam e devolve todos, por número. */
export async function garantirContatos(db: WaDb, ownerId: string, destinatarios: Destinatario[], existentes?: Map<string, ContatoLinha>): Promise<Map<string, ContatoLinha>> {
  const mapa = existentes ?? (await contatosPorNumero(db, ownerId, destinatarios.map((d) => d.match_key)));
  const novos = destinatarios.filter((d) => !mapa.has(d.match_key));
  for (let i = 0; i < novos.length; i += 500) {
    const { error } = await db.from("wa_contatos").upsert(
      novos.slice(i, i + 500).map((d) => ({
        owner_id: ownerId,
        phone: d.phone,
        match_key: d.match_key,
        nome: d.nome,
        lead_id: d.lead_id,
        // O lead deixou o WhatsApp num formulário ou foi cadastrado no CRM: a origem fica registrada.
        opt_in_at: d.criado_em,
        opt_in_origem: d.origem || "crm",
      })),
      { onConflict: "owner_id,match_key", ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
  }
  if (novos.length) {
    const criados = await contatosPorNumero(db, ownerId, novos.map((d) => d.match_key));
    criados.forEach((c, k) => mapa.set(k, c));
  }
  return mapa;
}

export interface LinhaFunil {
  status: string;
  enviada_em: string | null;
  wa_contatos?: { last_inbound_at: string | null } | { last_inbound_at: string | null }[] | null;
}

/** Funil de um conjunto de mensagens de saída. "Respondidas": o lead escreveu depois do envio. */
export function funilDe(linhas: LinhaFunil[]) {
  const f = { total: linhas.length, na_fila: 0, aguardando_aprovacao: 0, enviadas: 0, entregues: 0, lidas: 0, respondidas: 0, falhas: 0, puladas: 0 };
  for (const l of linhas) {
    if (l.status === "fila" || l.status === "processando") f.na_fila++;
    else if (l.status === "aguardando_aprovacao") f.aguardando_aprovacao++;
    else if (l.status === "falhou") f.falhas++;
    else if (l.status === "pulada" || l.status === "cancelada") f.puladas++;
    if (["simulada", "enviada", "entregue", "lida"].includes(l.status)) {
      f.enviadas++;
      if (l.status === "entregue" || l.status === "lida") f.entregues++;
      if (l.status === "lida") f.lidas++;
      const contato = Array.isArray(l.wa_contatos) ? l.wa_contatos[0] : l.wa_contatos;
      if (contato?.last_inbound_at && l.enviada_em && new Date(contato.last_inbound_at) > new Date(l.enviada_em)) f.respondidas++;
    }
  }
  return f;
}
