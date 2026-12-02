import { NextRequest, NextResponse } from "next/server";
import { rotuloSessao, sessoesAbertas } from "@/lib/aovivo/agenda";
import { garantirSessao, novoToken } from "@/lib/aovivo/server";
import { carregarPorToken } from "@/lib/aovivo/publico";

export const dynamic = "force-dynamic";

/** Quem perdeu a sessão entra na próxima com os mesmos dados. Devolve o novo link. */
export async function POST(_req: NextRequest, { params }: { params: { token: string } }) {
  const ctx = await carregarPorToken(params.token);
  if (!ctx) return NextResponse.json({ error: "Link inválido" }, { status: 404 });
  const { db, inscricao, evento, estado } = ctx;
  if (estado === "sala" || estado === "espera") return NextResponse.json({ token: params.token });
  if (!evento.publicado) return NextResponse.json({ error: "Não há novas sessões" }, { status: 409 });

  const proxima = sessoesAbertas(evento, Date.now(), 1)[0];
  if (!proxima) return NextResponse.json({ error: "Não há novas sessões agendadas" }, { status: 409 });
  const sessao = await garantirSessao(db, evento, proxima);
  if (!sessao) return NextResponse.json({ error: "Não foi possível reservar a vaga" }, { status: 500 });

  const { data: dados } = await db.from("aovivo_inscricoes").select("nome, whatsapp, email, crm_lead_id").eq("id", inscricao.id).maybeSingle();
  if (!dados) return NextResponse.json({ error: "Inscrição não encontrada" }, { status: 404 });
  const { data: existente } = await db.from("aovivo_inscricoes").select("token").eq("sessao_id", sessao.id).eq("whatsapp", dados.whatsapp).maybeSingle();
  if (existente) return NextResponse.json({ token: existente.token, sessao: rotuloSessao(proxima) });

  const token = novoToken();
  const { error } = await db.from("aovivo_inscricoes").insert({
    evento_id: evento.id,
    sessao_id: sessao.id,
    token,
    nome: dados.nome,
    whatsapp: dados.whatsapp,
    email: dados.email,
    crm_lead_id: dados.crm_lead_id,
  });
  if (error) return NextResponse.json({ error: "Não foi possível reservar a vaga" }, { status: 500 });
  return NextResponse.json({ token, sessao: rotuloSessao(proxima) });
}
