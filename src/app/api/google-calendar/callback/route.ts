// GET /api/google-calendar/callback?code=xxx&state=xxx
// Public route (Google redirects here — no session cookie available).
// Auth is derived from the signed state parameter.

export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient }  from "@/lib/supabase-admin";
import { verifyState, encryptToken }  from "@/lib/crypto";
import {
  exchangeCodeForTokens,
  fetchUserInfo,
}                                     from "@/lib/google-calendar/google-oauth-service";
import { GoogleConnectionRepository } from "@/lib/google-calendar/google-connection-repository";
import { requestOrigin } from "@/lib/request-origin";

type OAuthState = { userId: string; returnTo: string; ts: number; waAgenda?: { ownerId: string; convite: boolean } };

export async function GET(req: NextRequest) {
  const origin   = requestOrigin(req);
  const errorUrl = `${origin}/agendamentos?tab=integracoes&google_error=1`;

  try {
    const code     = req.nextUrl.searchParams.get("code");
    const stateRaw = req.nextUrl.searchParams.get("state");
    const denied   = req.nextUrl.searchParams.get("error");

    if (denied || !code || !stateRaw) {
      console.warn("[google/callback] Access denied or missing params:", { denied, code: !!code });
      return NextResponse.redirect(errorUrl);
    }

    // Verify signed state — extracts userId without needing a session cookie
    const { userId, returnTo, waAgenda } = verifyState<OAuthState>(stateRaw);

    // Agenda do atendimento por IA (Central do WhatsApp): conexão própria, guardada à parte.
    if (waAgenda) {
      const destino = waAgenda.convite ? `${origin}/api/whatsapp-central/agenda/convite/pronto` : `${origin}/whatsapp?aba=agenda`;
      const tokens = await exchangeCodeForTokens(code);
      if (!tokens.refresh_token) return NextResponse.redirect(`${destino}${destino.includes("?") ? "&" : "?"}agenda_erro=sem_permissao`);
      const info = await fetchUserInfo(tokens.access_token);
      const db = createAdminSupabaseClient();
      const { error } = await db.from("wa_agendas").upsert({
        owner_id: waAgenda.ownerId,
        nome: info.name ?? info.email,
        google_email: info.email,
        access_token: encryptToken(tokens.access_token),
        refresh_token: encryptToken(tokens.refresh_token),
        token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
        erro: null,
        criado_por: userId || null,
      }, { onConflict: "owner_id,google_email" });
      if (error) console.error("[google/callback] wa_agendas:", error.message);
      // O link de convite vale uma conexão só.
      if (waAgenda.convite) await db.from("wa_agenda_config").update({ convite_token: null, convite_expira_em: null }).eq("owner_id", waAgenda.ownerId);
      return NextResponse.redirect(`${destino}${destino.includes("?") ? "&" : "?"}${error ? "agenda_erro=1" : "agenda_conectada=1"}`);
    }

    const safeReturn = /^\/[a-zA-Z]/.test(returnTo ?? "") ? returnTo : "/agendamentos";

    // Exchange authorization code for tokens
    const tokens = await exchangeCodeForTokens(code);

    if (!tokens.refresh_token) {
      // This can happen if prompt=consent was not used or the user already authorized
      // Redirect with a specific error so the UI can instruct the user to re-authorize
      console.error("[google/callback] No refresh_token in response — consent may have been skipped");
      return NextResponse.redirect(`${origin}/agendamentos?tab=integracoes&google_error=no_refresh_token`);
    }

    // Fetch Google account info
    const userInfo = await fetchUserInfo(tokens.access_token);

    // Encrypt sensitive tokens before storing
    const encryptedAccess  = encryptToken(tokens.access_token);
    const encryptedRefresh = encryptToken(tokens.refresh_token);
    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

    // Upsert connection (service role — bypasses RLS since we verified state)
    const db   = createAdminSupabaseClient();
    const repo = new GoogleConnectionRepository(db);
    await repo.upsert({
      user_id:                userId,
      google_account_email:   userInfo.email,
      google_account_name:    userInfo.name   ?? null,
      google_account_picture: userInfo.picture ?? null,
      access_token:           encryptedAccess,
      refresh_token:          encryptedRefresh,
      token_expires_at:       expiresAt,
      scopes:                 tokens.scope.split(" "),
      is_active:              true,
    });

    console.info(`[google/callback] Connected for user ${userId} (${userInfo.email})`);
    return NextResponse.redirect(
      `${origin}${safeReturn}?tab=integracoes&google_connected=1`
    );
  } catch (err) {
    console.error("[google/callback] Error:", err);
    return NextResponse.redirect(errorUrl);
  }
}
