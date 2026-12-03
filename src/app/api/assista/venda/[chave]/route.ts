import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { chaveTelefone } from "@/lib/aovivo/server";

export const dynamic = "force-dynamic";

/**
 * Webhook de vendas do checkout (Hotmart, Kiwify, Eduzz, Asaas, Stripe…).
 * A chave na URL identifica o evento. A pessoa é achada pelo e-mail ou pelo
 * celular da compra; a inscrição mais recente dela fica marcada como compra.
 */

type Achado = { emails: Set<string>; telefones: Set<string>; valores: number[]; status: string[] };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CHAVES_TEL = /phone|telefone|celular|mobile|whatsapp|checkout_phone/i;
const CHAVES_VALOR = /^(price|value|valor|amount|total|full_price|charge_amount|order_value|product_base_price)$/i;
const CHAVES_STATUS = /^(status|event|order_status|payment_status|webhook_event_type)$/i;

/** Percorre o JSON do checkout e junta e-mails, telefones, valores e status. */
function varrer(valor: unknown, achado: Achado, chave = "", nivel = 0) {
  if (nivel > 8 || valor === null || valor === undefined) return;
  if (Array.isArray(valor)) {
    for (const v of valor.slice(0, 50)) varrer(v, achado, chave, nivel + 1);
    return;
  }
  if (typeof valor === "object") {
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) varrer(v, achado, k, nivel + 1);
    return;
  }
  const texto = String(valor).trim();
  if (EMAIL.test(texto)) achado.emails.add(texto.toLowerCase());
  else if (CHAVES_TEL.test(chave) && texto.replace(/\D/g, "").length >= 10) achado.telefones.add(chaveTelefone(texto));
  if (CHAVES_VALOR.test(chave)) {
    const n = Number(texto.replace(",", "."));
    if (Number.isFinite(n) && n > 0) achado.valores.push(n);
  }
  if (CHAVES_STATUS.test(chave)) achado.status.push(texto.toLowerCase());
}

const RECUSADA = /refund|reembols|cancel|chargeback|recus|refused|declined|expired|expirad|pending|aguardando|waiting|billet_printed|boleto/;

export async function POST(req: NextRequest, { params }: { params: { chave: string } }) {
  const chave = params.chave;
  if (!chave || chave.length < 16) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  const db = createAdminSupabaseClientSemCache();
  const { data: evento } = await db.from("aovivo_eventos").select("id, demonstracao").eq("webhook_chave", chave).maybeSingle();
  if (!evento) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  // Evento de demonstração não registra vendas.
  if (evento.demonstracao) return NextResponse.json({ ok: true, ignorado: "demonstracao" });

  const texto = await req.text();
  let corpo: unknown = null;
  try {
    corpo = JSON.parse(texto);
  } catch {
    corpo = Object.fromEntries(new URLSearchParams(texto));
  }
  const achado: Achado = { emails: new Set(), telefones: new Set(), valores: [], status: [] };
  varrer(corpo, achado);

  // Só conta compra aprovada: ignora reembolso, cancelamento e boleto pendente.
  if (achado.status.some((s) => RECUSADA.test(s)) && !achado.status.some((s) => /approved|aprovad|paid|pago|complete|conclu/.test(s))) {
    return NextResponse.json({ ok: true, ignorado: "status" });
  }
  if (!achado.emails.size && !achado.telefones.size) return NextResponse.json({ ok: true, ignorado: "sem_contato" });

  const { data: inscricoes } = await db
    .from("aovivo_inscricoes")
    .select("id, email, whatsapp, created_at, comprou_em")
    .eq("evento_id", evento.id)
    .order("created_at", { ascending: false })
    .limit(20000);
  const alvo = (inscricoes ?? []).find(
    (i) => (i.email && achado.emails.has(String(i.email).toLowerCase())) || achado.telefones.has(chaveTelefone(i.whatsapp)),
  );
  if (!alvo) return NextResponse.json({ ok: true, ignorado: "sem_inscricao" });
  if (!alvo.comprou_em) {
    await db
      .from("aovivo_inscricoes")
      .update({ comprou_em: new Date().toISOString(), valor_compra: achado.valores.length ? Math.max(...achado.valores) : null })
      .eq("id", alvo.id);
  }
  return NextResponse.json({ ok: true, inscricao: alvo.id });
}
