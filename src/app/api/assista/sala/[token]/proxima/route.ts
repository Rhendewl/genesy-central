import { NextRequest, NextResponse } from "next/server";
import { novoToken, proximaSessao } from "@/lib/aovivo/server";
import { carregarPorToken } from "@/lib/aovivo/publico";

export const dynamic = "force-dynamic";

/** Quem se inscreveu e não assistiu entra na próxima sessão com os mesmos dados. */
export async function POST(_req: NextRequest, { params }: { params: { token: string } }) {
  const ctx = await carregarPorToken(params.token);
  if (!ctx) return NextResponse.json({ error: "Link inválido" }, { status: 404 });
  const { db, inscricao, evento, estado } = ctx;
  if (estado !== "encerrada") return NextResponse.json({ token: params.token });
  if (inscricao.entrou_em || !evento.publicado) return NextResponse.json({ error: "Esta transmissão não está no ar." }, { status: 409 });

  const sessao = await proximaSessao(db, evento.id);
  if (!sessao) return NextResponse.json({ error: "Não há outra transmissão agendada." }, { status: 409 });
  const { data: existente } = await db.from("aovivo_inscricoes").select("token").eq("sessao_id", sessao.id).eq("whatsapp", inscricao.whatsapp).maybeSingle();
  if (existente) return NextResponse.json({ token: existente.token });

  const { data: dados } = await db.from("aovivo_inscricoes").select("nome, whatsapp, email, crm_lead_id").eq("id", inscricao.id).maybeSingle();
  if (!dados) return NextResponse.json({ error: "Inscrição não encontrada" }, { status: 404 });
  const token = novoToken();
  const { error } = await db.from("aovivo_inscricoes").insert({ evento_id: evento.id, sessao_id: sessao.id, token, ...dados });
  if (error) return NextResponse.json({ error: "Não foi possível reservar a vaga" }, { status: 500 });
  return NextResponse.json({ token });
}
