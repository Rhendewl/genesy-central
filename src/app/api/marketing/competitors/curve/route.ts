import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { apiError, getMarketingServerContext } from "@/lib/marketing/server";
import { assertMarketingAccess } from "@/lib/marketing/instagram-access";

export const dynamic = "force-dynamic";

/** Como o post cresceu nas coletas dos primeiros 10 dias: [{ dia, curtidas, comentarios }]. */
export async function GET(req: NextRequest) {
  try {
    const db = await createServerSupabaseClient();
    const ctx = await getMarketingServerContext(db);
    assertMarketingAccess(ctx, "marketing.concorrentes");
    const perfil = req.nextUrl.searchParams.get("profile") ?? "", post = req.nextUrl.searchParams.get("post") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(perfil) || !/^\d{1,40}$/.test(post)) throw Object.assign(new Error("Publicação inválida"), { status: 400 });
    const { data: p } = await db.from("marketing_competitor_posts").select("published_at").eq("organization_id", ctx.organizationId).eq("profile_id", perfil).eq("id", post).maybeSingle();
    if (!p) throw Object.assign(new Error("Publicação não encontrada"), { status: 404 });
    const inicio = Date.parse(p.published_at as string);
    const { data, error } = await db.from("marketing_competitor_snapshots").select("collected_at,posts")
      .eq("organization_id", ctx.organizationId).eq("profile_id", perfil)
      .gte("collected_at", new Date(inicio).toISOString()).lte("collected_at", new Date(inicio + 10 * 86_400_000).toISOString())
      .order("collected_at").limit(12);
    if (error) throw new Error(error.message);
    const pontos = (data ?? []).flatMap((s) => {
      const item = (Array.isArray(s.posts) ? s.posts : []).find((x: { id?: unknown }) => x?.id === post) as { like_count?: number | null; comments_count?: number | null } | undefined;
      return item ? [{ dia: (Date.parse(s.collected_at as string) - inicio) / 86_400_000, curtidas: item.like_count ?? null, comentarios: item.comments_count ?? null }] : [];
    });
    return NextResponse.json({ pontos }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    const { status, message } = apiError(e);
    return NextResponse.json({ error: status === 500 ? "Não foi possível ler o crescimento deste post." : message }, { status });
  }
}
