import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { LP_BUCKET, erro, paginaDoDono, requireLpAdmin } from "@/lib/lp/server";

export const dynamic = "force-dynamic";

/** URL assinada para o navegador enviar a imagem direto ao Storage. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const pagina = await paginaDoDono(db, ownerId, params.id);
  if (!pagina) return erro("Página não encontrada", 404);
  const body = (await req.json().catch(() => null)) as { nome?: string } | null;
  const ext = (body?.nome ?? "").toLowerCase().match(/\.(jpe?g|png|webp|svg)$/)?.[1];
  if (!ext) return erro("Envie uma imagem JPG, PNG, WebP ou SVG", 400);
  const path = `${ownerId}/${pagina.id}/${randomUUID()}.${ext}`;
  const { data, error } = await db.storage.from(LP_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return erro(error?.message ?? "Não foi possível preparar o envio");
  const publicUrl = db.storage.from(LP_BUCKET).getPublicUrl(path).data.publicUrl;
  return NextResponse.json({ bucket: LP_BUCKET, path, token: data.token, publicUrl });
}
