import { NextRequest, NextResponse } from "next/server";
import { PAGINA_COLUNAS, erro, linhaParaPagina, novoSegredo, paginaDoDono, paginaParaPainel, requireLpAdmin } from "@/lib/lp/server";
import { slugLivre } from "@/lib/lp/slug";

export const dynamic = "force-dynamic";

/** Cópia em rascunho, com o mesmo conteúdo, pixel e webhook (pode ir para outra pasta). */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const original = await paginaDoDono(db, ownerId, params.id);
  if (!original) return erro("Página não encontrada", 404);
  const body = (await req.json().catch(() => null)) as { pasta_id?: string } | null;
  let pastaId = original.pasta_id;
  if (body?.pasta_id && body.pasta_id !== original.pasta_id) {
    const { data: pasta } = await db.from("lp_pastas").select("id").eq("id", body.pasta_id).eq("owner_id", ownerId).maybeSingle();
    if (!pasta) return erro("Pasta não encontrada", 400);
    pastaId = String(pasta.id);
  }
  const nome = `${original.nome} (cópia)`.slice(0, 120);
  const { data, error } = await db
    .from("lp_paginas")
    .insert({
      owner_id: ownerId,
      pasta_id: pastaId,
      nome,
      slug: await slugLivre(db, nome),
      modelo: original.modelo,
      conteudo: original.conteudo,
      meta_pixel_id: original.meta_pixel_id,
      meta_capi_token_encrypted: original.meta_capi_token_encrypted,
      meta_test_event_code: original.meta_test_event_code,
      webhook_url: original.webhook_url,
      webhook_segredo: original.webhook_url ? novoSegredo() : null,
      crm_pipeline_id: original.crm_pipeline_id,
      crm_stage_id: original.crm_stage_id,
      publicado: false,
    })
    .select(PAGINA_COLUNAS)
    .single();
  if (error) return erro(error.message);
  return NextResponse.json({ pagina: paginaParaPainel(linhaParaPagina(data)) });
}
