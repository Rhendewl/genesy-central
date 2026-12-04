import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { LEAD_COLUNAS, entregarLead, enviarLeadCapi, enviarParaCrmGenesy, linhaParaLead, nomeDaPasta, paginaPorSlug } from "@/lib/lp/server";
import { telefoneComDdi, telefoneValido, type LpOrigem, type LpResposta } from "@/lib/lp/types";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CAMPOS_ORIGEM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "referrer", "url"] as const;

const curto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/**
 * Cadastro feito na landing page. Grava o lead e, antes de responder, tenta o
 * webhook do cliente, a API de Conversões e o CRM da Genesy. Nenhuma dessas
 * falhas impede o cadastro: o webhook que falhar é reenviado pelo cron.
 */
export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  const db = createAdminSupabaseClientSemCache();
  const pagina = await paginaPorSlug(db, params.slug);
  if (!pagina) return NextResponse.json({ error: "Página não encontrada" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  // Campo escondido: robôs preenchem, pessoas não.
  if (body.site) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });

  const nome = (curto(body.nome, 120) ?? "").replace(/\s+/g, " ");
  const whatsapp = telefoneComDdi(String(body.whatsapp ?? ""));
  const email = curto(body.email, 200)?.toLowerCase() ?? null;
  if (nome.length < 2) return NextResponse.json({ error: "Informe seu nome" }, { status: 400 });
  if (!telefoneValido(whatsapp)) return NextResponse.json({ error: "Informe um WhatsApp com DDD" }, { status: 400 });
  if (email && !EMAIL.test(email)) return NextResponse.json({ error: "Confira o e-mail" }, { status: 400 });
  if (pagina.conteudo.pedir_email && !email) return NextResponse.json({ error: "Informe seu e-mail" }, { status: 400 });

  // Só aceita respostas que existem na página (pergunta e opção).
  const enviadas = body.respostas && typeof body.respostas === "object" ? (body.respostas as Record<string, unknown>) : {};
  const respostas: LpResposta[] = [];
  for (const p of pagina.conteudo.perguntas) {
    const r = enviadas[p.id];
    if (typeof r === "string" && p.opcoes.includes(r)) respostas.push({ pergunta: p.pergunta, resposta: r });
  }

  const origemBruta = body.origem && typeof body.origem === "object" ? (body.origem as Record<string, unknown>) : {};
  const origem: LpOrigem = {};
  for (const campo of CAMPOS_ORIGEM) {
    const v = curto(origemBruta[campo], campo === "url" || campo === "referrer" ? 600 : 200);
    if (v) origem[campo] = v;
  }

  // Mesmo WhatsApp na mesma página nos últimos 10 minutos: não duplica.
  const { data: recente } = await db
    .from("lp_leads")
    .select("id")
    .eq("pagina_id", pagina.id)
    .eq("whatsapp", whatsapp)
    .gt("created_at", new Date(Date.now() - 10 * 60_000).toISOString())
    .limit(1)
    .maybeSingle();
  if (recente) return NextResponse.json({ ok: true, repetido: true });

  const eventoId = curto(body.evento_id, 80) ?? randomUUID();
  const { data: criado, error } = await db
    .from("lp_leads")
    .insert({
      pagina_id: pagina.id,
      owner_id: pagina.owner_id,
      nome,
      whatsapp,
      email,
      respostas,
      origem,
      evento_id: eventoId,
      webhook_status: pagina.webhook_url ? "pendente" : "sem_webhook",
    })
    .select(LEAD_COLUNAS)
    .single();
  if (error || !criado) {
    console.error("[landing-pages] falha ao gravar lead", error);
    return NextResponse.json({ error: "Não foi possível enviar agora. Tente de novo." }, { status: 500 });
  }
  const lead = linhaParaLead(criado);
  const cliente = await nomeDaPasta(db, pagina.pasta_id);

  const [, pixel, crmLeadId] = await Promise.all([
    entregarLead(db, pagina, lead, cliente).catch((e) => {
      console.error("[landing-pages] falha no webhook", e);
      return null;
    }),
    enviarLeadCapi(pagina, req, { eventoId, nome, whatsapp, email, fbp: curto(body.fbp, 200), fbc: curto(body.fbc, 300), url: origem.url ?? null }),
    enviarParaCrmGenesy(db, pagina, cliente, { nome, whatsapp, email, respostas, origem }),
  ]);
  if (pixel || crmLeadId) {
    await db.from("lp_leads").update({ ...(pixel ? { pixel_servidor: pixel } : {}), ...(crmLeadId ? { crm_lead_id: crmLeadId } : {}) }).eq("id", lead.id);
  }
  return NextResponse.json({ ok: true });
}
