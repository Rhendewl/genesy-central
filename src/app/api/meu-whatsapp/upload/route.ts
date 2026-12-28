import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { LIMITE_MIDIA, midiaTipoDoNome } from "@/lib/whatsapp-central/rules";
import { WA_BUCKET } from "@/lib/whatsapp-central/server";
import { contextoCorretor, erro } from "@/lib/whatsapp-corretor/server";

export const dynamic = "force-dynamic";

/** URL assinada para o navegador subir a foto ou o arquivo do disparo direto ao Storage. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { nome?: unknown; tamanho?: unknown; corretor?: string } | null;
  const ctx = await contextoCorretor(body?.corretor);
  if ("response" in ctx) return ctx.response;
  const nome = typeof body?.nome === "string" ? body.nome.trim().slice(0, 200) : "";
  const tipo = midiaTipoDoNome(nome);
  if (!tipo) return erro("Envie foto (JPG, PNG), vídeo (MP4) ou documento (PDF, Word, Excel)", 400);
  const tamanho = Number(body?.tamanho);
  if (Number.isFinite(tamanho) && tamanho > LIMITE_MIDIA[tipo]) return erro(`Arquivo maior que o limite do WhatsApp para ${tipo} (${Math.round(LIMITE_MIDIA[tipo] / 1024 / 1024)} MB)`, 400);
  const ext = nome.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "bin";
  const path = `${ctx.ownerId}/corretor/${ctx.alvo.id}/${randomUUID()}.${ext}`;
  const { data, error } = await ctx.db.storage.from(WA_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return erro(error?.message ?? "Não foi possível preparar o envio do arquivo");
  return NextResponse.json({ bucket: WA_BUCKET, path, token: data.token, publicUrl: ctx.db.storage.from(WA_BUCKET).getPublicUrl(path).data.publicUrl, midia_tipo: tipo, midia_nome: nome });
}
