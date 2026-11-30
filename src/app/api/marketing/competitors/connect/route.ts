import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { signState } from "@/lib/crypto";
import { apiError, getMarketingServerContext } from "@/lib/marketing/server";
import { assertMarketingAccess } from "@/lib/marketing/instagram-access";
import { unifiedLoginConfig, unifiedLoginUrl } from "@/lib/marketing/discovery-connection";
import { requestOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

/** Inicia o Unified Login da Meta para a conta que fará as consultas de concorrentes. */
export async function GET(req: NextRequest) {
  const back = (code: string) => {
    const url = new URL("/marketing/concorrentes", requestOrigin(req));
    url.searchParams.set("discovery_error", code);
    return NextResponse.redirect(url);
  };
  try {
    const supabase = await createServerSupabaseClient();
    const context = await getMarketingServerContext(supabase);
    assertMarketingAccess(context, "marketing.concorrentes");
    if (!context.isAdmin) return back("admin_only");
    const config = unifiedLoginConfig();
    if (!config) return back("login_unavailable");
    const state = signState({
      purpose: "competitor_discovery",
      userId: context.user.id,
      organizationId: context.organizationId,
      nonce: randomBytes(12).toString("hex"),
    });
    const redirectUri = `${requestOrigin(req)}/api/marketing/competitors/callback`;
    return NextResponse.redirect(unifiedLoginUrl(config, redirectUri, state));
  } catch (error) {
    const parsed = apiError(error);
    if (parsed.status === 401) return NextResponse.redirect(new URL("/auth", requestOrigin(req)));
    return back("connection_failed");
  }
}
