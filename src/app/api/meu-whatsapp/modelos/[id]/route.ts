import { NextRequest, NextResponse } from "next/server";
import { ErroCorretor, MODELO_COLUNAS, linhaParaModelo, validarModelo } from "@/lib/whatsapp-corretor/rules";
import { UUID, contextoCorretor, erro } from "@/lib/whatsapp-corretor/server";

export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  if (!UUID.test(params.id)) return erro("Modelo inválido.", 400);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const ctx = await contextoCorretor(typeof body?.corretor === "string" ? body.corretor : null);
  if ("response" in ctx) return ctx.response;
  try {
    const { data: atual } = await ctx.db.from("wa_corretor_modelos").select("id, padrao").eq("id", params.id).eq("profile_id", ctx.alvo.id).maybeSingle();
    if (!atual) return erro("Modelo não encontrado.", 404);
    const modelo = validarModelo({ ...body, padrao: atual.padrao === true });
    const { data, error } = await ctx.db.from("wa_corretor_modelos")
      .update({ ...modelo, updated_at: new Date().toISOString() })
      .eq("id", params.id).eq("profile_id", ctx.alvo.id)
      .select(MODELO_COLUNAS).single();
    if (error) return erro(error.message);
    return NextResponse.json({ modelo: linhaParaModelo(data as Record<string, unknown>) });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao salvar", e instanceof ErroCorretor ? 400 : 500);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  if (!UUID.test(params.id)) return erro("Modelo inválido.", 400);
  const ctx = await contextoCorretor(req.nextUrl.searchParams.get("corretor"));
  if ("response" in ctx) return ctx.response;
  const { error } = await ctx.db.from("wa_corretor_modelos").delete().eq("id", params.id).eq("profile_id", ctx.alvo.id);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
