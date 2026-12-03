import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { carregarEventoDoDono, erro, requireAoVivoAdmin } from "@/lib/aovivo/server";

export const dynamic = "force-dynamic";

const BUCKET = "aovivo-midia";

/** URL assinada para o navegador enviar a imagem (banner) direto ao Storage. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);
  const body = (await req.json().catch(() => null)) as { nome?: string } | null;
  const ext = (body?.nome ?? "").toLowerCase().match(/\.(jpe?g|png|webp|gif)$/)?.[1];
  if (!ext) return erro("Envie uma imagem JPG, PNG ou WebP", 400);
  const path = `${ownerId}/${evento.id}/${randomUUID()}.${ext}`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return erro(error?.message ?? "Não foi possível preparar o envio");
  const publicUrl = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  return NextResponse.json({ bucket: BUCKET, path, token: data.token, publicUrl });
}
