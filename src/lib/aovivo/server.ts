import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { isAdministrativeMember } from "@/lib/user-access";
import { LeadService } from "@/lib/crm/lead-service";
import type { AoVivoContador, AoVivoEvento, AoVivoLembretes, AoVivoRoteiroItem, AoVivoSessao, ChatMensagem, Fixado } from "./types";

export type AvDb = ReturnType<typeof createAdminSupabaseClientSemCache>;

export const EVENTO_COLUNAS =
  "id, slug, titulo, descricao, apresentador_nome, video_url, video_duracao_seg, tema_padrao, selo, lembretes, meta_pixel_id, webhook_chave, banner_url, beneficios, palavras_bloqueadas, contador, crm_pipeline_id, crm_stage_id, crm_origin_id, publicado, created_at, updated_at";
export const ROTEIRO_COLUNAS = "id, evento_id, segundo, tipo, autor_tipo, autor_profile_id, autor_extra_id, autor_nome, selo, texto, botao_texto, botao_url";

export function erro(mensagem: string, status = 500) {
  return NextResponse.json({ error: mensagem }, { status });
}

/** Rotas do painel: só dono, admin ou sócio ativo da equipe. */
export async function requireAoVivoAdmin(): Promise<
  { db: AvDb; ownerId: string; userId: string; nome: string } | { response: NextResponse }
> {
  const session = await createServerSupabaseClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return { response: erro("Não autenticado", 401) };
  const db = createAdminSupabaseClientSemCache();
  const { data } = await db
    .from("user_profiles")
    .select("owner_id, role, job_title, is_active, full_name")
    .eq("auth_user_id", user.id);
  const profile = (data ?? []).find((item) => item.is_active) ?? null;
  if (!profile || !isAdministrativeMember(profile, profile.owner_id === user.id)) {
    return { response: erro("Acesso restrito a administradores", 403) };
  }
  return { db, ownerId: profile.owner_id as string, userId: user.id, nome: String(profile.full_name ?? "").trim() || "Equipe" };
}

function texto(v: unknown, max: number, padrao = ""): string {
  return typeof v === "string" ? v.trim().slice(0, max) : padrao;
}

function inteiro(v: unknown, min: number, max: number, padrao: number): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
}

export function slugificar(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function linhaParaEvento(row: Record<string, unknown>): AoVivoEvento {
  return {
    id: String(row.id),
    slug: String(row.slug ?? ""),
    titulo: String(row.titulo ?? ""),
    descricao: String(row.descricao ?? ""),
    apresentador_nome: String(row.apresentador_nome ?? ""),
    video_url: String(row.video_url ?? ""),
    video_duracao_seg: Number(row.video_duracao_seg ?? 0) || 0,
    tema_padrao: row.tema_padrao === "escuro" ? "escuro" : "claro",
    selo: String(row.selo ?? ""),
    lembretes: normalizarLembretes(row.lembretes),
    meta_pixel_id: (row.meta_pixel_id as string | null) || null,
    webhook_chave: (row.webhook_chave as string | null) || null,
    banner_url: (row.banner_url as string | null) || null,
    beneficios: Array.isArray(row.beneficios) ? row.beneficios.filter((b): b is string => typeof b === "string") : [],
    palavras_bloqueadas: String(row.palavras_bloqueadas ?? ""),
    contador: normalizarContador(row.contador),
    crm_pipeline_id: (row.crm_pipeline_id as string | null) ?? null,
    crm_stage_id: (row.crm_stage_id as string | null) ?? null,
    crm_origin_id: (row.crm_origin_id as string | null) ?? null,
    publicado: row.publicado === true,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

/** Campos editáveis do evento (PATCH). Só o que veio no corpo. */
export function camposEvento(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if ("titulo" in body) out.titulo = texto(body.titulo, 160);
  if ("descricao" in body) out.descricao = texto(body.descricao, 2000);
  if ("apresentador_nome" in body) out.apresentador_nome = texto(body.apresentador_nome, 80);
  if ("video_url" in body) out.video_url = texto(body.video_url, 1000);
  if ("video_duracao_seg" in body) out.video_duracao_seg = inteiro(body.video_duracao_seg, 0, 6 * 3600, 0);
  if ("tema_padrao" in body) out.tema_padrao = body.tema_padrao === "escuro" ? "escuro" : "claro";
  if ("selo" in body) out.selo = texto(body.selo, 24);
  if ("lembretes" in body) out.lembretes = normalizarLembretes(body.lembretes);
  if ("banner_url" in body) {
    const url = texto(body.banner_url, 1000);
    out.banner_url = /^https:\/\//i.test(url) ? url : null;
  }
  if ("beneficios" in body) {
    out.beneficios = Array.isArray(body.beneficios)
      ? body.beneficios.map((b) => texto(b, 160)).filter(Boolean).slice(0, 10)
      : [];
  }
  if ("palavras_bloqueadas" in body) out.palavras_bloqueadas = texto(body.palavras_bloqueadas, 50000);
  if ("contador" in body) out.contador = normalizarContador(body.contador);
  if ("meta_pixel_id" in body) {
    const id = texto(body.meta_pixel_id, 30).replace(/\D/g, "");
    out.meta_pixel_id = id || null;
  }
  if ("publicado" in body) out.publicado = body.publicado === true;
  if ("slug" in body) out.slug = slugificar(String(body.slug ?? ""));
  return out;
}

/** Confere se a origem do CRM é da conta (criada pelo dono ou por alguém da equipe). */
export async function origemDaConta(db: AvDb, ownerId: string, originId: string): Promise<boolean> {
  const { data: origem } = await db.from("crm_lead_origins").select("id, user_id").eq("id", originId).maybeSingle();
  if (!origem) return false;
  if (origem.user_id === ownerId) return true;
  const { data: membro } = await db.from("user_profiles").select("id").eq("owner_id", ownerId).eq("auth_user_id", origem.user_id).limit(1).maybeSingle();
  return Boolean(membro);
}

export function normalizarContador(raw: unknown): AoVivoContador {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { mostrar: c.mostrar !== false, minimo: inteiro(c.minimo, 0, 10000, 0) };
}

export function normalizarLembretes(raw: unknown): AoVivoLembretes {
  const l = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const flag = (v: unknown, padrao: boolean) => (typeof v === "boolean" ? v : padrao);
  return {
    ativo: flag(l.ativo, false),
    confirmacao: flag(l.confirmacao, true),
    dia: flag(l.dia, true),
    hora: flag(l.hora, true),
    inicio: flag(l.inicio, true),
  };
}

export function linhaParaRoteiro(row: Record<string, unknown>): AoVivoRoteiroItem {
  const tipo = row.tipo === "fixar" || row.tipo === "desafixar" ? row.tipo : "mensagem";
  return {
    id: String(row.id),
    evento_id: String(row.evento_id),
    segundo: Number(row.segundo ?? 0) || 0,
    tipo,
    autor_tipo: row.autor_tipo === "membro" || row.autor_tipo === "extra" ? row.autor_tipo : "apresentador",
    autor_profile_id: (row.autor_profile_id as string | null) ?? null,
    autor_extra_id: (row.autor_extra_id as string | null) ?? null,
    autor_nome: String(row.autor_nome ?? ""),
    selo: (row.selo as string | null) || null,
    texto: String(row.texto ?? ""),
    botao_texto: (row.botao_texto as string | null) || null,
    botao_url: (row.botao_url as string | null) || null,
  };
}

/**
 * Valida um item do roteiro vindo do painel. O autor é o apresentador do
 * evento, alguém ativo da equipe da conta (com login) ou um membro da equipe
 * cadastrado só pelo nome (sem login).
 */
export async function validarRoteiro(
  db: AvDb,
  ownerId: string,
  evento: AoVivoEvento,
  body: Record<string, unknown>,
): Promise<{ ok: true; row: Record<string, unknown> } | { ok: false; error: string }> {
  const tipo = body.tipo === "fixar" || body.tipo === "desafixar" ? body.tipo : "mensagem";
  const segundo = inteiro(body.segundo, 0, 6 * 3600, -1);
  if (segundo < 0) return { ok: false, error: "Informe o minuto do vídeo" };
  const msg = texto(body.texto, 500);
  if (tipo !== "desafixar" && !msg) return { ok: false, error: "Escreva a mensagem" };

  let autorTipo: "apresentador" | "membro" | "extra" = "apresentador";
  let autorNome = evento.apresentador_nome || "Apresentador";
  let autorProfileId: string | null = null;
  let autorExtraId: string | null = null;
  if (body.autor_tipo === "extra") {
    const extraId = typeof body.autor_extra_id === "string" ? body.autor_extra_id : "";
    const { data: extra } = await db
      .from("aovivo_equipe_extra")
      .select("id, nome")
      .eq("id", extraId)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (!extra) return { ok: false, error: "Escolha um nome da equipe" };
    autorTipo = "extra";
    autorNome = String(extra.nome).trim();
    autorExtraId = String(extra.id);
  } else if (body.autor_tipo === "membro") {
    const profileId = typeof body.autor_profile_id === "string" ? body.autor_profile_id : "";
    const { data: membro } = await db
      .from("user_profiles")
      .select("id, full_name, is_active")
      .eq("id", profileId)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (!membro || !membro.is_active) return { ok: false, error: "Escolha alguém da equipe com login ativo" };
    autorTipo = "membro";
    autorNome = String(membro.full_name ?? "").trim() || "Equipe";
    autorProfileId = String(membro.id);
  }

  const selo = body.selo === "Equipe" || body.selo === "Apresentador" ? body.selo : null;
  let botaoUrl: string | null = null;
  if (tipo === "fixar") {
    const url = texto(body.botao_url, 1000);
    if (url) {
      if (!/^https:\/\//i.test(url)) return { ok: false, error: "O link do botão precisa começar com https://" };
      botaoUrl = url;
    }
  }
  return {
    ok: true,
    row: {
      evento_id: evento.id,
      segundo,
      tipo,
      autor_tipo: autorTipo,
      autor_profile_id: autorProfileId,
      autor_extra_id: autorExtraId,
      autor_nome: autorNome,
      selo,
      texto: tipo === "desafixar" ? "" : msg,
      botao_texto: tipo === "fixar" ? texto(body.botao_texto, 60) || null : null,
      botao_url: botaoUrl,
    },
  };
}

export interface MembroExtra {
  id: string;
  nome: string;
}

export async function carregarEquipeExtra(db: AvDb, ownerId: string): Promise<MembroExtra[]> {
  const { data } = await db.from("aovivo_equipe_extra").select("id, nome").eq("owner_id", ownerId).order("nome").limit(200);
  return (data ?? []).map((r) => ({ id: String(r.id), nome: String(r.nome) }));
}

export async function carregarEventoDoDono(db: AvDb, ownerId: string, id: string): Promise<AoVivoEvento | null> {
  const { data } = await db.from("aovivo_eventos").select(EVENTO_COLUNAS).eq("owner_id", ownerId).eq("id", id).maybeSingle();
  return data ? linhaParaEvento(data) : null;
}

export async function carregarRoteiro(db: AvDb, eventoId: string): Promise<AoVivoRoteiroItem[]> {
  const { data } = await db.from("aovivo_roteiro").select(ROTEIRO_COLUNAS).eq("evento_id", eventoId).order("segundo");
  return (data ?? []).map(linhaParaRoteiro);
}

export function novoToken(): string {
  return randomBytes(18).toString("base64url");
}

/** Próxima sessão do evento que ainda não terminou (a que está no ar conta). */
export async function proximaSessao(db: AvDb, eventoId: string, agoraMs = Date.now()): Promise<AoVivoSessao | null> {
  const { data } = await db
    .from("aovivo_sessoes")
    .select("id, evento_id, inicio, fim")
    .eq("evento_id", eventoId)
    .gt("fim", new Date(agoraMs).toISOString())
    .order("inicio")
    .limit(1)
    .maybeSingle();
  return (data as AoVivoSessao | null) ?? null;
}

/** Telefone brasileiro só com dígitos e DDI 55. */
export function telefoneNormalizado(valor: string): string {
  let d = valor.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d;
}

/** DDD + 8 últimos dígitos: ignora o nono dígito na comparação. */
export function chaveTelefone(valor: string | null | undefined): string {
  const d = telefoneNormalizado(String(valor ?? ""));
  return d.length >= 12 ? `${d.slice(2, 4)}${d.slice(-8)}` : d;
}

/** Nota no lead do CRM (perguntas feitas na transmissão). Nunca lança erro. */
export async function notaNoLead(db: AvDb, ownerId: string, leadId: string | null, corpo: string) {
  if (!leadId) return;
  try {
    await db.from("crm_lead_notes").insert({ lead_id: leadId, owner_id: ownerId, author_name: "Ao Vivo", body: corpo.slice(0, 9000) });
  } catch (e) {
    console.error("[ao-vivo] falha ao gravar nota no lead", e);
  }
}

/** Cria o lead no CRM, se o evento tiver etapa configurada. Não bloqueia a inscrição. */
export async function enviarParaCrm(
  db: AvDb,
  ownerId: string,
  evento: AoVivoEvento,
  pessoa: { nome: string; whatsapp: string; email: string | null; sessaoRotulo: string },
): Promise<string | null> {
  if (!evento.crm_stage_id) return null;
  try {
    const result = await new LeadService(db).createLead({
      user_id: ownerId,
      stageId: evento.crm_stage_id,
      name: pessoa.nome,
      contact: pessoa.whatsapp,
      email: pessoa.email,
      source: "ao_vivo",
      origin_id: evento.crm_origin_id,
      assigned_to: null,
      tags: [],
      notes: null,
      integration_notes: [`Origem: Ao Vivo — ${evento.titulo}`, `Sessão: ${pessoa.sessaoRotulo}`, pessoa.email ? `E-mail: ${pessoa.email}` : null]
        .filter(Boolean)
        .join("\n"),
      deal_value: 0,
    });
    return result.ok ? result.leadId : null;
  } catch (e) {
    console.error("[ao-vivo] falha ao criar lead no CRM", e);
    return null;
  }
}

// ── Chat da sessão (usado pela sala pública e pela sala de controle) ─────────

export interface FeedSessao {
  mensagens: ChatMensagem[];
  fixado: Fixado | null;
  presentes: number;
}

const JANELA_PRESENCA_MS = 45_000;

/**
 * Junta as mensagens reais da sessão com as do roteiro que já "aconteceram"
 * (segundo do roteiro ≤ tempo decorrido). As do roteiro ganham o horário
 * inicio + segundo, então aparecem para todos no mesmo ponto do vídeo.
 */
export async function montarFeed(
  db: AvDb,
  sessao: AoVivoSessao,
  roteiro: AoVivoRoteiroItem[],
  opcoes: { agoraMs: number; desdeMs: number | null; painel?: boolean; inscricaoId?: string | null },
): Promise<FeedSessao> {
  const inicioMs = Date.parse(sessao.inicio);
  const decorrido = Math.floor((opcoes.agoraMs - inicioMs) / 1000);
  // Margem de 15 s para não perder mensagens gravadas no meio de uma consulta.
  const desdeIso = opcoes.desdeMs ? new Date(opcoes.desdeMs - 15_000).toISOString() : null;

  let consulta = db
    .from("aovivo_mensagens")
    .select("id, inscricao_id, autor_nome, autor_tipo, selo, texto, oculta, created_at")
    .eq("sessao_id", sessao.id)
    .eq("tipo", "chat")
    .order("created_at", { ascending: false })
    .limit(150);
  if (desdeIso) consulta = consulta.gt("created_at", desdeIso);
  const [{ data: reais }, { count: presentes }] = await Promise.all([
    consulta,
    db
      .from("aovivo_inscricoes")
      .select("id", { count: "exact", head: true })
      .eq("sessao_id", sessao.id)
      .gt("ultimo_ping", new Date(opcoes.agoraMs - JANELA_PRESENCA_MS).toISOString()),
  ]);

  // Mensagem com palavra bloqueada: só quem enviou (e o painel) vê.
  const mensagens: ChatMensagem[] = (reais ?? [])
    .filter((m) => !m.oculta || opcoes.painel || (opcoes.inscricaoId && m.inscricao_id === opcoes.inscricaoId))
    .map((m) => ({
      id: String(m.id),
      autor: String(m.autor_nome ?? ""),
      selo: (m.selo as string | null) || null,
      texto: String(m.texto ?? ""),
      em: String(m.created_at),
      ...(opcoes.inscricaoId && m.inscricao_id === opcoes.inscricaoId ? { minha: true } : {}),
      ...(opcoes.painel && m.oculta ? { oculta: true } : {}),
    }));

  let fixado: Fixado | null = null;
  for (const item of roteiro) {
    if (item.segundo > decorrido) break;
    if (item.tipo === "fixar") fixado = { autor: item.autor_nome, texto: item.texto, botaoTexto: item.botao_texto, botaoUrl: item.botao_url };
    else if (item.tipo === "desafixar") fixado = null;
    else {
      const emMs = inicioMs + item.segundo * 1000;
      if (opcoes.desdeMs && emMs <= opcoes.desdeMs - 15_000) continue;
      mensagens.push({
        id: `r-${item.id}`,
        autor: item.autor_nome,
        selo: item.selo,
        texto: item.texto,
        em: new Date(emMs).toISOString(),
        ...(opcoes.painel ? { programada: true } : {}),
      });
    }
  }

  mensagens.sort((a, b) => a.em.localeCompare(b.em));
  return { mensagens: mensagens.slice(-200), fixado, presentes: presentes ?? 0 };
}
