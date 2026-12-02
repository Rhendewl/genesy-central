import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { rotuloSessao, sessoesAbertas } from "@/lib/aovivo/agenda";
import { enviarParaCrm, garantirSessao, novoToken } from "@/lib/aovivo/server";
import { eventoPorSlug } from "@/lib/aovivo/publico";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Inscrição numa sessão. Devolve o token do link pessoal. */
export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  const db = createAdminSupabaseClient();
  const evento = await eventoPorSlug(db, params.slug);
  if (!evento) return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { nome?: string; whatsapp?: string; email?: string; inicio?: string; site?: string } | null;
  if (!body) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  // Campo escondido: robôs preenchem, pessoas não.
  if (body.site) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });

  const nome = (body.nome ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  const whatsapp = (body.whatsapp ?? "").replace(/[^\d+]/g, "").slice(0, 20);
  const email = (body.email ?? "").trim().toLowerCase().slice(0, 200) || null;
  if (nome.length < 2) return NextResponse.json({ error: "Informe seu nome" }, { status: 400 });
  if (whatsapp.replace(/\D/g, "").length < 10) return NextResponse.json({ error: "Informe um WhatsApp com DDD" }, { status: 400 });
  if (email && !EMAIL.test(email)) return NextResponse.json({ error: "E-mail inválido" }, { status: 400 });

  const abertas = sessoesAbertas(evento, Date.now(), 4);
  const escolhida = abertas.find((d) => d.toISOString() === body.inicio) ?? null;
  if (!escolhida) return NextResponse.json({ error: "Essa sessão não está mais aberta. Escolha outra." }, { status: 409 });

  const sessao = await garantirSessao(db, evento, escolhida);
  if (!sessao) return NextResponse.json({ error: "Não foi possível reservar a vaga. Tente de novo." }, { status: 500 });

  // Mesma pessoa na mesma sessão: devolve o link que ela já tem.
  const { data: existente } = await db.from("aovivo_inscricoes").select("token").eq("sessao_id", sessao.id).eq("whatsapp", whatsapp).maybeSingle();
  if (existente) return NextResponse.json({ token: existente.token });

  const token = novoToken();
  const { data: ins, error } = await db
    .from("aovivo_inscricoes")
    .insert({ evento_id: evento.id, sessao_id: sessao.id, token, nome, whatsapp, email })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: "Não foi possível concluir a inscrição" }, { status: 500 });

  const leadId = await enviarParaCrm(db, evento.owner_id, evento, { nome, whatsapp, email, sessaoRotulo: rotuloSessao(escolhida) });
  if (leadId) await db.from("aovivo_inscricoes").update({ crm_lead_id: leadId }).eq("id", ins.id);

  return NextResponse.json({ token });
}
