import type { SupabaseClient } from "@supabase/supabase-js";
import { rankPosts, safeMediaPreview, type CompetitorPost } from "./competitor-domain";
import { followerGrowth } from "./competitor-insights";

/** Id do perfil da própria conta na tela de concorrentes (não existe em marketing_competitors). */
export const VOCE = "voce";

/**
 * O Instagram da própria conta, com as mesmas métricas públicas dos concorrentes (curtidas e comentários).
 * Usa a conta escolhida na Obra Digital ou a que faz as consultas. Sem conta sincronizada, devolve null:
 * a comparação some e o resto da tela continua.
 */
export async function meuPerfil(
  db: SupabaseClient,
  { organizationId, userId, username, since }: { organizationId: string; userId: string; username: string | null; since: string },
) {
  try {
    const aviso = await db.from("ritmo_avisos").select("instagram").eq("user_id", userId).maybeSingle();
    const contas = await db.from("marketing_instagram_connections")
      .select("id,username,display_name,profile_picture_url,followers_count")
      .eq("organization_id", organizationId).neq("status", "disconnected");
    const lista = (contas.data ?? []) as Array<{ id: string; username: string; display_name: string | null; profile_picture_url: string | null; followers_count: number | null }>;
    const conta = lista.find((c) => c.username === aviso.data?.instagram) ?? lista.find((c) => c.username === username);
    if (!conta) return null;
    const [midias, primeiro] = await Promise.all([
      db.from("marketing_instagram_media")
        .select("instagram_media_id,media_type,media_product_type,caption,permalink,published_at,likes,comments,last_synced_at,thumbnail_url,media_url")
        .eq("connection_id", conta.id).gte("published_at", since).order("published_at", { ascending: false }).limit(300),
      db.from("marketing_instagram_account_insights")
        .select("followers_count,insight_date").eq("connection_id", conta.id).gte("insight_date", since.slice(0, 10)).gt("followers_count", 0)
        .order("insight_date").limit(1),
    ]);
    if (midias.error) return null;
    const posts = (midias.data ?? []).filter((m) => m.media_product_type !== "STORY").map((m): CompetitorPost => ({
      id: String(m.instagram_media_id),
      profile_id: VOCE,
      media_type: m.media_product_type === "REELS" ? "VIDEO" : String(m.media_type),
      caption: m.caption as string | null,
      permalink: m.permalink as string | null,
      published_at: m.published_at as string,
      like_count: Number(m.likes ?? 0),
      comments_count: Number(m.comments ?? 0),
      collected_at: m.last_synced_at as string,
      preview_url: safeMediaPreview(m.thumbnail_url ?? m.media_url),
    }));
    const inicio = primeiro.data?.[0] as { followers_count: number; insight_date: string } | undefined;
    return {
      id: VOCE,
      username: conta.username,
      name: conta.display_name,
      avatar_url: safeMediaPreview(conta.profile_picture_url),
      followers_count: conta.followers_count || null,
      growth: followerGrowth(
        inicio && { followers_count: inicio.followers_count, collected_at: `${inicio.insight_date}T12:00:00Z` },
        { followers_count: conta.followers_count || null, collected_at: new Date().toISOString() },
      ),
      posts: rankPosts(posts),
    };
  } catch {
    return null;
  }
}

/** Chaves "perfil:post" guardadas pela equipe; null enquanto a tabela não existir (o botão não aparece). */
export async function postsGuardados(db: SupabaseClient, organizationId: string): Promise<string[] | null> {
  try {
    const { data, error } = await db.from("marketing_competitor_saved").select("profile_id,post_id").eq("organization_id", organizationId).limit(2000);
    return error ? null : (data ?? []).map((s) => `${s.profile_id}:${s.post_id}`);
  } catch {
    return null;
  }
}
