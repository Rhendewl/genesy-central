// Cliente mínimo da API do AstraCalls (WhatsApp). Documentação: https://app.otomatic.com.br/api-docs.html
// ASTRACALLS_URL é a URL de API do login do painel (hoje https://api.genesycompany.com).
// Variáveis: ASTRACALLS_URL, ASTRACALLS_API_KEY, ASTRACALLS_SESSION_ID.

export class AstraCallsError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export interface AstraCallsConfig { baseUrl: string; apiKey: string; sessionId: string }

export function astraCallsConfig(): AstraCallsConfig | null {
  const baseUrl = (process.env.ASTRACALLS_URL ?? "").trim().replace(/\/+$/, "");
  const apiKey = (process.env.ASTRACALLS_API_KEY ?? "").trim();
  const sessionId = (process.env.ASTRACALLS_SESSION_ID ?? "").trim();
  if (!baseUrl || !apiKey || !sessionId) return null;
  return { baseUrl, apiKey, sessionId };
}

export interface ContactCheck { exists: boolean; jid: string | null; number: string | null; lid: string | null }
export interface Restriction { active: boolean; secondsRemaining: number }
export interface SentMessage { id: string | null }
export interface AstraGroup { jid?: string; id?: string; name?: string; subject?: string; announce?: boolean; participants?: unknown[]; size?: number; isCommunity?: boolean }
export interface AstraParticipant { jid?: string; phone?: string; lid?: string; number?: string; name?: string; pushName?: string; admin?: boolean | string; isAdmin?: boolean; isSuperAdmin?: boolean }

export class AstraCallsClient {
  constructor(private config: AstraCallsConfig, private fetcher: typeof fetch = fetch) {}

  private session(path: string) {
    return `${this.config.baseUrl}/api/sessions/${encodeURIComponent(this.config.sessionId)}${path}`;
  }

  private async request<T>(url: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await this.fetcher(url, {
        ...init,
        signal: controller.signal,
        headers: { "Content-Type": "application/json", "X-API-Key": this.config.apiKey, ...(init.headers ?? {}) },
        cache: "no-store",
      });
      const text = await response.text();
      const body = text ? (() => { try { return JSON.parse(text); } catch { return { error: text.slice(0, 300) }; } })() : {};
      if (!response.ok) throw new AstraCallsError(String(body?.error ?? `HTTP ${response.status}`), response.status);
      return body as T;
    } catch (error) {
      if (error instanceof AstraCallsError) throw error;
      throw new AstraCallsError(error instanceof Error ? error.message : "Falha de rede", 0);
    } finally {
      clearTimeout(timer);
    }
  }

  async checkContact(phone: string): Promise<ContactCheck> {
    const body = await this.request<{ exists?: boolean; jid?: string; number?: string; lid?: string }>(
      this.session(`/contacts/check?phone=${encodeURIComponent(phone)}`),
    );
    return { exists: Boolean(body.exists), jid: body.jid ?? null, number: body.number ?? null, lid: body.lid ?? null };
  }

  async restriction(): Promise<Restriction> {
    const body = await this.request<{ restriction?: { active?: boolean; seconds_remaining?: number } }>(this.session("/restriction-status"));
    return { active: Boolean(body.restriction?.active), secondsRemaining: Number(body.restriction?.seconds_remaining ?? 0) || 0 };
  }

  /** Id gerado pelo AstraCalls para envio idempotente (header X-Message-ID). */
  async newMessageId(): Promise<string> {
    const body = await this.request<{ id?: string }>(this.session("/messages/new-message-id"));
    if (!body.id) throw new AstraCallsError("AstraCalls não devolveu id de mensagem", 500);
    return body.id;
  }

  async typing(to: string, typing = true) {
    await this.request(this.session("/messages/typing"), { method: "POST", body: JSON.stringify({ to, typing }) }, 8_000);
  }

  async sendText(to: string, text: string, messageId: string): Promise<SentMessage> {
    const body = await this.request<{ id?: string }>(this.session("/messages/text"), {
      method: "POST", headers: { "X-Message-ID": messageId }, body: JSON.stringify({ to, text }),
    });
    return { id: body.id ?? messageId };
  }

  async sendDocument(to: string, input: { url: string; filename: string; caption: string }, messageId: string): Promise<SentMessage> {
    const body = await this.request<{ id?: string }>(this.session("/messages/document"), {
      method: "POST", headers: { "X-Message-ID": messageId },
      body: JSON.stringify({ to, url: input.url, filename: input.filename, caption: input.caption, mimetype: "application/pdf" }),
    }, 45_000);
    return { id: body.id ?? messageId };
  }

  /** Estado da conta (sem as credenciais SIP que a rota também devolve). */
  async sessionStatus(): Promise<{ estado: string; conectado: boolean; numero: string | null } | null> {
    const body = await this.request<{ sessions?: Array<{ id?: string; state?: string; paired?: boolean; jid?: string; lastJid?: string }> }>(`${this.config.baseUrl}/api/sessions`, {}, 10_000);
    const s = (body.sessions ?? []).find((x) => x.id === this.config.sessionId);
    if (!s) return null;
    const jid = String(s.jid || s.lastJid || "");
    const numero = jid.split(/[:@]/)[0].replace(/\D/g, "") || null;
    return { estado: String(s.state ?? "desconhecido"), conectado: s.state === "open" && s.paired !== false, numero };
  }

  // ── Grupos (aba Grupo da Central). `to` aceita o JID do grupo (…@g.us). ──

  async sendImage(to: string, input: { url: string; caption: string }, messageId: string): Promise<SentMessage> {
    const body = await this.request<{ id?: string }>(this.session("/messages/image"), {
      method: "POST", headers: { "X-Message-ID": messageId }, body: JSON.stringify({ to, url: input.url, caption: input.caption }),
    }, 45_000);
    return { id: body.id ?? messageId };
  }

  async sendPoll(to: string, input: { name: string; options: string[]; multipleAnswers: boolean }, messageId: string): Promise<SentMessage> {
    const body = await this.request<{ id?: string }>(this.session("/messages/poll"), {
      method: "POST", headers: { "X-Message-ID": messageId }, body: JSON.stringify({ to, ...input }),
    });
    return { id: body.id ?? messageId };
  }

  /** Evento nativo do WhatsApp (convite com data e link). Horários em epoch SEGUNDOS. */
  async sendEvent(to: string, input: { name: string; description?: string; startTime: number; endTime?: number; joinLink?: string; location?: string }, messageId: string): Promise<SentMessage> {
    const body = await this.request<{ id?: string }>(this.session("/messages/event"), {
      method: "POST", headers: { "X-Message-ID": messageId }, body: JSON.stringify({ to, ...input }),
    });
    return { id: body.id ?? messageId };
  }

  async listGroups(): Promise<AstraGroup[]> {
    const body = await this.request<AstraGroup[] | { groups?: AstraGroup[] }>(this.session("/groups"), {}, 30_000);
    return Array.isArray(body) ? body : body.groups ?? [];
  }

  async groupParticipants(groupJid: string): Promise<AstraParticipant[]> {
    const body = await this.request<AstraParticipant[] | { participants?: AstraParticipant[] }>(this.session(`/groups/${encodeURIComponent(groupJid)}/participants`), {}, 30_000);
    return Array.isArray(body) ? body : body.participants ?? [];
  }

  /** true = só administradores enviam; false = todos podem escrever. */
  async setGroupAnnounce(groupJid: string, enabled: boolean) {
    await this.request(this.session(`/groups/${encodeURIComponent(groupJid)}/settings/announce`), { method: "PUT", body: JSON.stringify({ enabled }) });
  }

  async listWebhooks(): Promise<Array<{ id?: string; url?: string }>> {
    const body = await this.request<{ webhooks?: Array<{ id?: string; url?: string }> }>(this.session("/webhooks"));
    return body.webhooks ?? [];
  }

  async addWebhook(input: { name: string; url: string; secret: string; events: string[] }) {
    await this.request(this.session("/webhooks"), {
      method: "POST", body: JSON.stringify({ ...input, ignoreGroups: true }),
    });
  }
}
