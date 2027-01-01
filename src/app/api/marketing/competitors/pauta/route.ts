import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro } from "@/lib/ritmo/servidor";
import { referenciaParaPrancheta } from "@/lib/marketing/competitor-pauta";

/** Leva um post de concorrente para a Prancheta da Obra Digital, como referência para o dono escrever a versão dele. */
export const POST = (req: NextRequest) => comAcesso(async ({ db, dono, pessoa }) => {
  const corpo = (await req.json().catch(() => null)) as { profile?: unknown; post?: unknown; vezes?: unknown } | null;
  const perfil = String(corpo?.profile ?? ""), post = String(corpo?.post ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(perfil) || !/^\d{1,40}$/.test(post)) return erro("Publicação inválida", 400);
  const [{ data: p }, { data: c }] = await Promise.all([
    db.from("marketing_competitor_posts").select("caption,media_type,permalink").eq("organization_id", dono).eq("profile_id", perfil).eq("id", post).maybeSingle(),
    db.from("marketing_competitors").select("username").eq("organization_id", dono).eq("id", perfil).maybeSingle(),
  ]);
  if (!p || !c) return erro("Publicação não encontrada", 404);
  const vezes = typeof corpo?.vezes === "number" && Number.isFinite(corpo.vezes) ? corpo.vezes : null;
  const linha = referenciaParaPrancheta({ username: c.username as string, caption: p.caption as string | null, media_type: p.media_type as string, permalink: p.permalink as string | null, vezes });
  // Tocar duas vezes no mesmo post não enche a Prancheta.
  const { data: ja } = await db.from("ritmo_plantas").select("id").eq("user_id", pessoa).eq("status", "nova").eq("headline", linha.headline).limit(1).maybeSingle();
  if (ja) return NextResponse.json({ planta: ja.id, repetida: true });
  const { data, error } = await db.from("ritmo_plantas").insert({ ...linha, owner_id: dono, user_id: pessoa, origem: "claude" }).select("id").single();
  if (error) throw new Error(error.message);
  return NextResponse.json({ planta: data.id }, { status: 201 });
});
