import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { encryptToken, verifyState } from "@/lib/crypto";
import { getMarketingServerContext } from "@/lib/marketing/server";
import { canAccess } from "@/lib/module-permissions";
import {
  exchangeUnifiedLoginCode,
  listDiscoveryAccounts,
  unifiedLoginConfig,
} from "@/lib/marketing/discovery-connection";
import { requestOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type DiscoveryState = Record<string, unknown> & {
  purpose: string;
  userId: string;
  organizationId: string;
};

function back(req: NextRequest, params: Record<string, string>) {
  const url = new URL("/marketing/concorrentes", requestOrigin(req));
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return NextResponse.redirect(url);
}

/** Retorno do Unified Login: salva as contas compartilhadas, com o token criptografado. */
export async function GET(req: NextRequest) {
  try {
    const code = req.nextUrl.searchParams.get("code");
    const stateParam = req.nextUrl.searchParams.get("state");
    if (!code || !stateParam || req.nextUrl.searchParams.get("error"))
      return back(req, { discovery_error: "authorization_denied" });

    let state: DiscoveryState;
    try {
      state = verifyState<DiscoveryState>(stateParam);
    } catch {
      return back(req, { discovery_error: "invalid_session" });
    }
    const supabase = await createServerSupabaseClient();
    const context = await getMarketingServerContext(supabase);
    if (
      state.purpose !== "competitor_discovery" ||
      !context.isAdmin ||
      !canAccess(context.permissions, "marketing.concorrentes", context.isAdmin) ||
      context.user.id !== state.userId ||
      context.organizationId !== state.organizationId
    )
      return back(req, { discovery_error: "invalid_session" });

    const config = unifiedLoginConfig();
    if (!config) return back(req, { discovery_error: "login_unavailable" });

    const redirectUri = `${requestOrigin(req)}/api/marketing/competitors/callback`;
    const token = await exchangeUnifiedLoginCode(config, code, redirectUri);
    const accounts = await listDiscoveryAccounts(token.accessToken, config.version);
    if (!accounts.length) return back(req, { discovery_error: "no_accounts" });

    const now = new Date().toISOString();
    const encrypted = encryptToken(token.accessToken);
    const db = createAdminSupabaseClient();
    // Todas as contas compartilhadas usam o mesmo token. A primeira passa a ser a origem
    // das consultas (a mais recente por updated_at).
    const rows = accounts.map((account, index) => ({
      organization_id: context.organizationId,
      connected_by: context.user.id,
      instagram_user_id: account.instagramUserId,
      username: account.username,
      name: account.name,
      profile_picture_url: account.profilePictureUrl,
      encrypted_access_token: encrypted,
      token_expires_at: token.expiresAt,
      status: "connected",
      last_error: null,
      updated_at: new Date(Date.parse(now) - index).toISOString(),
    }));
    const { error } = await db
      .from("marketing_discovery_connections")
      .upsert(rows, { onConflict: "organization_id,instagram_user_id" });
    if (error) {
      console.error("[competitors/callback] save failed", { code: error.code });
      return back(req, { discovery_error: error.code === "42P01" || error.code === "PGRST205" ? "migration_pending" : "connection_failed" });
    }
    return back(req, { discovery: "connected", account: accounts[0].username });
  } catch (error) {
    console.error("[competitors/callback]", error instanceof Error ? error.message : "falha");
    return back(req, { discovery_error: "connection_failed" });
  }
}
