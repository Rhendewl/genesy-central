import { NextRequest, NextResponse } from "next/server";
import { encryptToken } from "@/lib/crypto";
import { validateWebhookUrl } from "@/lib/forms/webhook-delivery";
import { verifyPixelAccess } from "@/lib/site-meta-pixel";
import { PASTA_COLUNAS, erro, linhaParaPasta, pastaDoDono, requireLpAdmin } from "@/lib/lp/server";
import { normalizarMarca } from "@/lib/lp/types";

export const dynamic = "force-dynamic";

type Params = { params: { id: string } };

/**
 * Renomeia a pasta e grava o padrão do cliente: marca (logomarca, cores,
 * rodapé, WhatsApp) e integrações (pixel, token, webhook). O padrão vale para
 * as páginas criadas a partir de agora; as que já existem não mudam.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const pasta = await pastaDoDono(db, ownerId, params.id);
  if (!pasta) return erro("Pasta não encontrada", 404);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  const campos: Record<string, unknown> = {};

  if ("nome" in body) {
    const nome = String(body.nome ?? "").trim().slice(0, 80);
    if (!nome) return erro("Dê um nome à pasta", 400);
    campos.nome = nome;
  }
  if ("marca" in body) campos.marca = normalizarMarca(body.marca);

  if ("meta_pixel_id" in body) {
    const id = String(body.meta_pixel_id ?? "").replace(/\D/g, "").slice(0, 30);
    campos.meta_pixel_id = id || null;
    if (!id) campos.meta_capi_token_encrypted = null;
  }
  if ("meta_capi_token" in body) {
    const token = String(body.meta_capi_token ?? "").trim();
    if (!token) campos.meta_capi_token_encrypted = null;
    else {
      const pixel = (campos.meta_pixel_id as string | null | undefined) ?? pasta.meta_pixel_id;
      if (!pixel) return erro("Informe o ID do pixel antes do token", 400);
      if (!process.env.TOKEN_ENCRYPTION_KEY) return erro("A chave de criptografia do servidor não está configurada", 500);
      const conferido = await verifyPixelAccess(pixel, token);
      if (!conferido.ok) return erro(`O Meta recusou o token: ${conferido.error}`, 400);
      campos.meta_capi_token_encrypted = encryptToken(token);
    }
  }
  if ("webhook_url" in body) {
    const url = String(body.webhook_url ?? "").trim().slice(0, 1000);
    if (!url) campos.webhook_url = null;
    else {
      try {
        await validateWebhookUrl(url);
      } catch (e) {
        return erro(e instanceof Error ? e.message : "Endereço do webhook inválido", 400);
      }
      campos.webhook_url = url;
    }
  }

  if (!Object.keys(campos).length) return NextResponse.json({ pasta: linhaParaPasta({ ...pasta }) });
  const { data, error } = await db.from("lp_pastas").update(campos).eq("id", pasta.id).select(PASTA_COLUNAS).single();
  if (error) return erro(error.message);
  return NextResponse.json({ pasta: linhaParaPasta(data) });
}

/** Só exclui pasta vazia: as páginas (e os leads delas) saem uma a uma, de propósito. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { count } = await db.from("lp_paginas").select("id", { count: "exact", head: true }).eq("pasta_id", params.id).eq("owner_id", ownerId);
  if ((count ?? 0) > 0) return erro("Exclua ou mova as páginas desta pasta antes de excluir a pasta", 409);
  const { error } = await db.from("lp_pastas").delete().eq("id", params.id).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
