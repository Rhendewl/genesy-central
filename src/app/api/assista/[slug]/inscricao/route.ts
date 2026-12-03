import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { rotuloSessao } from "@/lib/aovivo/agenda";
import { enviarParaCrm, novoToken, proximaSessao, telefoneNormalizado } from "@/lib/aovivo/server";
import { eventoPorSlug } from "@/lib/aovivo/publico";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Variações do mesmo celular (com e sem o nono dígito). */
function variacoes(tel: string): string[] {
  const com9 = tel.length === 12 ? `${tel.slice(0, 4)}9${tel.slice(4)}` : tel;
  const sem9 = tel.length === 13 ? tel.slice(0, 4) + tel.slice(5) : tel;
  // Inscrições antigas podem estar gravadas sem o 55 na frente.
  return Array.from(new Set([com9, sem9, com9.slice(2), sem9.slice(2)]));
}

/**
 * Inscrição na próxima transmissão do evento. Devolve o token do link pessoal.
 * Quem já assistiu a uma sessão deste evento não entra de novo.
 */
export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  const db = createAdminSupabaseClientSemCache();
  const evento = await eventoPorSlug(db, params.slug);
  if (!evento) return NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { nome?: string; whatsapp?: string; email?: string; site?: string } | null;
  if (!body) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  // Campo escondido: robôs preenchem, pessoas não.
  if (body.site) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });

  const nome = (body.nome ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  const whatsapp = telefoneNormalizado(body.whatsapp ?? "");
  const email = (body.email ?? "").trim().toLowerCase().slice(0, 200) || null;
  if (nome.length < 2) return NextResponse.json({ error: "Informe seu nome" }, { status: 400 });
  if (whatsapp.length < 12 || whatsapp.length > 13) return NextResponse.json({ error: "Informe um WhatsApp com DDD" }, { status: 400 });
  if (!email || !EMAIL.test(email)) return NextResponse.json({ error: "Informe um e-mail válido" }, { status: 400 });

  const sessao = await proximaSessao(db, evento.id);
  if (!sessao) return NextResponse.json({ error: "Esta transmissão não está no ar.", estado: "fora_do_ar" }, { status: 409 });

  const { data: anteriores } = await db
    .from("aovivo_inscricoes")
    .select("token, sessao_id, entrou_em, crm_lead_id, aovivo_sessoes(fim)")
    .eq("evento_id", evento.id)
    .in("whatsapp", variacoes(whatsapp));
  const minhas = anteriores ?? [];

  const mesma = minhas.find((i) => i.sessao_id === sessao.id);
  if (mesma) return NextResponse.json({ token: mesma.token });

  const agora = Date.now();
  const jaAssistiu = minhas.some((i) => {
    const s = i.aovivo_sessoes as { fim?: string } | { fim?: string }[] | null;
    const fim = Array.isArray(s) ? s[0]?.fim : s?.fim;
    return Boolean(i.entrou_em) && fim && Date.parse(fim) <= agora;
  });
  if (jaAssistiu) return NextResponse.json({ error: "Esta transmissão não está mais no ar para você.", estado: "ja_assistiu" }, { status: 409 });

  const token = novoToken();
  const leadExistente = minhas.find((i) => i.crm_lead_id)?.crm_lead_id ?? null;
  const { data: ins, error } = await db
    .from("aovivo_inscricoes")
    .insert({ evento_id: evento.id, sessao_id: sessao.id, token, nome, whatsapp, email, crm_lead_id: leadExistente })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: "Não foi possível concluir a inscrição" }, { status: 500 });

  if (!leadExistente) {
    const leadId = await enviarParaCrm(db, evento.owner_id, evento, { nome, whatsapp, email, sessaoRotulo: rotuloSessao(sessao.inicio) });
    if (leadId) await db.from("aovivo_inscricoes").update({ crm_lead_id: leadId }).eq("id", ins.id);
  }
  return NextResponse.json({ token });
}
