import { NextRequest, NextResponse } from "next/server";
import { carregarEquipeExtra, erro, requireAoVivoAdmin } from "@/lib/aovivo/server";

export const dynamic = "force-dynamic";

/** Membros da equipe sem login: só o nome, para assinar mensagens do roteiro. */
export async function GET() {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  return NextResponse.json({ equipe_extra: await carregarEquipeExtra(auth.db, auth.ownerId) });
}

export async function POST(req: NextRequest) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { nome?: unknown } | null;
  const nome = typeof body?.nome === "string" ? body.nome.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  if (!nome) return erro("Escreva o nome", 400);

  const atuais = await carregarEquipeExtra(db, ownerId);
  const igual = atuais.find((m) => m.nome.toLocaleLowerCase("pt-BR") === nome.toLocaleLowerCase("pt-BR"));
  if (igual) return NextResponse.json({ membro: igual });
  if (atuais.length >= 200) return erro("Limite de 200 nomes", 400);

  const { data, error } = await db.from("aovivo_equipe_extra").insert({ owner_id: ownerId, nome }).select("id, nome").single();
  if (error) return erro(error.message);
  return NextResponse.json({ membro: { id: String(data.id), nome: String(data.nome) } });
}
