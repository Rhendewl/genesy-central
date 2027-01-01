import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptToken } from "@/lib/crypto";
import {DiscoveryError,metaDiscoveryError} from "./discovery-error";
import {
  normalizeUsername,
  publicCount,
  safeInstagramLink,
  safeMediaPreview,
} from "./competitor-domain";
import { metaGraphVersion, unifiedLoginConfig } from "./discovery-connection";

export interface DiscoveryCredentials {
  token: string;
  userId: string;
  version: string;
  /** "connection": conta conectada pelo Unified Login. "server": variáveis META_DISCOVERY_* (legado). */
  source: "connection" | "server";
  connectionId?: string;
  username?: string;
}

const pending = () =>
  Object.assign(
    new Error(
      "Conecte uma conta do Instagram no topo da página para consultar concorrentes.",
    ),
    { status: 503 },
  );

/** Configuração legada por variáveis de ambiente, limitada a uma organização. */
export function discoveryConfig(organizationId: string) {
  const token = process.env.META_DISCOVERY_ACCESS_TOKEN;
  const userId = process.env.META_DISCOVERY_IG_USER_ID;
  const version = process.env.META_DISCOVERY_GRAPH_VERSION;
  if (
    organizationId !== process.env.META_DISCOVERY_ORGANIZATION_ID ||
    !token ||
    !userId ||
    !/^\d+$/.test(userId) ||
    !/^v\d+\.0$/.test(version ?? "")
  )
    throw pending();
  return { token, userId, version: version as string };
}
export function discoveryReady(organizationId: string) {
  try {
    discoveryConfig(organizationId);
    return true;
  } catch {
    return false;
  }
}

type ConnectionRow = {
  id: string;
  instagram_user_id: string;
  username: string;
  name: string | null;
  profile_picture_url: string | null;
  encrypted_access_token: string;
  token_expires_at: string | null;
  status: "connected" | "error";
  last_error: string | null;
  last_used_at: string | null;
  updated_at: string;
};

const missingTable = (error: { code?: string } | null) =>
  error?.code === "42P01" || error?.code === "PGRST205";

async function organizationConnections(db: SupabaseClient, organizationId: string) {
  const { data, error } = await db
    .from("marketing_discovery_connections")
    .select("id,instagram_user_id,username,name,profile_picture_url,encrypted_access_token,token_expires_at,status,last_error,last_used_at,updated_at")
    .eq("organization_id", organizationId)
    .order("updated_at", { ascending: false })
    .limit(10);
  // Antes da migração, a tabela não existe: segue só com a configuração legada.
  if (missingTable(error)) return [] as ConnectionRow[];
  if (error) throw new Error("Não foi possível ler a conexão de concorrentes.");
  return (data ?? []) as ConnectionRow[];
}

const usable = (row: ConnectionRow) =>
  row.status === "connected" &&
  (!row.token_expires_at || Date.parse(row.token_expires_at) > Date.now());

/**
 * Credencial usada para consultar concorrentes desta organização.
 * Prefere a conta conectada pelo Unified Login; usa as variáveis legadas só como reserva.
 */
export async function resolveDiscoveryCredentials(
  db: SupabaseClient,
  organizationId: string,
): Promise<DiscoveryCredentials> {
  const rows = await organizationConnections(db, organizationId);
  const row = rows.find(usable);
  if (row) {
    let token: string;
    try {
      token = decryptToken(row.encrypted_access_token);
    } catch {
      throw Object.assign(
        new Error("A credencial salva não pôde ser lida. Reconecte a conta do Instagram."),
        { status: 503 },
      );
    }
    return {
      token,
      userId: row.instagram_user_id,
      version: metaGraphVersion(),
      source: "connection",
      connectionId: row.id,
      username: row.username,
    };
  }
  if (discoveryReady(organizationId))
    return { ...discoveryConfig(organizationId), source: "server" };
  throw pending();
}

export interface DiscoveryStatus {
  configured: boolean;
  source: "connection" | "server" | null;
  /** O servidor tem FACEBOOK_APP_ID, FACEBOOK_APP_SECRET e META_LOGIN_CONFIG_ID. */
  loginAvailable: boolean;
  account: {
    id: string;
    username: string;
    name: string | null;
    profile_picture_url: string | null;
    status: "connected" | "error";
    last_error: string | null;
    expired: boolean;
    last_used_at: string | null;
  } | null;
}

/** Estado exibido no topo do módulo. Nunca inclui o token. */
export async function discoveryStatus(
  db: SupabaseClient,
  organizationId: string,
): Promise<DiscoveryStatus> {
  const rows = await organizationConnections(db, organizationId);
  const active = rows.find(usable);
  const shown = active ?? rows[0] ?? null;
  const server = discoveryReady(organizationId);
  return {
    configured: Boolean(active) || server,
    source: active ? "connection" : server ? "server" : null,
    loginAvailable: unifiedLoginConfig() !== null,
    account: shown
      ? {
          id: shown.id,
          username: shown.username,
          name: shown.name,
          profile_picture_url: shown.profile_picture_url,
          status: shown.status,
          last_error: shown.last_error,
          expired: Boolean(shown.token_expires_at && Date.parse(shown.token_expires_at) <= Date.now()),
          last_used_at: shown.last_used_at,
        }
      : null,
  };
}

/** Organizações com alguma credencial ativa (contas conectadas e configuração legada). */
export async function discoveryOrganizations(db: SupabaseClient) {
  const orgs = new Set<string>();
  const { data, error } = await db
    .from("marketing_discovery_connections")
    .select("organization_id")
    .eq("status", "connected")
    .limit(500);
  if (error && !missingTable(error)) throw new Error("Falha ao listar conexões de concorrentes.");
  for (const row of data ?? []) if (typeof row.organization_id === "string") orgs.add(row.organization_id);
  const legacy = process.env.META_DISCOVERY_ORGANIZATION_ID;
  if (legacy && discoveryReady(legacy)) orgs.add(legacy);
  return Array.from(orgs);
}

export async function discover(
  organizationId: string,
  username: string,
  credentials?: Pick<DiscoveryCredentials, "token" | "userId" | "version">,
) {
  const { token, userId, version } = credentials ?? discoveryConfig(organizationId);
  const target = normalizeUsername(username);
  const url = new URL(`https://graph.facebook.com/${version}/${userId}`);
  // One bounded request per run. Recent window is explicit; never follow arbitrary paging URLs.
  url.searchParams.set(
    "fields",
    `business_discovery.username(${target}){id,username,name,profile_picture_url,followers_count,media_count,media.limit(50){id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count}}`,
  );
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const json = await response.json();
  if (!response.ok || json.error) {
    throw metaDiscoveryError(response.status,json.error,token);
  }
  const data = json.business_discovery;
  if (!data?.id || !data?.username)
    throw Object.assign(
      new DiscoveryError("Este perfil não está disponível na consulta oficial. Confira o @ e se a conta é profissional e pública.",404,"profile_unavailable"),
      { status: 404 },
    );
  const posts = (Array.isArray(data.media?.data) ? data.media.data : [])
    .slice(0, 50)
    .map((item: Record<string, unknown>) => {
      if (
        typeof item.id !== "string" ||
        !/^\d+$/.test(item.id) ||
        typeof item.timestamp !== "string" ||
        !Number.isFinite(Date.parse(item.timestamp))
      )
        throw new Error("Resposta de publicação inválida da Meta.");
      return {
        id: item.id,
        caption:
          typeof item.caption === "string"
            ? item.caption.slice(0, 10000)
            : null,
        media_type:
          typeof item.media_type === "string" ? item.media_type : "UNKNOWN",
        permalink: safeInstagramLink(item.permalink),
        preview_url: safeMediaPreview(item.media_type === "VIDEO" ? item.thumbnail_url : item.media_url),
        published_at: new Date(item.timestamp).toISOString(),
        like_count: publicCount(item.like_count),
        comments_count: publicCount(item.comments_count),
      };
    });
  return {
    instagram_id: String(data.id),
    username: String(data.username),
    name: typeof data.name === "string" ? data.name : null,
    profile_picture_url: safeMediaPreview(data.profile_picture_url),
    followers_count: publicCount(data.followers_count),
    media_count: publicCount(data.media_count),
    posts,
    partial: !!data.media?.paging?.next || publicCount(data.media_count) === null || data.media_count > posts.length,
  };
}

/** Só a foto do perfil, numa consulta leve: cobre quem ainda não teve coleta com foto e as fotos cujo endereço expirou. */
export async function discoverAvatar(
  username: string,
  { token, userId, version }: Pick<DiscoveryCredentials, "token" | "userId" | "version">,
): Promise<string | null> {
  const url = new URL(`https://graph.facebook.com/${version}/${userId}`);
  url.searchParams.set("fields", `business_discovery.username(${normalizeUsername(username)}){profile_picture_url}`);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  const json = await response.json();
  if (!response.ok || json.error) throw metaDiscoveryError(response.status, json.error, token);
  return safeMediaPreview(json.business_discovery?.profile_picture_url);
}
