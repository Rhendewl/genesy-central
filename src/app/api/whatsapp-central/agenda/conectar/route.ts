import { NextResponse } from "next/server";
import { signState } from "@/lib/crypto";
import { buildAuthorizationUrl } from "@/lib/google-calendar/google-oauth-service";
import { requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

/** Quem está logado conecta uma conta do Google como agenda do atendimento. O Google pergunta qual conta. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const state = signState({ userId: auth.userId, returnTo: "/whatsapp", waAgenda: { ownerId: auth.ownerId, convite: false } });
  return NextResponse.redirect(buildAuthorizationUrl(state, { escolherConta: true }));
}
