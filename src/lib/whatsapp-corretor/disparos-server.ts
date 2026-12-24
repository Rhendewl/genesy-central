// Disparos pelo WhatsApp do usuário: montagem do público e leitura para o painel.

import { carregarLeadsDoPublico, destinatariosDosLeads, type LeadDoPublico } from "@/lib/whatsapp-central/server";
import type { WaFiltros } from "@/lib/whatsapp-central/types";
import { phoneMatchKey } from "@/lib/whatsapp-nurture/rules";
import type { CorretorDb } from "./engine";
import type { Pessoa } from "./server";
import { DISPARO_COLUNAS, ITEM_COLUNAS, MAX_DESTINATARIOS, REPETIDO_DIAS, linhaParaDisparo, linhaParaItem, variacaoDoItem, type Disparo, type Item, type Selecao } from "./disparos-rules";

/** Quem não é dono da conta só alcança os próprios leads (onde é o responsável). */
export function filtrosComEscopo(filtros: WaFiltros, ownerId: string, pessoa: Pessoa): WaFiltros {
  if (pessoa.auth_user_id === ownerId) return filtros;
  return { ...filtros, responsaveis: [pessoa.id] };
}

export interface Destinatario { lead_id: string; nome: string; telefone: string; match_key: string }

export interface Publico {
  destinatarios: Destinatario[];
  leads: number;
  sem_whatsapp: number;
  repetidos: number;
  recentes: number;
  amostra: { nome: string; telefone: string }[];
}

function passaNaSelecao(lead: LeadDoPublico, s: Selecao, agora: Date) {
  if (s.modo === "periodo") {
    const dia = new Date(lead.created_at).toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
    if ((s.de && dia < s.de) || (s.ate && dia > s.ate)) return false;
  }
  if (s.modo === "parados" && s.dias) {
    const ultimo = new Date(lead.updated_at ?? lead.created_at).getTime();
    if (agora.getTime() - ultimo < s.dias * 86_400_000) return false;
  }
  return true;
}

/** Leads que recebem, já sem repetidos, sem número inválido e (se pedido) sem quem recebeu há pouco. */
export async function montarPublico(db: CorretorDb, ownerId: string, pessoa: Pessoa, s: Selecao, agora = new Date()): Promise<Publico> {
  let leads: LeadDoPublico[];
  if (s.modo === "manual") {
    if (!s.lead_ids.length) leads = [];
    else {
      let q = db.from("leads").select("id, name, contact, pipeline_id, stage_id, perfil, tags, source, origin_id, campaign_name, assigned_to, created_at, updated_at").eq("user_id", ownerId).in("id", s.lead_ids.slice(0, MAX_DESTINATARIOS));
      if (pessoa.auth_user_id !== ownerId) q = q.eq("assigned_to", pessoa.id);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      leads = (data ?? []) as LeadDoPublico[];
    }
  } else {
    const filtros = filtrosComEscopo(s.filtros, ownerId, pessoa);
    // Por período e por parados os filtros do CRM são opcionais; os outros modos exigem o seu.
    leads = (await carregarLeadsDoPublico(db, ownerId, filtros)).filter((l) => passaNaSelecao(l, s, agora));
  }
  const { destinatarios, semWhatsapp, repetidos } = destinatariosDosLeads(leads);
  let lista: Destinatario[] = destinatarios.map((d) => ({ lead_id: d.lead_id, nome: d.nome, telefone: d.phone, match_key: d.match_key }));
  let recentes = 0;
  if (s.pular_recentes && lista.length) {
    const desde = new Date(agora.getTime() - REPETIDO_DIAS * 86_400_000).toISOString();
    const [itens, respostas] = await Promise.all([
      db.from("wa_corretor_disparo_itens").select("telefone").eq("profile_id", pessoa.id).eq("status", "enviado").gte("enviado_em", desde).limit(5000),
      db.from("wa_corretor_envios").select("telefone").eq("profile_id", pessoa.id).eq("status", "enviada").gte("enviada_em", desde).limit(5000),
    ]);
    const ja = new Set([...(itens.data ?? []), ...(respostas.data ?? [])].map((r) => phoneMatchKey(String((r as { telefone: string | null }).telefone ?? ""))).filter(Boolean));
    const antes = lista.length;
    lista = lista.filter((d) => !ja.has(d.match_key));
    recentes = antes - lista.length;
  }
  lista = lista.slice(0, MAX_DESTINATARIOS);
  return {
    destinatarios: lista, leads: leads.length, sem_whatsapp: semWhatsapp, repetidos, recentes,
    amostra: lista.slice(0, 5).map((d) => ({ nome: d.nome, telefone: d.telefone })),
  };
}

export async function criarItens(db: CorretorDb, disparoId: string, profileId: string, destinatarios: Destinatario[], variacoes: number) {
  const linhas = destinatarios.map((d, i) => ({
    disparo_id: disparoId, profile_id: profileId, lead_id: d.lead_id, nome: d.nome || null, telefone: d.telefone,
    variacao: variacaoDoItem(i, Math.max(1, variacoes)), ordem: i, status: "fila",
  }));
  for (let i = 0; i < linhas.length; i += 500) {
    const { error } = await db.from("wa_corretor_disparo_itens").insert(linhas.slice(i, i + 500));
    if (error) throw new Error(error.message);
  }
  await db.from("wa_corretor_disparos").update({ total: linhas.length }).eq("id", disparoId);
}

export async function listarDisparos(db: CorretorDb, profileId: string): Promise<Disparo[]> {
  const { data, error } = await db.from("wa_corretor_disparos").select(DISPARO_COLUNAS).eq("profile_id", profileId).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(linhaParaDisparo);
}

export async function carregarDisparo(db: CorretorDb, profileId: string, id: string): Promise<Disparo | null> {
  const { data } = await db.from("wa_corretor_disparos").select(DISPARO_COLUNAS).eq("profile_id", profileId).eq("id", id).maybeSingle();
  return data ? linhaParaDisparo(data as Record<string, unknown>) : null;
}

export async function listarItens(db: CorretorDb, disparoId: string): Promise<Item[]> {
  const { data } = await db.from("wa_corretor_disparo_itens").select(ITEM_COLUNAS).eq("disparo_id", disparoId).order("ordem").limit(MAX_DESTINATARIOS);
  return ((data ?? []) as Record<string, unknown>[]).map(linhaParaItem);
}

/** Recalcula os contadores do disparo a partir dos itens e fecha quando não há mais fila. */
export async function atualizarContadores(db: CorretorDb, disparoId: string, agora: Date) {
  const { data } = await db.from("wa_corretor_disparo_itens").select("status").eq("disparo_id", disparoId).limit(MAX_DESTINATARIOS);
  const itens = (data ?? []) as { status: string }[];
  const conta = (s: string) => itens.filter((i) => i.status === s).length;
  const fila = conta("fila");
  const patch: Record<string, unknown> = { enviados: conta("enviado"), falhas: conta("falhou"), pulados: conta("pulado"), total: itens.length, updated_at: agora.toISOString() };
  if (fila === 0) { patch.status = "concluido"; patch.concluido_em = agora.toISOString(); }
  await db.from("wa_corretor_disparos").update(patch).eq("id", disparoId).in("status", ["enviando", "agendado", "pausado"]);
  return fila;
}

/** Leads para a escolha manual: busca por nome ou telefone, no escopo da pessoa. */
export async function buscarLeads(db: CorretorDb, ownerId: string, pessoa: Pessoa, termo: string) {
  let q = db.from("leads").select("id, name, contact, stage_id, created_at").eq("user_id", ownerId).order("created_at", { ascending: false }).limit(40);
  if (pessoa.auth_user_id !== ownerId) q = q.eq("assigned_to", pessoa.id);
  const t = termo.trim();
  if (t) q = /^\d{4,}$/.test(t.replace(/\D/g, "")) && !/[a-zA-Z]/.test(t) ? q.ilike("contact", `%${t.replace(/\D/g, "").slice(-8)}%`) : q.ilike("name", `%${t}%`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; name: string | null; contact: string | null; stage_id: string | null; created_at: string }[];
}
