import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { paginaPorSlug } from "@/lib/lp/server";

export const dynamic = "force-dynamic";

/** Conta uma visita (o navegador chama uma vez por sessão). */
export async function POST(_req: NextRequest, { params }: { params: { slug: string } }) {
  const db = createAdminSupabaseClientSemCache();
  const pagina = await paginaPorSlug(db, params.slug);
  if (!pagina) return NextResponse.json({ ok: false }, { status: 404 });
  await db.rpc("lp_registrar_visita", { p_pagina: pagina.id });
  return NextResponse.json({ ok: true });
}
