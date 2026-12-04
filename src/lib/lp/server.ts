import { createHash, createHmac, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { unstable_noStore as semCache } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { isAdministrativeMember } from "@/lib/user-access";
import { decryptToken } from "@/lib/crypto";
import { LeadService } from "@/lib/crm/lead-service";
import { validateWebhookUrl } from "@/lib/forms/webhook-delivery";
import { lpUrlPublica } from "./host";
import { ehModelo, normalizarConteudo, normalizarMarca, type LpLead, type LpOrigem, type LpPagina, type LpPaginaPublica, type LpPasta, type LpResposta, type LpWebhookStatus } from "./types";

export type LpDb = ReturnType<typeof createAdminSupabaseClientSemCache>;

export const PAGINA_COLUNAS =
  "id, owner_id, pasta_id, slug, nome, modelo, conteudo, meta_pixel_id, meta_capi_token_encrypted, meta_test_event_code, webhook_url, webhook_segredo, crm_pipeline_id, crm_stage_id, publicado, created_at, updated_at";
export const LEAD_COLUNAS =
  "id, pagina_id, owner_id, nome, whatsapp, email, respostas, origem, evento_id, webhook_status, webhook_tentativas, webhook_codigo, webhook_erro, webhook_enviado_em, pixel_servidor, crm_lead_id, created_at";

export const LP_BUCKET = "lp-midia";
export const WEBHOOK_MAX_TENTATIVAS = 6;

export function erro(mensagem: string, status = 500) {
  return NextResponse.json({ error: mensagem }, { status });
}

/** Rotas do painel: só dono, admin ou sócio ativo da equipe. */
export async function requireLpAdmin(): Promise<{ db: LpDb; ownerId: string; userId: string } | { response: NextResponse }> {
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

type Linha = Record<string, unknown>;

export interface PaginaInterna extends LpPagina {
  owner_id: string;
  meta_capi_token_encrypted: string | null;
}

export function linhaParaPagina(row: Linha): PaginaInterna {
  const modelo = ehModelo(row.modelo) ? row.modelo : "lancamento";
  return {
    id: String(row.id),
    owner_id: String(row.owner_id),
    pasta_id: String(row.pasta_id),
    slug: String(row.slug ?? ""),
    nome: String(row.nome ?? ""),
    modelo,
    conteudo: normalizarConteudo(row.conteudo, modelo),
    meta_pixel_id: (row.meta_pixel_id as string | null) || null,
    tem_capi_token: Boolean(row.meta_capi_token_encrypted),
    meta_capi_token_encrypted: (row.meta_capi_token_encrypted as string | null) || null,
    meta_test_event_code: (row.meta_test_event_code as string | null) || null,
    webhook_url: (row.webhook_url as string | null) || null,
    webhook_segredo: (row.webhook_segredo as string | null) || null,
    crm_pipeline_id: (row.crm_pipeline_id as string | null) ?? null,
    crm_stage_id: (row.crm_stage_id as string | null) ?? null,
    publicado: row.publicado === true,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

/** O que o painel recebe: sem o token cifrado. */
export function paginaParaPainel(p: PaginaInterna): LpPagina {
  const { owner_id: _dono, meta_capi_token_encrypted: _token, ...resto } = p;
  void _dono;
  void _token;
  return resto;
}

export function paginaPublica(p: LpPagina): LpPaginaPublica {
  return { slug: p.slug, modelo: p.modelo, conteudo: p.conteudo, meta_pixel_id: p.meta_pixel_id };
}

export const PASTA_COLUNAS = "id, owner_id, nome, agency_client_id, created_at, marca, meta_pixel_id, meta_capi_token_encrypted, webhook_url";

export interface PastaInterna extends LpPasta {
  meta_capi_token_encrypted: string | null;
}

export function linhaParaPastaInterna(row: Linha): PastaInterna {
  return {
    id: String(row.id),
    nome: String(row.nome ?? ""),
    agency_client_id: (row.agency_client_id as string | null) ?? null,
    created_at: String(row.created_at ?? ""),
    marca: normalizarMarca(row.marca),
    meta_pixel_id: (row.meta_pixel_id as string | null) || null,
    tem_capi_token: Boolean(row.meta_capi_token_encrypted),
    meta_capi_token_encrypted: (row.meta_capi_token_encrypted as string | null) || null,
    webhook_url: (row.webhook_url as string | null) || null,
  };
}

export function linhaParaPasta(row: Linha): LpPasta {
  const { meta_capi_token_encrypted: _token, ...resto } = linhaParaPastaInterna(row);
  void _token;
  return resto;
}

export async function pastaDoDono(db: LpDb, ownerId: string, id: string): Promise<PastaInterna | null> {
  const { data } = await db.from("lp_pastas").select(PASTA_COLUNAS).eq("owner_id", ownerId).eq("id", id).maybeSingle();
  return data ? linhaParaPastaInterna(data) : null;
}

/** Pixel, token e webhook que uma página nova herda da pasta do cliente. */
export function integracoesDaPasta(pasta: PastaInterna) {
  return {
    meta_pixel_id: pasta.meta_pixel_id,
    meta_capi_token_encrypted: pasta.meta_pixel_id ? pasta.meta_capi_token_encrypted : null,
    webhook_url: pasta.webhook_url,
    webhook_segredo: pasta.webhook_url ? novoSegredo() : null,
  };
}

export function linhaParaLead(row: Linha): LpLead {
  const status = row.webhook_status;
  return {
    id: String(row.id),
    pagina_id: String(row.pagina_id),
    nome: String(row.nome ?? ""),
    whatsapp: String(row.whatsapp ?? ""),
    email: (row.email as string | null) || null,
    respostas: Array.isArray(row.respostas) ? (row.respostas as LpResposta[]) : [],
    origem: (row.origem && typeof row.origem === "object" ? row.origem : {}) as LpOrigem,
    webhook_status: (status === "pendente" || status === "enviado" || status === "falhou" ? status : "sem_webhook") as LpWebhookStatus,
    webhook_tentativas: Number(row.webhook_tentativas ?? 0) || 0,
    webhook_codigo: (row.webhook_codigo as number | null) ?? null,
    webhook_erro: (row.webhook_erro as string | null) || null,
    webhook_enviado_em: (row.webhook_enviado_em as string | null) || null,
    pixel_servidor: (row.pixel_servidor as string | null) || null,
    created_at: String(row.created_at ?? ""),
  };
}

export async function paginaDoDono(db: LpDb, ownerId: string, id: string): Promise<PaginaInterna | null> {
  const { data } = await db.from("lp_paginas").select(PAGINA_COLUNAS).eq("owner_id", ownerId).eq("id", id).maybeSingle();
  return data ? linhaParaPagina(data) : null;
}

export async function paginaPorSlug(db: LpDb, slug: string): Promise<PaginaInterna | null> {
  semCache();
  const { data } = await db.from("lp_paginas").select(PAGINA_COLUNAS).eq("slug", slug).maybeSingle();
  if (!data || data.publicado !== true) return null;
  return linhaParaPagina(data);
}

// Leitura da página pública com cache curto em memória. A página é pedida a
// cada visita (e duas vezes por visita: título e corpo); sem isto, cada acesso
// espera uma ida ao banco antes do primeiro byte. Salvar no painel limpa a
// entrada na hora; os 30 segundos são só a rede de segurança. globalThis
// porque rotas e páginas do Next ficam em pacotes separados no mesmo processo.
const CACHE_MS = 30_000;
type EntradaCache = { ate: number; pagina: PaginaInterna | null };
const cachePublico: Map<string, EntradaCache> = ((globalThis as { __lpCache?: Map<string, EntradaCache> }).__lpCache ??= new Map());

export async function paginaPublicaRapida(slug: string): Promise<PaginaInterna | null> {
  semCache();
  const agora = Date.now();
  const guardada = cachePublico.get(slug);
  if (guardada && guardada.ate > agora) return guardada.pagina;
  const pagina = await paginaPorSlug(createAdminSupabaseClientSemCache(), slug);
  if (cachePublico.size > 2000) cachePublico.clear();
  cachePublico.set(slug, { ate: agora + CACHE_MS, pagina });
  return pagina;
}

export function limparCachePublico(...slugs: (string | null | undefined)[]) {
  for (const slug of slugs) if (slug) cachePublico.delete(slug);
}

export async function nomeDaPasta(db: LpDb, pastaId: string): Promise<string> {
  const { data } = await db.from("lp_pastas").select("nome").eq("id", pastaId).maybeSingle();
  return String(data?.nome ?? "");
}

export function novoSegredo(): string {
  return randomBytes(24).toString("base64url");
}

// ── Webhook (CRM do cliente) ─────────────────────────────────────────────────

export interface WebhookResultado {
  ok: boolean;
  codigo: number | null;
  erro: string | null;
}

export function corpoWebhook(pagina: PaginaInterna, cliente: string, lead: Pick<LpLead, "id" | "nome" | "whatsapp" | "email" | "respostas" | "origem" | "created_at">, teste = false) {
  const o = lead.origem ?? {};
  return {
    evento: "lead.criado",
    teste,
    id: lead.id,
    criado_em: lead.created_at,
    pagina: { id: pagina.id, nome: pagina.nome, endereco: lpUrlPublica(pagina.slug) },
    cliente,
    lead: {
      nome: lead.nome,
      whatsapp: lead.whatsapp,
      email: lead.email,
      respostas: lead.respostas,
    },
    // Campos repetidos no primeiro nível: a maioria dos CRMs mapeia melhor assim.
    nome: lead.nome,
    whatsapp: lead.whatsapp,
    email: lead.email,
    utm_source: o.utm_source ?? null,
    utm_medium: o.utm_medium ?? null,
    utm_campaign: o.utm_campaign ?? null,
    utm_content: o.utm_content ?? null,
    utm_term: o.utm_term ?? null,
    origem: o,
  };
}

/** Envia o corpo para o endereço do cliente. Assina com HMAC-SHA256 se houver segredo. */
export async function enviarWebhook(url: string | null, segredo: string | null, corpo: unknown): Promise<WebhookResultado> {
  let destino: URL;
  try {
    destino = await validateWebhookUrl(url);
  } catch (e) {
    return { ok: false, codigo: null, erro: e instanceof Error ? e.message : "Endereço inválido" };
  }
  const texto = JSON.stringify(corpo);
  const headers: Record<string, string> = { "Content-Type": "application/json", "User-Agent": "Genesy-LandingPages/1.0" };
  if (segredo) headers["X-Genesy-Signature"] = `sha256=${createHmac("sha256", segredo).update(texto).digest("hex")}`;
  try {
    const resposta = await fetch(destino, { method: "POST", headers, body: texto, redirect: "manual", signal: AbortSignal.timeout(8000) });
    if (resposta.status >= 200 && resposta.status < 300) return { ok: true, codigo: resposta.status, erro: null };
    const detalhe = (await resposta.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
    return { ok: false, codigo: resposta.status, erro: `O CRM respondeu ${resposta.status}${detalhe ? `: ${detalhe}` : ""}` };
  } catch (e) {
    const nome = e instanceof Error ? e.name : "";
    return { ok: false, codigo: null, erro: nome === "TimeoutError" || nome === "AbortError" ? "O CRM não respondeu em 8 segundos" : "Não foi possível conectar ao endereço" };
  }
}

/** Envia (ou reenvia) o lead ao webhook da página e grava o resultado. */
export async function entregarLead(db: LpDb, pagina: PaginaInterna, lead: LpLead, cliente?: string): Promise<WebhookResultado | null> {
  if (!pagina.webhook_url) return null;
  const nomeCliente = cliente ?? (await nomeDaPasta(db, pagina.pasta_id));
  const r = await enviarWebhook(pagina.webhook_url, pagina.webhook_segredo, corpoWebhook(pagina, nomeCliente, lead));
  await db
    .from("lp_leads")
    .update({
      webhook_status: r.ok ? "enviado" : "falhou",
      webhook_tentativas: lead.webhook_tentativas + 1,
      webhook_codigo: r.codigo,
      webhook_erro: r.erro,
      webhook_enviado_em: r.ok ? new Date().toISOString() : null,
    })
    .eq("id", lead.id);
  return r;
}

/** Cron: tenta de novo os envios que falharam nas últimas 48 horas. */
export async function reenviarPendentes(db: LpDb): Promise<{ tentados: number; enviados: number }> {
  const desde = new Date(Date.now() - 48 * 3600_000).toISOString();
  const { data } = await db
    .from("lp_leads")
    .select(LEAD_COLUNAS)
    .in("webhook_status", ["pendente", "falhou"])
    .lt("webhook_tentativas", WEBHOOK_MAX_TENTATIVAS)
    .gt("created_at", desde)
    .order("created_at")
    .limit(40);
  const leads = (data ?? []).map(linhaParaLead);
  if (!leads.length) return { tentados: 0, enviados: 0 };
  const ids = Array.from(new Set(leads.map((l) => l.pagina_id)));
  const { data: paginas } = await db.from("lp_paginas").select(PAGINA_COLUNAS).in("id", ids);
  const porId = new Map((paginas ?? []).map((p) => [String(p.id), linhaParaPagina(p)]));
  let enviados = 0;
  for (const lead of leads) {
    const pagina = porId.get(lead.pagina_id);
    if (!pagina?.webhook_url) continue;
    const r = await entregarLead(db, pagina, lead);
    if (r?.ok) enviados += 1;
  }
  return { tentados: leads.length, enviados };
}

// ── Pixel do Meta pelo servidor (API de Conversões) ──────────────────────────

const GRAPH = "https://graph.facebook.com/v21.0";
const sha256 = (valor: string) => createHash("sha256").update(valor).digest("hex");

/**
 * Manda o evento Lead pelo servidor com o mesmo event_id que o navegador usou
 * (o Meta junta os dois e conta uma vez só). Só roda se a página tiver token.
 */
export async function enviarLeadCapi(
  pagina: PaginaInterna,
  req: NextRequest,
  dados: { eventoId: string; nome: string; whatsapp: string; email: string | null; fbp: string | null; fbc: string | null; url: string | null },
): Promise<string | null> {
  if (!pagina.meta_pixel_id || !pagina.meta_capi_token_encrypted) return null;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
  const userData: Record<string, unknown> = { ph: [sha256(dados.whatsapp)] };
  if (ip) userData.client_ip_address = ip;
  const agente = req.headers.get("user-agent");
  if (agente) userData.client_user_agent = agente;
  if (dados.fbp) userData.fbp = dados.fbp;
  if (dados.fbc) userData.fbc = dados.fbc;
  if (dados.email) userData.em = [sha256(dados.email)];
  const partes = dados.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/\s+/).filter(Boolean);
  if (partes[0]) userData.fn = [sha256(partes[0])];
  if (partes.length > 1) userData.ln = [sha256(partes[partes.length - 1])];
  const corpo: Record<string, unknown> = {
    data: [
      {
        event_name: "Lead",
        event_time: Math.floor(Date.now() / 1000),
        event_id: dados.eventoId,
        action_source: "website",
        event_source_url: dados.url ?? lpUrlPublica(pagina.slug),
        user_data: userData,
      },
    ],
  };
  if (pagina.meta_test_event_code) corpo.test_event_code = pagina.meta_test_event_code;
  try {
    const token = decryptToken(pagina.meta_capi_token_encrypted);
    const resposta = await fetch(`${GRAPH}/${pagina.meta_pixel_id}/events?access_token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(8000),
    });
    if (resposta.ok) return "enviado";
    const json = (await resposta.json().catch(() => null)) as { error?: { message?: string } } | null;
    return `falhou: ${(json?.error?.message ?? `erro ${resposta.status}`).slice(0, 200)}`;
  } catch (e) {
    return `falhou: ${e instanceof Error ? e.message.slice(0, 200) : "sem conexão com o Meta"}`;
  }
}

// ── CRM da Genesy (opcional) ─────────────────────────────────────────────────

export async function enviarParaCrmGenesy(
  db: LpDb,
  pagina: PaginaInterna,
  cliente: string,
  lead: { nome: string; whatsapp: string; email: string | null; respostas: LpResposta[]; origem: LpOrigem },
): Promise<string | null> {
  if (!pagina.crm_stage_id) return null;
  try {
    const notas = [
      `Origem: Landing page — ${pagina.nome}${cliente ? ` (${cliente})` : ""}`,
      ...lead.respostas.map((r) => `${r.pergunta} ${r.resposta}`),
      lead.email ? `E-mail: ${lead.email}` : null,
      lead.origem.utm_campaign ? `Campanha: ${lead.origem.utm_campaign}` : null,
      lead.origem.utm_content ? `Anúncio: ${lead.origem.utm_content}` : null,
    ].filter(Boolean);
    const result = await new LeadService(db).createLead({
      user_id: pagina.owner_id,
      stageId: pagina.crm_stage_id,
      name: lead.nome,
      contact: lead.whatsapp,
      email: lead.email,
      source: "landing_page",
      origin_id: null,
      assigned_to: null,
      tags: [],
      notes: null,
      integration_notes: notas.join("\n"),
      deal_value: 0,
    });
    return result.ok ? result.leadId : null;
  } catch (e) {
    console.error("[landing-pages] falha ao criar lead no CRM", e);
    return null;
  }
}
