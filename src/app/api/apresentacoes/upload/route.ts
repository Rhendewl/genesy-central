import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { BUCKET_APRESENTACOES, erro, requireApresentacoesAdmin } from "@/lib/apresentacoes/server";

export const dynamic = "force-dynamic";

/** URL assinada para o navegador enviar a foto/logo direto ao Storage. */
export async function POST(req: NextRequest) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as { nome?: string } | null;
  if (typeof body?.nome !== "string") return erro("Corpo inválido", 400);
  const nome = body.nome.normalize("NFD").replace(/[^\w.-]+/g, "-").slice(-80) || "imagem";
  const path = `${auth.ownerId}/${randomUUID()}-${nome}`;
  const { data, error } = await auth.db.storage.from(BUCKET_APRESENTACOES).createSignedUploadUrl(path);
  if (error || !data) return erro(error?.message ?? "Não foi possível preparar o envio");
  const publicUrl = auth.db.storage.from(BUCKET_APRESENTACOES).getPublicUrl(path).data.publicUrl;
  return NextResponse.json({ bucket: BUCKET_APRESENTACOES, path, token: data.token, publicUrl });
}
