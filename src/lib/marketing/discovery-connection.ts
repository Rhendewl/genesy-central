/**
 * Conexão do módulo Concorrentes pelo Unified Login da Meta
 * (Facebook Login para Empresas com `config_id`).
 *
 * A pessoa entra com o Instagram ou o Facebook, escolhe a conta profissional no
 * portfólio empresarial e não precisa de Página. As chamadas vão para
 * graph.facebook.com, onde o Business Discovery está disponível. O Instagram
 * Login dos relatórios (graph.instagram.com) não tem esse recurso e continua
 * separado em `marketing_instagram_connections`.
 *
 * Configuração do servidor (uma vez por app, não por conta):
 *   FACEBOOK_APP_ID       ID do app Meta mostrado no topo do painel de desenvolvedor
 *   FACEBOOK_APP_SECRET   Chave secreta do mesmo app
 *   META_LOGIN_CONFIG_ID  ID da configuração de "API setup with Unified login"
 *   META_GRAPH_VERSION    opcional, formato vNN.0 (padrão v25.0)
 */

const DEFAULT_GRAPH_VERSION = "v25.0";
const TIMEOUT_MS = 20000;

export function metaGraphVersion() {
  const configured =
    process.env.META_GRAPH_VERSION?.trim() || process.env.META_DISCOVERY_GRAPH_VERSION?.trim();
  return configured && /^v\d+\.0$/.test(configured) ? configured : DEFAULT_GRAPH_VERSION;
}

export interface UnifiedLoginConfig {
  appId: string;
  appSecret: string;
  configId: string;
  version: string;
}

/** Retorna a configuração do Unified Login, ou null quando o servidor ainda não foi preparado. */
export function unifiedLoginConfig(): UnifiedLoginConfig | null {
  const appId = process.env.FACEBOOK_APP_ID?.trim();
  const appSecret = process.env.FACEBOOK_APP_SECRET?.trim();
  const configId = process.env.META_LOGIN_CONFIG_ID?.trim();
  if (!appId || !appSecret || !configId) return null;
  if (!/^\d+$/.test(appId) || !/^\d+$/.test(configId)) return null;
  return { appId, appSecret, configId, version: metaGraphVersion() };
}

export function unifiedLoginUrl(config: UnifiedLoginConfig, redirectUri: string, state: string) {
  const url = new URL(`https://www.facebook.com/${config.version}/dialog/oauth`);
  url.searchParams.set("client_id", config.appId);
  url.searchParams.set("config_id", config.configId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("override_default_response_type", "true");
  url.searchParams.set("state", state);
  return url.toString();
}

export class MetaConnectionError extends Error {
  constructor(message: string, public code: "exchange" | "accounts" | "network" = "network", public metaCode?: number) {
    super(message);
    this.name = "MetaConnectionError";
  }
}

type GraphError = { message?: string; code?: number; error_subcode?: number };

/** Remove tokens, segredos e URLs antes de qualquer log ou mensagem. */
export function sanitizeMetaMessage(raw: unknown, ...secrets: (string | undefined)[]) {
  let text = typeof raw === "string" ? raw : "";
  for (const secret of secrets) if (secret) text = text.replaceAll(secret, "[redacted]");
  return text
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/(access_token|client_secret|code)\s*[=:]\s*\S+/gi, "$1=[redacted]")
    .slice(0, 300);
}

async function graphRequest<T>(url: URL, token?: string): Promise<{ ok: true; data: T } | { ok: false; error: GraphError; status: number }> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new MetaConnectionError("A Meta não respondeu. Tente conectar novamente em alguns minutos.", "network");
  }
  const json = (await response.json().catch(() => ({}))) as { error?: GraphError } & T;
  if (!response.ok || json.error) return { ok: false, error: json.error ?? {}, status: response.status };
  return { ok: true, data: json };
}

export interface ExchangedToken {
  accessToken: string;
  expiresAt: string | null;
}

/** Troca o código do login pelo token. Com configuração de usuário do sistema o token não expira. */
export async function exchangeUnifiedLoginCode(config: UnifiedLoginConfig, code: string, redirectUri: string): Promise<ExchangedToken> {
  const url = new URL(`https://graph.facebook.com/${config.version}/oauth/access_token`);
  url.searchParams.set("client_id", config.appId);
  url.searchParams.set("client_secret", config.appSecret);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("code", code);
  const result = await graphRequest<{ access_token?: string; expires_in?: number }>(url);
  if (!result.ok || !result.data.access_token) {
    const detail = result.ok ? "" : sanitizeMetaMessage(result.error.message, config.appSecret, code);
    console.warn("[discovery/connect] token exchange failed", { code: result.ok ? undefined : result.error.code, detail });
    throw new MetaConnectionError("A Meta não confirmou o login. Tente conectar novamente.", "exchange", result.ok ? undefined : result.error.code);
  }
  let accessToken = result.data.access_token;
  let expiresIn = typeof result.data.expires_in === "number" ? result.data.expires_in : null;

  // Configurações com token de usuário devolvem um token curto: troca pelo de longa duração.
  if (expiresIn !== null && expiresIn < 30 * 86400) {
    const extend = new URL(`https://graph.facebook.com/${config.version}/oauth/access_token`);
    extend.searchParams.set("grant_type", "fb_exchange_token");
    extend.searchParams.set("client_id", config.appId);
    extend.searchParams.set("client_secret", config.appSecret);
    extend.searchParams.set("fb_exchange_token", accessToken);
    const longLived = await graphRequest<{ access_token?: string; expires_in?: number }>(extend).catch(() => null);
    if (longLived?.ok && longLived.data.access_token) {
      accessToken = longLived.data.access_token;
      expiresIn = typeof longLived.data.expires_in === "number" ? longLived.data.expires_in : null;
    }
  }
  return {
    accessToken,
    expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
  };
}

export interface DiscoveryAccount {
  instagramUserId: string;
  username: string;
  name: string | null;
  profilePictureUrl: string | null;
}

const ACCOUNT_FIELDS = "id,username,name,profile_picture_url";

function toAccount(raw: Record<string, unknown> | null | undefined): DiscoveryAccount | null {
  if (!raw) return null;
  const id = typeof raw.id === "string" || typeof raw.id === "number" ? String(raw.id) : "";
  const username = typeof raw.username === "string" ? raw.username : "";
  if (!/^\d{1,30}$/.test(id) || !/^[A-Za-z0-9_.]{1,30}$/.test(username)) return null;
  const picture = typeof raw.profile_picture_url === "string" && /^https:\/\//i.test(raw.profile_picture_url) ? raw.profile_picture_url : null;
  return { instagramUserId: id, username, name: typeof raw.name === "string" ? raw.name.slice(0, 200) : null, profilePictureUrl: picture };
}

async function fetchAccount(version: string, id: string, token: string) {
  const url = new URL(`https://graph.facebook.com/${version}/${encodeURIComponent(id)}`);
  url.searchParams.set("fields", ACCOUNT_FIELDS);
  const result = await graphRequest<Record<string, unknown>>(url, token);
  return result.ok ? toAccount(result.data) : null;
}

/**
 * Lista as contas profissionais que a pessoa compartilhou no login.
 * Unified Login: /me/assigned_instagram_accounts (sem Página).
 * Configuração com Páginas: /me/accounts → instagram_business_account.
 */
export async function listDiscoveryAccounts(token: string, version = metaGraphVersion()): Promise<DiscoveryAccount[]> {
  const found = new Map<string, DiscoveryAccount>();
  const pending: string[] = [];

  const assigned = new URL(`https://graph.facebook.com/${version}/me/assigned_instagram_accounts`);
  assigned.searchParams.set("fields", ACCOUNT_FIELDS);
  assigned.searchParams.set("limit", "50");
  let result = await graphRequest<{ data?: Record<string, unknown>[] }>(assigned, token);
  if (!result.ok && result.error.code === 100) {
    // Algumas versões não aceitam a lista de campos nesta aresta: busca só os IDs.
    assigned.searchParams.delete("fields");
    result = await graphRequest<{ data?: Record<string, unknown>[] }>(assigned, token);
  }
  if (result.ok) {
    for (const item of result.data.data ?? []) {
      const account = toAccount(item);
      if (account) found.set(account.instagramUserId, account);
      else if (typeof item?.id === "string" && /^\d{1,30}$/.test(item.id)) pending.push(item.id);
    }
  }

  if (!found.size && !pending.length) {
    const pages = new URL(`https://graph.facebook.com/${version}/me/accounts`);
    pages.searchParams.set("fields", `instagram_business_account{${ACCOUNT_FIELDS}}`);
    pages.searchParams.set("limit", "50");
    const pageResult = await graphRequest<{ data?: { instagram_business_account?: Record<string, unknown> }[] }>(pages, token);
    if (pageResult.ok) {
      for (const page of pageResult.data.data ?? []) {
        const account = toAccount(page.instagram_business_account);
        if (account) found.set(account.instagramUserId, account);
      }
    }
  }

  for (const id of pending.slice(0, 20)) {
    if (found.has(id)) continue;
    const account = await fetchAccount(version, id, token);
    if (account) found.set(id, account);
  }

  if (!found.size && !result.ok) {
    console.warn("[discovery/connect] account listing failed", {
      code: result.error.code,
      detail: sanitizeMetaMessage(result.error.message, token),
    });
  }
  return Array.from(found.values());
}
