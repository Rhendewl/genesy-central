import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { handleAstraCallsWebhook } from "@/lib/whatsapp-nurture/engine";
import { validAstraCallsSignature } from "@/lib/whatsapp-nurture/signature";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const secret = process.env.ASTRACALLS_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "webhook não configurado" }, { status: 503 });
  const raw = await req.text();
  if (!validAstraCallsSignature(raw, req.headers.get("x-webhook-signature"), secret)) {
    return NextResponse.json({ error: "assinatura inválida" }, { status: 401 });
  }
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return NextResponse.json({ error: "JSON inválido" }, { status: 400 }); }
  const result = await handleAstraCallsWebhook(createAdminSupabaseClient(), payload);
  return NextResponse.json({ ok: true, ...result });
}
