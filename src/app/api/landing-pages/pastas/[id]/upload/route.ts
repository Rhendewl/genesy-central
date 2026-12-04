import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { LP_BUCKET, erro, pastaDoDono, requireLpAdmin } from "@/lib/lp/server";

export const dynamic = "force-dynamic";

/**
 * URLs assinadas para o navegador enviar imagens direto ao Storage. Aceita
 * vários nomes de uma vez (logomarca do cliente), para não fazer uma ida ao servidor por foto.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const pasta = await pastaDoDono(db, ownerId, params.id);
  if (!pasta) return erro("Pasta não encontrada", 404);
  const body = (await req.json().catch(() => null)) as { nomes?: unknown } | null;
  const nomes = Array.isArray(body?.nomes) ? body.nomes.filter((n): n is string => typeof n === "string").slice(0, 12) : [];
  if (!nomes.length) return erro("Nenhuma imagem para enviar", 400);
  const envios = await Promise.all(
    nomes.map(async (nome) => {
      const ext = nome.toLowerCase().match(/\.(jpe?g|png|webp|svg)$/)?.[1];
      if (!ext) return null;
      const path = `${ownerId}/pasta-${pasta.id}/${randomUUID()}.${ext}`;
      const { data, error } = await db.storage.from(LP_BUCKET).createSignedUploadUrl(path);
      if (error || !data) return null;
      return { path, token: data.token, publicUrl: db.storage.from(LP_BUCKET).getPublicUrl(path).data.publicUrl };
    }),
  );
  if (envios.every((e) => !e)) return erro("Envie imagens JPG, PNG, WebP ou SVG", 400);
  return NextResponse.json({ bucket: LP_BUCKET, envios });
}
