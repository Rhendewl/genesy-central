// Regras puras da sequência de WhatsApp dos leads de landing page
// (sem banco e sem rede, para testar isoladamente).

export type LeadPerfil = "corretor" | "imobiliaria" | "construtora" | null;
export type SequenceOrigin = "novo" | "antigo";

/** Páginas que disparam a sequência e o material que cada uma entrega. */
export const NURTURE_PAGES: Record<string, { sequenceKey: string; documentUrl: string; filename: string }> = {
  "guia-impulsionar": {
    sequenceKey: "guia_impulsionar",
    documentUrl: "https://genesycompany.com/impulsionar/guia-impulsionar-v2.pdf",
    filename: "Guia do Impulsionar - Genesy.pdf",
  },
};

/** Origem gravada no CRM para os leads de cada página (igual a crmSourceFor). */
export const NURTURE_CRM_SOURCES: Record<string, string> = { guia_impulsionar: "site_guia_impulsionar" };

export const LAST_STEP = 2;

/** Fortaleza não tem horário de verão: UTC-3 o ano todo. */
const FORTALEZA_OFFSET_MS = -3 * 60 * 60 * 1000;

function localParts(date: Date) {
  const local = new Date(date.getTime() + FORTALEZA_OFFSET_MS);
  return { day: local.getUTCDay(), minutes: local.getUTCHours() * 60 + local.getUTCMinutes(), local };
}

/** Converte "dia local + minutos" de Fortaleza de volta para um instante UTC. */
function fromLocal(local: Date, minutes: number) {
  const base = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 0, 0, 0, 0);
  return new Date(base + minutes * 60_000 - FORTALEZA_OFFSET_MS);
}

/** Início do dia atual em Fortaleza, como instante UTC. */
export function startOfLocalDay(now: Date) {
  return fromLocal(localParts(now).local, 0);
}

/**
 * Janela de envio para mensagens que não são resposta imediata ao formulário
 * (follow-up do dia seguinte e leads antigos): todos os dias, inclusive domingo, 9h às 19h.
 */
export const BUSINESS_WINDOW = { startMinutes: 9 * 60, endMinutes: 19 * 60 };

export function isBusinessTime(date: Date) {
  const { minutes } = localParts(date);
  return minutes >= BUSINESS_WINDOW.startMinutes && minutes < BUSINESS_WINDOW.endMinutes;
}

/** Próximo instante dentro da janela (o próprio, se já estiver dentro). */
export function nextBusinessTime(date: Date): Date {
  if (isBusinessTime(date)) return date;
  const { minutes, local } = localParts(date);
  if (minutes < BUSINESS_WINDOW.startMinutes) return fromLocal(local, BUSINESS_WINDOW.startMinutes);
  // Depois das 19h: dia seguinte às 9h.
  return fromLocal(new Date(local.getTime() + 86_400_000), BUSINESS_WINDOW.startMinutes);
}

/** Normaliza o WhatsApp do formulário para DDI 55 + DDD + número. Devolve null se não der. */
export function normalizeBrazilPhone(raw: string | null | undefined): string | null {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return null;
  digits = digits.replace(/^0+/, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (!/^55\d{10,11}$/.test(digits)) return null;
  return digits;
}

/**
 * Chave de comparação de telefone que ignora o 9º dígito brasileiro:
 * DDD + últimos 8 dígitos. Ex.: 5585999998888 e 558599998888 → "8599998888".
 */
export function phoneMatchKey(value: string | null | undefined): string | null {
  const digits = String(value ?? "").split("@")[0].split(":")[0].replace(/\D/g, "");
  if (!digits.startsWith("55") || digits.length < 12) return null;
  return digits.slice(2, 4) + digits.slice(-8);
}

export function firstName(name: string | null | undefined) {
  const first = String(name ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first || /\d|@/.test(first)) return "";
  return first.charAt(0).toLocaleUpperCase("pt-BR") + first.slice(1).toLocaleLowerCase("pt-BR");
}

export function normalizePerfil(value: string | null | undefined): LeadPerfil {
  const text = String(value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (text.includes("corretor")) return "corretor";
  if (text.includes("imobiliaria")) return "imobiliaria";
  if (text.includes("construtora") || text.includes("incorporadora")) return "construtora";
  return null;
}

const hello = (name: string) => (name ? `Oi, ${name}!` : "Oi!");

/** Legenda do PDF (passo 0). */
export function documentCaption(origin: SequenceOrigin, name: string) {
  if (origin === "antigo") {
    return `${hello(name)} Aqui é o Lancaster, da Genesy. Você baixou o Guia do Impulsionar no nosso site e eu quero garantir que o material chegou certinho, então tá aqui o PDF de novo.`;
  }
  return `${hello(name)} Aqui é o Lancaster, da Genesy 👋 Você pediu o Guia do Impulsionar no nosso site, então tá aqui o PDF pra você já abrir. Salva este número pra não perder o material.`;
}

/** Pergunta aberta sobre experiência (passo 1), ajustada ao perfil do formulário. */
export function experienceQuestion(perfil: LeadPerfil, name: string) {
  const call = name ? `${name}, me conta uma coisa` : "Me conta uma coisa";
  if (perfil === "imobiliaria") {
    return `${call}: há quanto tempo a imobiliária está no mercado e como o Instagram entra hoje na captação de clientes de vocês?`;
  }
  if (perfil === "construtora") {
    return `${call}: como vocês têm usado o Instagram hoje pra vender os lançamentos, e o que já funcionou até aqui?`;
  }
  return `${call}: há quanto tempo você atua no mercado imobiliário e como o Instagram entra hoje na sua captação de clientes?`;
}

/** Acompanhamento do dia seguinte (passo 2), sem oferta. */
export function followUpMessage(name: string) {
  return `${hello(name)} Passando só pra saber se você conseguiu abrir o guia. Se ficou alguma dúvida, é só me chamar por aqui.`;
}

/** Quando o próximo passo deve rodar, a partir do envio do passo atual. */
export function nextStepAt(stepJustSent: number, sentAt: Date): Date | null {
  if (stepJustSent === 0) return new Date(sentAt.getTime() + 3 * 60_000);
  if (stepJustSent === 1) return nextBusinessTime(new Date(sentAt.getTime() + 24 * 60 * 60_000));
  return null;
}

/** Espera entre tentativas após falha de envio (2, 4, 8, 16, 32 min). */
export function retryDelayMs(attempts: number) {
  return Math.min(32, 2 ** Math.max(1, attempts)) * 60_000;
}

export const MAX_ATTEMPTS = 5;

/** Lê o intervalo "min-max" em minutos (ex.: "4-6"). Valor inválido volta ao padrão 9-16. */
export function parseGapRange(value: string | null | undefined): { min: number; max: number } {
  const match = String(value ?? "").trim().match(/^(\d+)\s*-\s*(\d+)$/);
  if (!match) return { min: 9, max: 16 };
  const min = Number(match[1]);
  const max = Number(match[2]);
  if (min < 1 || max < min || max > 120) return { min: 9, max: 16 };
  return { min, max };
}

/**
 * Intervalo mínimo entre o início de dois leads antigos, variando por lead para não parecer robô.
 * Padrão 9 a 16 minutos; ajustável por WHATSAPP_BACKLOG_GAP_MINUTES (ex.: "4-6").
 */
export function backlogGapMs(sequenceId: string, range = parseGapRange(process.env.WHATSAPP_BACKLOG_GAP_MINUTES)) {
  let hash = 0;
  for (const char of sequenceId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (range.min + (hash % (range.max - range.min + 1))) * 60_000;
}

/** Extrai, de um evento de webhook do AstraCalls, quem mandou a mensagem. */
export interface InboundMessage { senders: string[]; text: string; fromMe: boolean; isGroup: boolean; messageId: string | null }

const JID = /^[0-9]+(?::\d+)?@(s\.whatsapp\.net|lid|c\.us)$/;

export function parseInboundMessage(payload: unknown): InboundMessage | null {
  const body = payload as { event?: unknown; data?: Record<string, unknown> } | null;
  if (!body || body.event !== "message" || !body.data || typeof body.data !== "object") return null;
  const data = body.data;
  const raw = (data.raw ?? {}) as Record<string, unknown>;
  const info = ((raw.Info ?? raw.info ?? {}) as Record<string, unknown>);

  const fromMe = Boolean(data.fromMe ?? data.from_me ?? data.isFromMe ?? info.IsFromMe ?? false);
  const chatCandidates = [data.chat, data.chatId, data.from, info.Chat].filter(v => typeof v === "string") as string[];
  const isGroup = Boolean(data.isGroup ?? info.IsGroup ?? false) || chatCandidates.some(v => v.endsWith("@g.us"));

  const senders = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value !== "string") return;
    const jid = value.trim();
    if (JID.test(jid)) senders.add(jid.replace(/:\d+@/, "@").replace("@c.us", "@s.whatsapp.net"));
  };
  for (const key of ["from", "sender", "chat", "chatId", "jid", "senderAlt", "sender_alt", "senderPn", "sender_pn", "lid", "participant"]) add(data[key]);
  for (const key of ["Sender", "Chat", "SenderAlt", "RecipientAlt"]) add(info[key]);

  const message = (raw.Message ?? raw.message ?? {}) as Record<string, unknown>;
  const text = [data.text, data.body, message.conversation, (message.extendedTextMessage as Record<string, unknown> | undefined)?.text]
    .find(v => typeof v === "string" && v.trim()) as string | undefined;
  const messageId = [data.id, info.ID].find(v => typeof v === "string") as string | undefined;
  return { senders: Array.from(senders), text: (text ?? "").trim(), fromMe, isGroup, messageId: messageId ?? null };
}
