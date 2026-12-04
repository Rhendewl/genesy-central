import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { processarWebhook } from "@/lib/whatsapp-central/engine";
import { lerWebhook } from "@/lib/whatsapp-central/meta";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Verificação do endereço pela Meta (feita uma vez, ao cadastrar o webhook). */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("hub.mode");
  const token = req.nextUrl.searchParams.get("hub.verify_token");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");
  const expected = process.env.WHATSAPP_VERIFY_TOKEN ?? process.env.META_VERIFY_TOKEN;
  if (mode === "subscribe" && challenge && expected && token === expected) return new NextResponse(challenge);
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

function assinaturaValida(corpo: string, assinatura: string | null, segredo: string) {
  if (!assinatura?.startsWith("sha256=")) return false;
  const esperada = Buffer.from(`sha256=${createHmac("sha256", segredo).update(corpo, "utf8").digest("hex")}`);
  const recebida = Buffer.from(assinatura);
  return recebida.length === esperada.length && timingSafeEqual(recebida, esperada);
}

/** Respostas dos leads, entregue/lido/falhou e aprovação de modelos. */
export async function POST(req: NextRequest) {
  const corpo = await req.text();
  const segredo = process.env.WHATSAPP_APP_SECRET ?? process.env.META_APP_SECRET;
  if (!segredo) return NextResponse.json({ error: "App secret do WhatsApp não configurado" }, { status: 503 });
  if (!assinaturaValida(corpo, req.headers.get("x-hub-signature-256"), segredo)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(corpo);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  try {
    const resultado = await processarWebhook(createAdminSupabaseClient(), lerWebhook(payload));
    return NextResponse.json({ acknowledged: true, ...resultado });
  } catch (e) {
    // 500 faz a Meta reenviar; a entrada é protegida contra repetição pelo id da mensagem.
    console.error("[whatsapp-central/webhook]", e);
    return NextResponse.json({ error: "Falha ao processar o evento" }, { status: 500 });
  }
}
