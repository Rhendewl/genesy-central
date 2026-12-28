// Central do WhatsApp — API oficial da Meta (WhatsApp Cloud API).
//
// Este arquivo só fala com a Meta e traduz formatos. Regras de quando enviar
// ficam em rules.ts; fila e automações, em engine.ts.

import { primeiroNome } from "./rules";
import type { WaMidia, WaMidiaTipo, WaModeloCategoria, WaModeloStatus } from "./types";

export const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v24.0";
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

export interface Conexao {
  wabaId: string;
  phoneNumberId: string;
  token: string;
}

export class MetaErro extends Error {
  constructor(message: string, public codigo: number | null, public httpStatus: number, public permanente: boolean) {
    super(message);
  }
}

/** Erros em que tentar de novo não adianta (permissão, parâmetro, política, número inválido). */
const TEMPORARIOS = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131048, 131056, 133004, 133016]);

async function graph<T>(caminho: string, token: string, init: { method?: string; body?: unknown; headers?: Record<string, string>; raw?: BodyInit } = {}): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(caminho.startsWith("http") ? caminho : `${GRAPH}${caminho}`, {
      method: init.method ?? (init.body || init.raw ? "POST" : "GET"),
      headers: { Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
      body: init.raw ?? (init.body ? JSON.stringify(init.body) : undefined),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    throw new MetaErro(e instanceof Error ? `Sem resposta da Meta: ${e.message}` : "Sem resposta da Meta", null, 0, false);
  }
  const json = (await resposta.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_user_msg?: string; error_data?: { details?: string } } } & T;
  if (!resposta.ok || json.error) {
    const erro = json.error ?? {};
    const codigo = typeof erro.code === "number" ? erro.code : null;
    const texto = erro.error_user_msg || erro.error_data?.details || erro.message || `Erro ${resposta.status} da Meta`;
    const temporario = resposta.status >= 500 || resposta.status === 429 || (codigo != null && TEMPORARIOS.has(codigo));
    throw new MetaErro(texto, codigo, resposta.status, !temporario);
  }
  return json;
}

// ── Variáveis ─────────────────────────────────────────────────────────────────

// horario e link só têm valor nos lembretes de reunião.
export const VARIAVEIS_DO_MODELO = ["nome", "primeiro_nome", "perfil", "horario", "link"] as const;
export type VariavelDoModelo = (typeof VARIAVEIS_DO_MODELO)[number];
const EXEMPLOS: Record<VariavelDoModelo, string> = { nome: "Marina", primeiro_nome: "Marina", perfil: "Corretor", horario: "quinta, 10/12, às 10:00", link: "https://meet.google.com/abc-defg-hij" };
/** A Meta não aceita parâmetro vazio: sem nome ou perfil, entra um texto neutro. */
const PADRAO: Record<VariavelDoModelo, string> = { nome: "tudo bem", primeiro_nome: "tudo bem", perfil: "profissional do mercado", horario: "no horário combinado", link: "o link que te enviei na confirmação" };
const RE_VARIAVEL = /\{(nome|primeiro_nome|perfil|horario|link)\}/g;

/** Variáveis usadas no texto, sem repetição, na ordem em que aparecem. */
export function variaveisDoCorpo(corpo: string): VariavelDoModelo[] {
  const vistas: VariavelDoModelo[] = [];
  for (const m of Array.from(corpo.matchAll(RE_VARIAVEL))) {
    const v = m[1] as VariavelDoModelo;
    if (!vistas.includes(v)) vistas.push(v);
  }
  return vistas;
}

/** {nome} → {{nome}}: o formato de parâmetro nomeado dos modelos da Meta. */
export function corpoParaModelo(corpo: string): string {
  return corpo.trim().replace(RE_VARIAVEL, "{{$1}}");
}

/** O que a Meta recusa de cara num modelo. Vazio = pode enviar para análise. */
export function problemasDoModelo(corpo: string, temMidia: boolean): string[] {
  const texto = corpo.trim();
  const p: string[] = [];
  if (!texto) {
    p.push(temMidia ? "Modelo com anexo também precisa de texto" : "Escreva o texto do modelo");
    return p;
  }
  if (texto.length > 1024) p.push("O texto passa de 1.024 caracteres");
  if (/^\{(nome|primeiro_nome|perfil|horario|link)\}/.test(texto)) p.push("O texto não pode começar com uma variável (a Meta recusa). Comece com uma palavra, como \"Oi, {nome}\"");
  if (/\{(nome|primeiro_nome|perfil|horario|link)\}$/.test(texto)) p.push("O texto não pode terminar com uma variável (a Meta recusa). Termine com ponto ou outra palavra");
  if (/\}\s*\{/.test(texto)) p.push("Duas variáveis não podem ficar coladas uma na outra");
  if (/\n{3,}/.test(texto)) p.push("O texto não pode ter mais de uma linha em branco seguida");
  return p;
}

export interface VariaveisDaMensagem { nome?: string | null; perfil?: string | null; horario?: string | null; link?: string | null }

export function valorDaVariavel(v: VariavelDoModelo, dados: VariaveisDaMensagem): string {
  const valor = v === "perfil" ? String(dados.perfil ?? "").trim() : v === "horario" ? String(dados.horario ?? "").trim() : v === "link" ? String(dados.link ?? "").trim() : primeiroNome(dados.nome);
  return valor || PADRAO[v];
}

/** Nome do modelo na Meta: minúsculas, números e sublinhado, único por conta. */
export function nomeDoModeloNaMeta(nome: string, id: string): string {
  const base = nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "modelo";
  return `${base}_${id.replace(/-/g, "").slice(0, 8)}`;
}

// ── Envio ─────────────────────────────────────────────────────────────────────

const TIPO_META: Record<WaMidiaTipo, "image" | "video" | "document"> = { imagem: "image", video: "video", documento: "document" };

function objetoDeMidia(midia: WaMidia, legenda?: string) {
  const tipo = TIPO_META[midia.midia_tipo as WaMidiaTipo];
  return {
    tipo,
    objeto: { link: midia.midia_url, ...(legenda ? { caption: legenda } : {}), ...(tipo === "document" && midia.midia_nome ? { filename: midia.midia_nome } : {}) },
  };
}

export interface EnvioMeta {
  phone: string;
  corpo: string;
  midia: WaMidia;
  /** Preenchido quando a mensagem sai como modelo (fora da janela de 24h). */
  modelo?: { nome: string; idioma: string; corpo: string; variaveis: VariaveisDaMensagem } | null;
}

/** Corpo do POST /{número}/messages. Função pura, coberta por teste. */
export function montarEnvio(envio: EnvioMeta): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to: envio.phone };
  const temMidia = Boolean(envio.midia.midia_url && envio.midia.midia_tipo);
  if (envio.modelo) {
    const componentes: Record<string, unknown>[] = [];
    if (temMidia) {
      const { tipo, objeto } = objetoDeMidia(envio.midia);
      componentes.push({ type: "header", parameters: [{ type: tipo, [tipo]: objeto }] });
    }
    const variaveis = variaveisDoCorpo(envio.modelo.corpo);
    if (variaveis.length) {
      componentes.push({ type: "body", parameters: variaveis.map((v) => ({ type: "text", parameter_name: v, text: valorDaVariavel(v, envio.modelo!.variaveis) })) });
    }
    return { ...base, type: "template", template: { name: envio.modelo.nome, language: { code: envio.modelo.idioma }, ...(componentes.length ? { components: componentes } : {}) } };
  }
  if (temMidia) {
    const { tipo, objeto } = objetoDeMidia(envio.midia, envio.corpo.trim() || undefined);
    return { ...base, type: tipo, [tipo]: objeto };
  }
  return { ...base, type: "text", text: { body: envio.corpo, preview_url: false } };
}

export async function enviarMensagem(conexao: Conexao, envio: EnvioMeta): Promise<string> {
  const r = await graph<{ messages?: { id?: string }[] }>(`/${conexao.phoneNumberId}/messages`, conexao.token, { body: montarEnvio(envio) });
  const id = r.messages?.[0]?.id;
  if (!id) throw new MetaErro("A Meta aceitou o pedido mas não devolveu o id da mensagem", null, 200, false);
  return id;
}

/**
 * Mostra "digitando…" para o lead e marca a última mensagem dele como lida. O
 * indicador some quando a próxima mensagem chega, ou depois de uns 25 segundos.
 */
export async function mostrarDigitando(conexao: Conexao, wamidDoLead: string): Promise<void> {
  await graph(`/${conexao.phoneNumberId}/messages`, conexao.token, { body: { messaging_product: "whatsapp", status: "read", message_id: wamidDoLead, typing_indicator: { type: "text" } } });
}

/** Abre um arquivo recebido do lead. A Meta guarda por cerca de 30 dias. */
export async function baixarMidia(conexao: Conexao, mediaId: string): Promise<{ corpo: ReadableStream<Uint8Array> | null; tipo: string } | null> {
  const cabecalho = { Authorization: `Bearer ${conexao.token}` };
  const info = await fetch(`${GRAPH}/${encodeURIComponent(mediaId)}`, { headers: cabecalho, signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!info?.ok) return null;
  const { url, mime_type: mime } = (await info.json().catch(() => ({}))) as { url?: string; mime_type?: string };
  // O endereço do arquivo tem de ser da própria Meta: o token vai junto.
  if (!url || !/^https:\/\/[a-z0-9.-]+\.(fbcdn\.net|facebook\.com|fbsbx\.com|whatsapp\.net)\//i.test(url)) return null;
  const arquivo = await fetch(url, { headers: cabecalho, signal: AbortSignal.timeout(30000) }).catch(() => null);
  if (!arquivo?.ok) return null;
  return { corpo: arquivo.body, tipo: mime || arquivo.headers.get("content-type") || "application/octet-stream" };
}

// ── Conta e número ────────────────────────────────────────────────────────────

export interface InfoDoNumero { numero: string; nome_verificado: string; qualidade: string | null   /** O número já está registrado na API (pode enviar). */
  registrado: boolean;
}

export async function lerNumero(conexao: Conexao): Promise<InfoDoNumero> {
  const r = await graph<{ display_phone_number?: string; verified_name?: string; quality_rating?: string; platform_type?: string }>(
    `/${conexao.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,platform_type`,
    conexao.token,
  );
  return { numero: r.display_phone_number ?? "", nome_verificado: r.verified_name ?? "", qualidade: r.quality_rating ?? null, registrado: numeroRegistrado(r.platform_type) };
}

/** `false` só quando a Meta diz que o número ainda não está em nenhuma API. Sem a informação, não bloqueia. */
export function numeroRegistrado(platformType: string | null | undefined): boolean {
  return String(platformType ?? "").toUpperCase() !== "NOT_APPLICABLE";
}

export const pinValido = (pin: string) => /^\d{6}$/.test(pin);

/**
 * Registra o número na Cloud API. Número recém-adicionado no Gerenciador do
 * WhatsApp fica "pendente" e não envia nada até isto ser feito. O PIN vira a
 * verificação em duas etapas do número; se ela já existir, tem de ser o mesmo.
 */
export async function registrarNumero(conexao: Conexao, pin: string): Promise<void> {
  await graph(`/${conexao.phoneNumberId}/register`, conexao.token, { body: { messaging_product: "whatsapp", pin } });
}

/**
 * Liga o app da plataforma à conta do WhatsApp e manda os webhooks DESTA conta
 * para a Central. O endereço padrão do app continua sendo o da Inteligência de
 * conversa do CRM (/api/crm/conversation-intelligence/webhook); sem o desvio, as
 * respostas dos leads cairiam lá e nunca chegariam aqui.
 */
export async function assinarWebhooks(conexao: Conexao, desvio: { url: string; verifyToken: string }): Promise<void> {
  // Dois passos, nesta ordem: a Meta só aceita o desvio de endereço depois que o app já está
  // inscrito na conta ("Before override the current callback uri, your app must be subscribed").
  await graph(`/${conexao.wabaId}/subscribed_apps`, conexao.token, { body: {} });
  await graph(`/${conexao.wabaId}/subscribed_apps`, conexao.token, { body: { override_callback_uri: desvio.url, verify_token: desvio.verifyToken } });
}

/** Para onde a Meta está mandando os webhooks desta conta (null: endereço padrão do app). */
export async function lerDesvioDoWebhook(conexao: Conexao): Promise<string | null> {
  const r = await graph<{ data?: { override_callback_uri?: string }[] }>(`/${conexao.wabaId}/subscribed_apps`, conexao.token);
  return r.data?.find((a) => a.override_callback_uri)?.override_callback_uri ?? null;
}

// ── Modelos ───────────────────────────────────────────────────────────────────

const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", mp4: "video/mp4", pdf: "application/pdf" };

/** A Meta pede um arquivo de exemplo para modelos com anexo no cabeçalho. */
async function subirExemploDoCabecalho(token: string, midia: WaMidia): Promise<string> {
  const appId = process.env.WHATSAPP_APP_ID ?? process.env.META_APP_ID;
  if (!appId) throw new MetaErro("Falta a variável WHATSAPP_APP_ID (ou META_APP_ID) para enviar modelo com anexo", null, 0, true);
  const ext = String(midia.midia_nome ?? midia.midia_url ?? "").toLowerCase().match(/\.([a-z0-9]+)(\?|$)/)?.[1] ?? "";
  const mime = MIME[ext];
  if (!mime) throw new MetaErro("Modelo com anexo aceita JPG, PNG, MP4 ou PDF", null, 0, true);
  const arquivo = await fetch(String(midia.midia_url), { cache: "no-store", signal: AbortSignal.timeout(30_000) });
  if (!arquivo.ok) throw new MetaErro("Não foi possível ler o anexo do modelo", null, arquivo.status, true);
  const bytes = Buffer.from(await arquivo.arrayBuffer());
  const sessao = await graph<{ id?: string }>(`/${appId}/uploads?file_name=${encodeURIComponent(midia.midia_nome ?? `anexo.${ext}`)}&file_length=${bytes.length}&file_type=${encodeURIComponent(mime)}`, token, { method: "POST" });
  if (!sessao.id) throw new MetaErro("A Meta não abriu o envio do anexo", null, 200, false);
  const envio = await fetch(`${GRAPH}/${sessao.id}`, { method: "POST", headers: { Authorization: `OAuth ${token}`, file_offset: "0" }, body: new Uint8Array(bytes), signal: AbortSignal.timeout(60_000) });
  const json = (await envio.json().catch(() => ({}))) as { h?: string; error?: { message?: string } };
  if (!envio.ok || !json.h) throw new MetaErro(json.error?.message ?? "A Meta recusou o anexo do modelo", null, envio.status, true);
  return json.h;
}

export interface ModeloParaMeta extends WaMidia { id: string; nome: string; categoria: WaModeloCategoria; idioma: string; corpo: string }

/** Corpo do POST /{conta}/message_templates, sem o exemplo do anexo. Função pura. */
export function montarModelo(modelo: ModeloParaMeta, nomeNaMeta: string, exemploDoCabecalho?: string): Record<string, unknown> {
  const variaveis = variaveisDoCorpo(modelo.corpo);
  const componentes: Record<string, unknown>[] = [];
  if (modelo.midia_url && modelo.midia_tipo) {
    componentes.push({ type: "header", format: TIPO_META[modelo.midia_tipo], ...(exemploDoCabecalho ? { example: { header_handle: [exemploDoCabecalho] } } : {}) });
  }
  componentes.push({
    type: "body",
    text: corpoParaModelo(modelo.corpo),
    ...(variaveis.length ? { example: { body_text_named_params: variaveis.map((v) => ({ param_name: v, example: EXEMPLOS[v] })) } } : {}),
  });
  return { name: nomeNaMeta, language: modelo.idioma || "pt_BR", category: modelo.categoria === "utilidade" ? "utility" : "marketing", parameter_format: "named", components: componentes };
}

export async function criarModelo(conexao: Conexao, modelo: ModeloParaMeta): Promise<{ id: string; nome: string; status: WaModeloStatus; categoria: WaModeloCategoria | null }> {
  const nome = nomeDoModeloNaMeta(modelo.nome, modelo.id);
  const exemplo = modelo.midia_url && modelo.midia_tipo ? await subirExemploDoCabecalho(conexao.token, modelo) : undefined;
  const r = await graph<{ id?: string; status?: string; category?: string }>(`/${conexao.wabaId}/message_templates`, conexao.token, { body: montarModelo(modelo, nome, exemplo) });
  if (!r.id) throw new MetaErro("A Meta não devolveu o id do modelo", null, 200, false);
  return { id: r.id, nome, status: statusDoModelo(r.status), categoria: categoriaDoModelo(r.category) };
}

export async function lerModelo(conexao: Conexao, idNaMeta: string): Promise<{ status: WaModeloStatus; motivo: string | null; categoria: WaModeloCategoria | null }> {
  const r = await graph<{ status?: string; category?: string; rejected_reason?: string }>(`/${idNaMeta}?fields=status,category,rejected_reason`, conexao.token);
  return { status: statusDoModelo(r.status), motivo: motivoLegivel(r.rejected_reason), categoria: categoriaDoModelo(r.category) };
}

export async function apagarModelo(conexao: Conexao, nomeNaMeta: string): Promise<void> {
  await graph(`/${conexao.wabaId}/message_templates?name=${encodeURIComponent(nomeNaMeta)}`, conexao.token, { method: "DELETE" });
}

export function statusDoModelo(status: string | null | undefined): WaModeloStatus {
  switch (String(status ?? "").toUpperCase()) {
    case "APPROVED":
      return "aprovado";
    case "REJECTED":
    case "PAUSED":
    case "DISABLED":
    case "FLAGGED":
    case "ARCHIVED":
    case "PENDING_DELETION":
      return "recusado";
    default:
      return "em_analise";
  }
}

export function categoriaDoModelo(categoria: string | null | undefined): WaModeloCategoria | null {
  const c = String(categoria ?? "").toUpperCase();
  return c === "MARKETING" ? "marketing" : c === "UTILITY" ? "utilidade" : null;
}

const MOTIVOS: Record<string, string> = {
  ABUSIVE_CONTENT: "Conteúdo considerado abusivo",
  INVALID_FORMAT: "Formato inválido (variáveis ou texto fora das regras)",
  PROMOTIONAL: "Conteúdo promocional num modelo de utilidade",
  TAG_CONTENT_MISMATCH: "A categoria não combina com o conteúdo",
  SCAM: "Conteúdo considerado enganoso",
  PAUSED: "Pausado pela Meta por baixa qualidade",
  DISABLED: "Desativado pela Meta",
  ARCHIVED: "Arquivado na Meta",
};

export function motivoLegivel(motivo: string | null | undefined): string | null {
  const m = String(motivo ?? "").trim();
  if (!m || m.toUpperCase() === "NONE") return null;
  return MOTIVOS[m.toUpperCase()] ?? m.slice(0, 200);
}

// ── Webhook ───────────────────────────────────────────────────────────────────

/** Foto, vídeo ou documento recebido: o arquivo fica na Meta e é aberto pelo id. */
export interface MidiaRecebida { id: string; tipo: WaMidiaTipo; nome: string | null }
export interface EntradaDoWebhook { phoneNumberId: string; wamid: string; de: string; nome: string | null; texto: string; em: Date; midia: MidiaRecebida | null }
export interface StatusDoWebhook { phoneNumberId: string; wamid: string; status: "enviada" | "entregue" | "lida" | "falhou"; em: Date; erro: string | null; erroCodigo: number | null; cobravel: boolean | null; categoria: string | null }
export interface ModeloDoWebhook { wabaId: string; idNaMeta: string; status: WaModeloStatus | null; motivo: string | null; categoria: WaModeloCategoria | null }
export interface EventosDoWebhook { entradas: EntradaDoWebhook[]; status: StatusDoWebhook[]; modelos: ModeloDoWebhook[] }

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const txt = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const quando = (v: unknown): Date => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000) : new Date();
};

/** O que o lead mandou, em texto. Mídia vira uma marcação entre colchetes (com a legenda, se houver). */
function textoDaMensagem(m: Obj): string {
  const tipo = txt(m.type);
  if (tipo === "text") return txt(obj(m.text).body);
  if (tipo === "button") return txt(obj(m.button).text);
  if (tipo === "interactive") {
    const i = obj(m.interactive);
    return txt(obj(i.button_reply).title) || txt(obj(i.list_reply).title);
  }
  const rotulos: Record<string, string> = { image: "imagem", video: "vídeo", audio: "áudio", document: "documento", sticker: "figurinha", location: "localização", contacts: "contato", reaction: "reação" };
  const legenda = txt(obj(m[tipo]).caption);
  return `[${rotulos[tipo] ?? "mensagem não suportada"}]${legenda ? ` ${legenda}` : ""}`;
}

const TIPO_RECEBIDO: Record<string, WaMidiaTipo> = { image: "imagem", video: "video", document: "documento" };

function midiaDaMensagem(m: Obj): MidiaRecebida | null {
  const tipo = TIPO_RECEBIDO[txt(m.type)];
  const id = tipo ? txt(obj(m[txt(m.type)]).id) : "";
  return tipo && id ? { id, tipo, nome: txt(obj(m[txt(m.type)]).filename).slice(0, 200) || null } : null;
}

const STATUS: Record<string, StatusDoWebhook["status"]> = { sent: "enviada", delivered: "entregue", read: "lida", played: "lida", failed: "falhou" };

/** Lê o payload do webhook da Meta. Função pura: ignora o que não reconhece. */
export function lerWebhook(payload: unknown): EventosDoWebhook {
  const eventos: EventosDoWebhook = { entradas: [], status: [], modelos: [] };
  const raiz = obj(payload);
  if (raiz.object !== "whatsapp_business_account") return eventos;
  for (const entry of arr(raiz.entry)) {
    const wabaId = txt(entry.id);
    for (const change of arr(entry.changes)) {
      const campo = txt(change.field);
      const valor = obj(change.value);
      if (campo === "messages") {
        const phoneNumberId = txt(obj(valor.metadata).phone_number_id);
        if (!phoneNumberId) continue;
        const nomes = new Map(arr(valor.contacts).map((c) => [txt(c.wa_id), txt(obj(c.profile).name) || null]));
        for (const m of arr(valor.messages)) {
          const de = txt(m.from);
          const wamid = txt(m.id);
          // Reação não é resposta: não abre conversa nem para automação.
          if (!de || !wamid || txt(m.type) === "reaction") continue;
          eventos.entradas.push({ phoneNumberId, wamid, de, nome: nomes.get(de) ?? null, texto: textoDaMensagem(m), em: quando(m.timestamp), midia: midiaDaMensagem(m) });
        }
        for (const s of arr(valor.statuses)) {
          const status = STATUS[txt(s.status)];
          const wamid = txt(s.id);
          if (!status || !wamid) continue;
          const erro = arr(s.errors)[0];
          const preco = obj(s.pricing);
          eventos.status.push({
            phoneNumberId,
            wamid,
            status,
            em: quando(s.timestamp),
            erroCodigo: erro && Number.isFinite(Number(erro.code)) ? Number(erro.code) : null,
            erro: erro ? (txt(obj(erro.error_data).details) || txt(erro.title) || txt(erro.message) || "Falha na entrega").slice(0, 300) : null,
            cobravel: typeof preco.billable === "boolean" ? preco.billable : null,
            categoria: txt(preco.category) || null,
          });
        }
      } else if (campo === "message_template_status_update") {
        const idNaMeta = txt(valor.message_template_id);
        if (!idNaMeta) continue;
        eventos.modelos.push({ wabaId, idNaMeta, status: statusDoModelo(txt(valor.event)), motivo: motivoLegivel(txt(valor.reason)), categoria: null });
      } else if (campo === "template_category_update") {
        const idNaMeta = txt(valor.message_template_id);
        const categoria = categoriaDoModelo(txt(valor.new_category));
        if (idNaMeta && categoria) eventos.modelos.push({ wabaId, idNaMeta, status: null, motivo: null, categoria });
      }
    }
  }
  return eventos;
}
