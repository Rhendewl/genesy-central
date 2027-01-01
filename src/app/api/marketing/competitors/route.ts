import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { getMarketingServerContext, apiError } from "@/lib/marketing/server";
import { assertMarketingAccess } from "@/lib/marketing/instagram-access";
import { discoveryIssue } from "@/lib/marketing/discovery-error";
import { discoveryStatus } from "@/lib/marketing/competitor-discovery";
import { meuPerfil, postsGuardados } from "@/lib/marketing/competitor-own";
import {
  competitorUsernameInput,
  rankPosts,
  safeMediaPreview,
  type CompetitorPost,
} from "@/lib/marketing/competitor-domain";
import { syncCompetitor } from "@/lib/marketing/competitor-sync";
import { followerGrowth } from "@/lib/marketing/competitor-insights";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const failure = (error: unknown) => {
  const parsed = apiError(error);
  return NextResponse.json(
    {
      error:
        parsed.status === 500
          ? "Não foi possível acessar a inteligência de concorrentes. Verifique a migração e a configuração do servidor."
          : parsed.message,
      ...discoveryIssue(error),
    },
    { status: parsed.status },
  );
};
export async function GET(req: NextRequest) {
  try {
    const db = await createServerSupabaseClient();
    const ctx = await getMarketingServerContext(db);
    assertMarketingAccess(ctx, "marketing.concorrentes");
    const days = Number(req.nextUrl.searchParams.get("days") ?? 30);
    if (![30, 60, 90].includes(days))
      throw Object.assign(new Error("Período inválido"), { status: 400 });
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const [profiles, posts, discovery] = await Promise.all([
      db
        .from("marketing_competitors")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .order("created_at"),
      db
        .from("marketing_competitor_posts")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .gte("published_at", since)
        .order("published_at", { ascending: false })
        .limit(1000),
      // Tabela de conexões é só do servidor: lida com service_role após validar a sessão.
      discoveryStatus(createAdminSupabaseClient(), ctx.organizationId),
    ]);
    for (const r of [profiles, posts])
      if (r.error) throw new Error(r.error.message);
    // Latest observation already stores its public media previews in JSON. No
    // additional Meta calls or schema changes are needed to display the gallery.
    const previews = new Map<string, string>();
    const extras = new Map<string, { avatar_url: string | null; growth: { percent: number; days: number } | null }>();
    await Promise.all((profiles.data ?? []).map(async (p: {id: string}) => {
      const [latest, first] = await Promise.all([
        db.from("marketing_competitor_snapshots")
          .select("posts,followers_count,collected_at").eq("organization_id", ctx.organizationId).eq("profile_id", p.id)
          .order("collected_at", { ascending: false }).limit(1),
        db.from("marketing_competitor_snapshots")
          .select("followers_count,collected_at").eq("organization_id", ctx.organizationId).eq("profile_id", p.id)
          .gte("collected_at", since).not("followers_count", "is", null)
          .order("collected_at").limit(1),
      ]);
      extras.set(p.id, {
        avatar_url: safeMediaPreview(latest.data?.[0]?.posts?.find?.((item: { profile_picture_url?: unknown }) => item?.profile_picture_url)?.profile_picture_url),
        growth: followerGrowth(first.data?.[0], latest.data?.[0]),
      });
      // Missing preview is non-fatal: metrics remain available independently.
      if (latest.error) return;
      for (const item of latest.data?.[0]?.posts ?? []) {
        const url = safeMediaPreview(item.preview_url);
        if (typeof item.id === "string" && url) previews.set(`${p.id}:${item.id}`, url);
      }
    }));
    let history: unknown[] = [];
    const profileId = req.nextUrl.searchParams.get("profile");
    if (profileId) {
      if (!/^[0-9a-f-]{36}$/i.test(profileId))
        throw Object.assign(new Error("Perfil inválido"), { status: 400 });
      const result = await db
        .from("marketing_competitor_snapshots")
        .select("id,collected_at,followers_count")
        .eq("organization_id", ctx.organizationId)
        .eq("profile_id", profileId)
        .order("collected_at", { ascending: false })
        .limit(90);
      if (result.error) throw new Error(result.error.message);
      history = result.data ?? [];
    }
    const admin = createAdminSupabaseClient();
    const [voce, guardados] = await Promise.all([
      // O perfil da própria conta entra na comparação só para administradores.
      ctx.isAdmin ? meuPerfil(admin, { organizationId: ctx.organizationId, userId: ctx.user.id, username: discovery.account?.username ?? null, since }) : null,
      postsGuardados(admin, ctx.organizationId),
    ]);
    return NextResponse.json(
      {
        profiles: (profiles.data ?? []).map((p: { id: string }) => ({ ...p, ...extras.get(p.id) })),
        voce,
        guardados,
        posts: rankPosts(((posts.data ?? []) as CompetitorPost[]).map(p => ({ ...p, preview_url: previews.get(`${p.profile_id}:${p.id}`) ?? null }))),
        history,
        truncated: posts.data?.length === 1000,
        isAdmin: ctx.isAdmin,
        configured: discovery.configured,
        discovery,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(req: NextRequest) {
  try {
    const session = await createServerSupabaseClient();
    const ctx = await getMarketingServerContext(session);
    assertMarketingAccess(ctx, "marketing.concorrentes");
    if (Number(req.headers.get("content-length") ?? 0) > 4096)
      throw Object.assign(new Error("Requisição muito grande"), {
        status: 413,
      });
    const body = await req.json().catch(() => null);
    // Guardar referência é de quem usa a tela; gerenciar perfis é só de administrador.
    if (body?.action === "save" || body?.action === "unsave") {
      if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || typeof body.post !== "string" || !/^\d{1,40}$/.test(body.post))
        throw Object.assign(new Error("Publicação inválida"), { status: 400 });
      const saved = createAdminSupabaseClient().from("marketing_competitor_saved");
      const { error } = body.action === "save"
        ? await saved.upsert({ profile_id: body.id, post_id: body.post, organization_id: ctx.organizationId, saved_by: ctx.user.id })
        : await saved.delete().eq("organization_id", ctx.organizationId).eq("profile_id", body.id).eq("post_id", body.post);
      if (error) throw Object.assign(new Error("Não foi possível guardar esta publicação. Tente de novo."), { status: 409 });
      return NextResponse.json({ success: true });
    }
    if (!ctx.isAdmin)
      throw Object.assign(
        new Error("Apenas administradores podem gerenciar concorrentes."),
        { status: 403 },
      );
    if (!body || !["add", "sync", "toggle", "delete", "disconnect"].includes(body.action))
      throw Object.assign(new Error("Ação inválida"), { status: 400 });
    const db = createAdminSupabaseClient();
    if (body.action === "disconnect") {
      if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id))
        throw Object.assign(new Error("Conexão inválida"), { status: 400 });
      // Remove todas as contas que compartilham o mesmo login, para não sobrar token órfão.
      const { data: target, error: findError } = await db
        .from("marketing_discovery_connections")
        .select("encrypted_access_token")
        .eq("organization_id", ctx.organizationId)
        .eq("id", body.id)
        .maybeSingle();
      if (findError) throw new Error("Não foi possível desconectar a conta.");
      if (!target)
        throw Object.assign(new Error("Conexão não encontrada"), { status: 404 });
      const removed = await db
        .from("marketing_discovery_connections")
        .delete()
        .eq("organization_id", ctx.organizationId)
        .eq("encrypted_access_token", target.encrypted_access_token);
      if (removed.error) throw new Error("Não foi possível desconectar a conta.");
      return NextResponse.json({ success: true });
    }
    if (body.action === "add") {
      const username = competitorUsernameInput(body.username);
      const { data:created,error } = await db.from("marketing_competitors")
        .insert({ organization_id:ctx.organizationId,username }).select("id,username").single();
      if(error)throw Object.assign(new Error(error.code==="23505"?"Este perfil já está na sua lista.":error.code==="P0001"?"Limite de 20 perfis por organização atingido.":"Não foi possível cadastrar o perfil."),{status:409});
      let collection:Record<string,unknown>|null=null;
      if(body.collect===true){
        try{collection={success:true,...await syncCompetitor(db,ctx.organizationId,created.id)};}
        catch(e){collection={success:false,error:apiError(e).status===500?"Coleta não confirmada. O perfil foi cadastrado e pode ser consultado novamente pela próxima janela.":apiError(e).message,...discoveryIssue(e)};}
      }
      return NextResponse.json({success:true,profile:created,collection},{status:201});
    }
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id))
      throw Object.assign(new Error("Perfil inválido"), { status: 400 });
    const { data: profile, error } = await db
      .from("marketing_competitors")
      .select("*")
      .eq("organization_id", ctx.organizationId)
      .eq("id", body.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!profile)
      throw Object.assign(new Error("Perfil não encontrado"), { status: 404 });
    if (body.action === "sync")
      return NextResponse.json(
        await syncCompetitor(db, ctx.organizationId, profile.id),
      );
    if (body.action === "toggle" && typeof body.active !== "boolean")
      throw Object.assign(new Error("Estado inválido"), { status: 400 });
    const result =
      body.action === "delete"
        ? await db
            .from("marketing_competitors")
            .delete()
            .eq("id", profile.id)
            .eq("organization_id", ctx.organizationId)
        : await db
            .from("marketing_competitors")
            .update({ active: body.active })
            .eq("id", profile.id)
            .eq("organization_id", ctx.organizationId);
    if (result.error) throw new Error(result.error.message);
    return NextResponse.json({ success: true });
  } catch (error) {
    return failure(error);
  }
}
