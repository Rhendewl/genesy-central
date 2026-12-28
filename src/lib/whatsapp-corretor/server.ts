// Meu WhatsApp: acesso e leitura do painel. O corretor vê e configura o próprio;
// dono, admin e sócio veem e editam o de qualquer pessoa da equipe (?corretor=<perfil>).

import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { isAdministrativeMember } from "@/lib/user-access";
import { hasCrmAccess } from "@/lib/module-permissions";
import { AstraCallsAdmin, astraAdminConfig } from "@/lib/whatsapp-nurture/astracalls";
import type { CorretorDb } from "./engine";
import { MODELO_COLUNAS, apresentacaoPadrao, chaveDoFormulario, linhaParaModelo, type Modelo } from "./rules";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function erro(mensagem: string, status = 500) {
  return NextResponse.json({ error: mensagem }, { status });
}

export interface Pessoa { id: string; full_name: string; auth_user_id: string | null; role: string; is_active: boolean }

export interface ContextoCorretor {
  db: CorretorDb;
  ownerId: string;
  admin: boolean;
  /** Perfil de quem está logado. */
  eu: Pessoa;
  /** Perfil cuja configuração está sendo vista (o próprio, ou outro se for admin). */
  alvo: Pessoa;
}

export async function contextoCorretor(alvoId?: string | null): Promise<ContextoCorretor | { response: NextResponse }> {
  const session = await createServerSupabaseClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) return { response: erro("Faça login novamente.", 401) };
  const db = createAdminSupabaseClientSemCache();
  const { data } = await db.from("user_profiles").select("id, owner_id, full_name, auth_user_id, role, job_title, is_active, permissions").eq("auth_user_id", user.id);
  const perfil = (data ?? []).find((p) => p.is_active) ?? null;
  if (!perfil) return { response: erro("Seu perfil não está ativo.", 403) };
  const admin = isAdministrativeMember(perfil, perfil.owner_id === user.id);
  if (!hasCrmAccess(perfil.permissions as string[] | null, admin)) return { response: erro("Seu perfil não tem acesso ao CRM.", 403) };
  const eu: Pessoa = { id: perfil.id, full_name: perfil.full_name, auth_user_id: perfil.auth_user_id, role: perfil.role, is_active: perfil.is_active };
  let alvo = eu;
  if (alvoId && alvoId !== eu.id) {
    if (!admin) return { response: erro("Só administradores veem o WhatsApp de outra pessoa.", 403) };
    if (!UUID.test(alvoId)) return { response: erro("Pessoa inválida.", 400) };
    const { data: outro } = await db.from("user_profiles").select("id, full_name, auth_user_id, role, is_active").eq("id", alvoId).eq("owner_id", perfil.owner_id).maybeSingle();
    if (!outro) return { response: erro("Pessoa não encontrada na equipe.", 404) };
    alvo = outro as Pessoa;
  }
  return { db, ownerId: perfil.owner_id as string, admin, eu, alvo };
}

export function astraAdmin(): AstraCallsAdmin | null {
  const config = astraAdminConfig();
  return config ? new AstraCallsAdmin(config) : null;
}

export interface ConexaoPainel {
  sessao: boolean;
  numero: string | null;
  estado: "desconectado" | "aguardando" | "conectado";
  ativo: boolean;
  conectado_em: string | null;
  ultimo_erro: string | null;
}

export async function carregarConexao(db: CorretorDb, profileId: string): Promise<ConexaoPainel & { sessao_id: string | null }> {
  const { data } = await db.from("wa_corretor_conexoes").select("sessao_id, numero, estado, ativo, conectado_em, ultimo_erro").eq("profile_id", profileId).maybeSingle();
  const r = (data ?? {}) as Record<string, unknown>;
  const estado = r.estado === "conectado" || r.estado === "aguardando" ? r.estado : "desconectado";
  return {
    sessao_id: (r.sessao_id as string | null) ?? null,
    sessao: Boolean(r.sessao_id),
    numero: (r.numero as string | null) ?? null,
    estado,
    ativo: r.ativo === true,
    conectado_em: (r.conectado_em as string | null) ?? null,
    ultimo_erro: (r.ultimo_erro as string | null) ?? null,
  };
}

/** Conta principal do AstraCalls (a do dono): a mesma do grupo e das rotinas. */
export function sessaoPrincipal(): string | null {
  return (process.env.ASTRACALLS_SESSION_ID ?? "").trim() || null;
}

export function ehDono(ownerId: string, pessoa: Pessoa) {
  return pessoa.auth_user_id === ownerId;
}

/**
 * O dono não tem uma segunda conta: o "Meu WhatsApp" dele é a conta principal
 * (ASTRACALLS_SESSION_ID), a mesma que posta no grupo e manda as rotinas. Assim,
 * conectar num lugar conecta em todos. Garante a linha apontando para ela.
 */
export async function vincularSessaoDoDono(db: CorretorDb, ownerId: string, pessoa: Pessoa): Promise<string | null> {
  const principal = sessaoPrincipal();
  if (!principal || !ehDono(ownerId, pessoa)) return null;
  const atual = await carregarConexao(db, pessoa.id);
  if (atual.sessao_id !== principal) {
    await db.from("wa_corretor_conexoes").upsert({
      profile_id: pessoa.id, owner_id: ownerId, sessao_id: principal, estado: atual.sessao_id ? atual.estado : "desconectado", updated_at: new Date().toISOString(),
    }, { onConflict: "profile_id" });
  }
  return principal;
}

/** Garante a conta do corretor no AstraCalls (cria na primeira conexão). */
export async function garantirSessao(db: CorretorDb, astra: AstraCallsAdmin, ownerId: string, pessoa: Pessoa): Promise<string> {
  const principal = await vincularSessaoDoDono(db, ownerId, pessoa);
  if (principal) return principal;
  const atual = await carregarConexao(db, pessoa.id);
  if (atual.sessao_id) {
    const existe = (await astra.listar()).some((s) => s.id === atual.sessao_id);
    if (existe) return atual.sessao_id;
  }
  const sessaoId = await astra.criar(`Corretor · ${pessoa.full_name}`.slice(0, 60));
  const { error } = await db.from("wa_corretor_conexoes").upsert({
    profile_id: pessoa.id, owner_id: ownerId, sessao_id: sessaoId, estado: "aguardando", numero: null, updated_at: new Date().toISOString(),
  }, { onConflict: "profile_id" });
  if (error) throw new Error(error.message);
  return sessaoId;
}

export async function listarModelos(db: CorretorDb, profileId: string): Promise<Modelo[]> {
  const { data, error } = await db.from("wa_corretor_modelos").select(MODELO_COLUNAS).eq("profile_id", profileId).order("padrao", { ascending: false }).order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(linhaParaModelo);
}

export interface FormularioVisto { chave: string; nome: string; origem: "Meta" | "Genesy" | "Outro"; leads: number; ultimo: string }

/**
 * Todos os formulários da conta: os da Genesy (`forms`), os do Meta já cadastrados
 * (`meta_form_subscriptions`) e qualquer outro que tenha trazido lead em 180 dias.
 * "leads" conta os leads da pessoa (ou da conta, para o dono) em 180 dias.
 */
export async function formulariosDoCorretor(db: CorretorDb, ownerId: string, pessoa: Pessoa): Promise<FormularioVisto[]> {
  const desde = new Date(Date.now() - 180 * 86_400_000).toISOString();
  const [genesy, meta, leadsConta] = await Promise.all([
    db.from("forms").select("id, name").eq("user_id", ownerId).is("deleted_at", null),
    db.from("meta_form_subscriptions").select("form_id, form_name").eq("user_id", ownerId),
    db.from("leads").select("form_id, form_name, assigned_to, created_at").eq("user_id", ownerId).gte("created_at", desde).order("created_at", { ascending: false }).limit(10000),
  ]);
  const mapa = new Map<string, FormularioVisto>();
  const incluir = (form: { form_id: string | null; form_name: string | null }, origem: FormularioVisto["origem"]) => {
    const chave = chaveDoFormulario(form);
    if (!chave) return null;
    const atual = mapa.get(chave);
    if (atual) {
      if (atual.origem === "Outro") atual.origem = origem;
      if ((!atual.nome || atual.nome === form.form_id) && form.form_name) atual.nome = form.form_name.trim();
      return atual;
    }
    const item: FormularioVisto = { chave, nome: (form.form_name || form.form_id || "Formulário").trim(), origem, leads: 0, ultimo: "" };
    mapa.set(chave, item);
    return item;
  };
  for (const f of (genesy.data ?? []) as { id: string; name: string | null }[]) incluir({ form_id: f.id, form_name: f.name }, "Genesy");
  for (const f of (meta.data ?? []) as { form_id: string; form_name: string | null }[]) incluir({ form_id: f.form_id, form_name: f.form_name }, "Meta");
  const dono = pessoa.auth_user_id === ownerId;
  for (const l of (leadsConta.data ?? []) as { form_id: string | null; form_name: string | null; assigned_to: string | null; created_at: string }[]) {
    const item = incluir(l, "Outro");
    if (!item) continue;
    if (!item.ultimo) item.ultimo = l.created_at;
    if (dono || l.assigned_to === pessoa.id) item.leads++;
  }
  // Primeiro os que trazem lead para a pessoa, depois os mais recentes, depois por nome.
  return Array.from(mapa.values()).sort((a, b) =>
    Number(b.leads > 0) - Number(a.leads > 0) || b.ultimo.localeCompare(a.ultimo) || a.nome.localeCompare(b.nome, "pt-BR"));
}

export interface EnvioPainel { id: string; lead_id: string; lead_nome: string | null; status: string; motivo: string | null; modelo_id: string | null; created_at: string; enviada_em: string | null }

export async function ultimosEnvios(db: CorretorDb, profileId: string): Promise<EnvioPainel[]> {
  const { data } = await db.from("wa_corretor_envios").select("id, lead_id, lead_nome, status, motivo, modelo_id, created_at, enviada_em").eq("profile_id", profileId).order("created_at", { ascending: false }).limit(30);
  return (data ?? []) as EnvioPainel[];
}

/** Para o admin: quem da equipe tem o WhatsApp conectado e quantas respostas saíram em 7 dias. */
export async function resumoDaEquipe(db: CorretorDb, ownerId: string) {
  const [{ data: pessoas }, { data: conexoes }, { data: envios }] = await Promise.all([
    db.from("user_profiles").select("id, full_name, role, is_active, auth_user_id").eq("owner_id", ownerId).eq("is_active", true).order("full_name"),
    db.from("wa_corretor_conexoes").select("profile_id, estado, ativo, numero").eq("owner_id", ownerId),
    db.from("wa_corretor_envios").select("profile_id, status").eq("owner_id", ownerId).gte("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString()).limit(5000),
  ]);
  const porPessoa = new Map(((conexoes ?? []) as { profile_id: string; estado: string; ativo: boolean; numero: string | null }[]).map((c) => [c.profile_id, c]));
  const enviadas = new Map<string, number>();
  for (const e of (envios ?? []) as { profile_id: string; status: string }[]) {
    if (e.status === "enviada") enviadas.set(e.profile_id, (enviadas.get(e.profile_id) ?? 0) + 1);
  }
  return ((pessoas ?? []) as { id: string; full_name: string; role: string; auth_user_id: string | null }[]).map((p) => ({
    id: p.id,
    nome: p.full_name,
    dono: p.auth_user_id === ownerId,
    estado: porPessoa.get(p.id)?.estado ?? "desconectado",
    ativo: porPessoa.get(p.id)?.ativo ?? false,
    numero: porPessoa.get(p.id)?.numero ?? null,
    enviadas_7d: enviadas.get(p.id) ?? 0,
  }));
}

export function apresentacaoDe(pessoa: Pessoa) {
  return apresentacaoPadrao(pessoa.full_name);
}
