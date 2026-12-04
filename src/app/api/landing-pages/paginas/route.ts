import { NextRequest, NextResponse } from "next/server";
import { PAGINA_COLUNAS, erro, linhaParaPagina, paginaParaPainel, requireLpAdmin } from "@/lib/lp/server";
import { slugLivre } from "@/lib/lp/slug";
import { ehModelo, modeloInfo } from "@/lib/lp/types";

export const dynamic = "force-dynamic";

/** Cria uma página em rascunho, já com os textos do modelo escolhido. */
export async function POST(req: NextRequest) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { nome?: string; pasta_id?: string; modelo?: string } | null;
  const nome = (body?.nome ?? "").trim().slice(0, 120);
  if (!nome) return erro("Dê um nome à página", 400);
  if (!ehModelo(body?.modelo)) return erro("Escolha um modelo", 400);
  const { data: pasta } = await db.from("lp_pastas").select("id").eq("id", body?.pasta_id ?? "").eq("owner_id", ownerId).maybeSingle();
  if (!pasta) return erro("Pasta não encontrada", 404);
  const slug = await slugLivre(db, nome);
  const { data, error } = await db
    .from("lp_paginas")
    .insert({ owner_id: ownerId, pasta_id: pasta.id, nome, slug, modelo: body.modelo, conteudo: modeloInfo(body.modelo).conteudo })
    .select(PAGINA_COLUNAS)
    .single();
  if (error) return erro(error.message);
  return NextResponse.json({ pagina: paginaParaPainel(linhaParaPagina(data)) });
}
