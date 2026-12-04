import { LP_SLUGS_RESERVADOS } from "./host";
import type { LpDb } from "./server";
import { slugTexto } from "./types";

/** Endereço livre a partir de um texto (acrescenta um sufixo curto se já existir). */
export async function slugLivre(db: LpDb, texto: string, ignorarId?: string): Promise<string> {
  const base = slugTexto(texto) || "pagina";
  let slug = LP_SLUGS_RESERVADOS.has(base) ? `${base}-lp` : base;
  for (let i = 0; i < 6; i++) {
    const { data } = await db.from("lp_paginas").select("id").eq("slug", slug).maybeSingle();
    if (!data || data.id === ignorarId) return slug;
    slug = `${base.slice(0, 54)}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return slug;
}
