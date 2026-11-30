// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  exchangeUnifiedLoginCode,
  listDiscoveryAccounts,
  sanitizeMetaMessage,
  unifiedLoginConfig,
  unifiedLoginUrl,
} from "../discovery-connection";
import { discoveryStatus, resolveDiscoveryCredentials } from "../competitor-discovery";
import { encryptToken } from "@/lib/crypto";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function loginEnv() {
  vi.stubEnv("FACEBOOK_APP_ID", "940597532199910");
  vi.stubEnv("FACEBOOK_APP_SECRET", "app-secret");
  vi.stubEnv("META_LOGIN_CONFIG_ID", "123456");
  vi.stubEnv("META_GRAPH_VERSION", "v25.0");
}

describe("Unified Login configuration", () => {
  it("stays unavailable until the app id, secret and config id are set", () => {
    vi.stubEnv("FACEBOOK_APP_ID", "");
    expect(unifiedLoginConfig()).toBeNull();
    loginEnv();
    vi.stubEnv("META_LOGIN_CONFIG_ID", "not-a-number");
    expect(unifiedLoginConfig()).toBeNull();
  });

  it("builds the Facebook Login for Business dialog with config_id and no scope", () => {
    loginEnv();
    const url = new URL(unifiedLoginUrl(unifiedLoginConfig()!, "https://dash.test/cb", "st"));
    expect(url.origin).toBe("https://www.facebook.com");
    expect(url.pathname).toBe("/v25.0/dialog/oauth");
    expect(url.searchParams.get("config_id")).toBe("123456");
    expect(url.searchParams.get("client_id")).toBe("940597532199910");
    expect(url.searchParams.get("scope")).toBeNull();
    expect(url.searchParams.get("state")).toBe("st");
    expect(url.href).not.toContain("app-secret");
  });
});

describe("Token exchange", () => {
  it("keeps a non-expiring system user token as is", async () => {
    loginEnv();
    const fetcher = vi.fn().mockResolvedValue(Response.json({ access_token: "suat" }));
    vi.stubGlobal("fetch", fetcher);
    const token = await exchangeUnifiedLoginCode(unifiedLoginConfig()!, "code", "https://dash.test/cb");
    expect(token).toEqual({ accessToken: "suat", expiresAt: null });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0][0])).toContain("graph.facebook.com/v25.0/oauth/access_token");
  });

  it("extends a short-lived user token", async () => {
    loginEnv();
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ access_token: "short", expires_in: 3600 }))
      .mockResolvedValueOnce(Response.json({ access_token: "long", expires_in: 5184000 }));
    vi.stubGlobal("fetch", fetcher);
    const token = await exchangeUnifiedLoginCode(unifiedLoginConfig()!, "code", "https://dash.test/cb");
    expect(token.accessToken).toBe("long");
    expect(Date.parse(token.expiresAt!)).toBeGreaterThan(Date.now() + 50 * 86400000);
    expect(new URL(String(fetcher.mock.calls[1][0])).searchParams.get("grant_type")).toBe("fb_exchange_token");
  });

  it("reports a refused exchange without leaking the secret or the code", async () => {
    loginEnv();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: { code: 100, message: "bad code app-secret" } }, { status: 400 })));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(exchangeUnifiedLoginCode(unifiedLoginConfig()!, "code", "https://dash.test/cb")).rejects.toMatchObject({ code: "exchange" });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("app-secret");
    warn.mockRestore();
  });
});

describe("Shared Instagram accounts", () => {
  it("reads accounts assigned in the business portfolio without a Page", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({
      data: [{ id: "17841400000000001", username: "lancastermatos", name: "Lancaster" }, { id: "bad", username: "x" }],
    }));
    vi.stubGlobal("fetch", fetcher);
    const accounts = await listDiscoveryAccounts("tok", "v25.0");
    expect(accounts).toEqual([{ instagramUserId: "17841400000000001", username: "lancastermatos", name: "Lancaster", profilePictureUrl: null }]);
    const [url, options] = fetcher.mock.calls[0];
    expect(String(url)).toContain("/me/assigned_instagram_accounts");
    expect(String(url)).not.toContain("tok");
    expect(options.headers.Authorization).toBe("Bearer tok");
  });

  it("looks up usernames when the edge returns only ids", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ data: [{ id: "17841400000000002" }] }))
      .mockResolvedValueOnce(Response.json({ id: "17841400000000002", username: "conta" }));
    vi.stubGlobal("fetch", fetcher);
    expect((await listDiscoveryAccounts("tok", "v25.0"))[0].username).toBe("conta");
  });

  it("falls back to Page-linked accounts for Page-based configurations", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: { code: 803, message: "unsupported" } }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ data: [{ instagram_business_account: { id: "17841400000000003", username: "pagina" } }, {}] }));
    vi.stubGlobal("fetch", fetcher);
    expect((await listDiscoveryAccounts("tok", "v25.0")).map(a => a.username)).toEqual(["pagina"]);
    expect(String(fetcher.mock.calls[1][0])).toContain("/me/accounts");
  });

  it("scrubs tokens and urls from Meta messages", () => {
    expect(sanitizeMetaMessage("tok failed at https://graph.facebook.com/x?access_token=tok", "tok")).not.toMatch(/tok|graph\.facebook/);
  });
});

function connectionsDb(rows: unknown[], error: { code?: string } | null = null) {
  const chain = {
    select: vi.fn(), eq: vi.fn(), order: vi.fn(),
    limit: vi.fn().mockResolvedValue({ data: error ? null : rows, error }),
  };
  for (const key of ["select", "eq", "order"] as const) chain[key].mockReturnValue(chain);
  return { db: { from: vi.fn(() => chain) } as unknown as SupabaseClient, chain };
}

describe("Credential resolution", () => {
  const key = "a".repeat(64);
  const row = (over: Record<string, unknown> = {}) => ({
    id: "conn", instagram_user_id: "17841400000000001", username: "lancastermatos", name: null, profile_picture_url: null,
    encrypted_access_token: encryptToken("connected-token"), token_expires_at: null, status: "connected",
    last_error: null, last_used_at: null, updated_at: "2026-11-30T00:00:00Z", ...over,
  });

  it("prefers the connected account and scopes the lookup to the organization", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", key);
    const { db, chain } = connectionsDb([row()]);
    const credentials = await resolveDiscoveryCredentials(db, "org");
    expect(credentials).toMatchObject({ token: "connected-token", userId: "17841400000000001", source: "connection", connectionId: "conn" });
    expect(chain.eq).toHaveBeenCalledWith("organization_id", "org");
  });

  it("skips refused or expired connections and falls back to legacy server credentials", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", key);
    vi.stubEnv("META_DISCOVERY_ACCESS_TOKEN", "legacy");
    vi.stubEnv("META_DISCOVERY_IG_USER_ID", "123");
    vi.stubEnv("META_DISCOVERY_GRAPH_VERSION", "v25.0");
    vi.stubEnv("META_DISCOVERY_ORGANIZATION_ID", "org");
    const { db } = connectionsDb([row({ status: "error" }), row({ id: "old", token_expires_at: "2020-01-01T00:00:00Z" })]);
    expect(await resolveDiscoveryCredentials(db, "org")).toMatchObject({ token: "legacy", source: "server" });
  });

  it("asks for a connection when nothing is available, even before the migration", async () => {
    vi.stubEnv("META_DISCOVERY_ACCESS_TOKEN", "");
    const { db } = connectionsDb([], { code: "42P01" });
    await expect(resolveDiscoveryCredentials(db, "org")).rejects.toMatchObject({ status: 503 });
  });

  it("reports status without exposing the token", async () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", key);
    loginEnv();
    const { db } = connectionsDb([row({ status: "error", last_error: "Expirou" })]);
    const status = await discoveryStatus(db, "org");
    expect(status).toMatchObject({ configured: false, loginAvailable: true, account: { username: "lancastermatos", status: "error", last_error: "Expirou" } });
    expect(JSON.stringify(status)).not.toContain("encrypted");
  });
});
