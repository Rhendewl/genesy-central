import { NextRequest, NextResponse } from "next/server";
import { ErroCorretor, MODELO_COLUNAS, linhaParaModelo, validarModelo } from "@/lib/whatsapp-corretor/rules";
import { contextoCorretor, erro } from "@/lib/whatsapp-corretor/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const ctx = await contextoCorretor(typeof body?.corretor === "string" ? body.corretor : null);
  if ("response" in ctx) return ctx.response;
  try {
    const modelo = validarModelo(body);
    if (modelo.padrao) {
      const { data: existente } = await ctx.db.from("wa_corretor_modelos").select("id").eq("profile_id", ctx.alvo.id).eq("padrao", true).maybeSingle();
      if (existente) return erro("Já existe um modelo padrão. Edite o que está lá.", 400);
    }
    const { data, error } = await ctx.db.from("wa_corretor_modelos")
      .insert({ ...modelo, profile_id: ctx.alvo.id, owner_id: ctx.ownerId })
      .select(MODELO_COLUNAS).single();
    if (error) return erro(error.message);
    return NextResponse.json({ modelo: linhaParaModelo(data as Record<string, unknown>) });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao salvar", e instanceof ErroCorretor ? 400 : 500);
  }
}
