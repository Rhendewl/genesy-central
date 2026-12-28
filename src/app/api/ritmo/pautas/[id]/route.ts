import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro, lerPautas, sincronizarInstagram } from "@/lib/ritmo/servidor";
import { lerPauta, mudarStatus, proximaVaga, type Pauta } from "@/lib/ritmo/regras";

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
