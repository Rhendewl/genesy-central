import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro, lerPautas, sincronizarInstagram } from "@/lib/ritmo/servidor";
import { EntradaInvalida, lerPauta, mudarStatus, proximaVaga, type Pauta } from "@/lib/ritmo/regras";

type Params = { params: Promise<{ id: string }> };

export const PATCH = (req: NextRequest, { params }: Params) => comAcesso(async ({ db, dono, pessoa }) => {
  const { id } = await params;
  const { data: atual, error: e } = await db.from("ritmo_pautas").select("*").eq("id", id).eq("user_id", pessoa).maybeSingle();
  if (e) throw new Error(e.message);
  if (!atual) return erro("Pauta não encontrada", 404);
  const corpo = await req.json().catch(() => null);
  const agora = new Date();
  const muda = { ...lerPauta(corpo, false), ...(corpo && "status" in corpo ? mudarStatus(atual as Pauta, corpo.status, agora, corpo.motivo) : {}) } as Record<string, unknown>;
  const p = atual as Pauta;
  // "Já programei no Instagram": a pauta está feita, então sai de "Na fila" e espera o horário em "Gravadas".
  if (muda.programada === true && (p.status === "pronta" || p.status === "sugerida") && !("status" in muda)) Object.assign(muda, mudarStatus(p, "gravada", agora));
  const quandoFica = "publicar_em" in muda ? (muda.publicar_em as string | null) : p.publicar_em;
  if ((muda.programada === true || (p.programada && "publicar_em" in muda)) && !quandoFica) throw new EntradaInvalida("Marque o dia e a hora em que o post vai ao ar");
  if ((muda.programada ?? p.programada) && quandoFica && new Date(quandoFica).getTime() <= agora.getTime() && (muda.status ?? p.status) !== "publicada" && (muda.status ?? p.status) !== "descartada") Object.assign(muda, { status: "publicada", publicada_em: quandoFica, gravada_em: p.gravada_em ?? quandoFica });
  // Usar uma ideia: ela entra na fila com o próximo dia livre.
  if (p.status === "sugerida" && muda.status === "pronta" && !("publicar_em" in muda)) muda.publicar_em = proximaVaga(p.tipo, await lerPautas(db, pessoa), agora);
  // Guarda o texto do agente na primeira edição: é com isso que ele aprende a fala.
  if (p.origem && p.origem !== "manual" && !p.original && (("roteiro" in muda && muda.roteiro !== p.roteiro) || ("aberturas" in muda && JSON.stringify(muda.aberturas) !== JSON.stringify(p.aberturas)))) muda.original = { aberturas: p.aberturas, roteiro: p.roteiro };
  const { data, error } = await db.from("ritmo_pautas").update({ ...muda, updated_at: agora.toISOString() }).eq("id", id).eq("user_id", pessoa).select("*").single();
  if (error) throw new Error(error.message);
  // "Já postei": busca o post no Instagram agora, sem segurar a resposta; a ligação acontece na próxima leitura.
  if (muda.status === "publicada" && !p.ig_media_id) void sincronizarInstagram(db, dono, pessoa);
  return NextResponse.json({ pauta: data });
});

export const DELETE = (_req: NextRequest, { params }: Params) => comAcesso(async ({ db, pessoa }) => {
  const { id } = await params;
  const { error } = await db.from("ritmo_pautas").delete().eq("id", id).eq("user_id", pessoa);
  if (error) throw new Error(error.message);
  return NextResponse.json({ ok: true });
});
