import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { BUCKET_CAPAS, BUCKET_MATERIAIS, requireMembrosAdmin } from "@/lib/membros/server";
import { safeFileName } from "@/lib/membros/admin-resources";

export const dynamic = "force-dynamic";

/**
 * Gera uma URL assinada para o navegador enviar o arquivo direto ao Storage
 * (sem passar o arquivo pelo servidor do app).
 *  - destino "capa": imagem pública (capa/banner de formação ou módulo)
 *  - destino "material": arquivo privado da aula (PDF, planilha, zip...)
 */
export async function POST(req: NextRequest) {
  const auth = await requireMembrosAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;

  const body = (await req.json().catch(() => null)) as { destino?: string; nome?: string } | null;
  const destino = body?.destino;
  if ((destino !== "capa" && destino !== "material") || typeof body?.nome !== "string") {
    return NextResponse.json({ error: "Corpo inválido" }, { status: 400 });
  }

  const bucket = destino === "capa" ? BUCKET_CAPAS : BUCKET_MATERIAIS;
  const path = `${ownerId}/${randomUUID()}-${safeFileName(body.nome)}`;
  const { data, error } = await db.storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) {
    return NextResponse.json({ error: error?.message ?? "Não foi possível preparar o envio" }, { status: 500 });
  }

  const publicUrl = destino === "capa" ? db.storage.from(bucket).getPublicUrl(path).data.publicUrl : null;
  return NextResponse.json({ bucket, path, token: data.token, signedUrl: data.signedUrl, publicUrl });
}
