import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { apiError, getMarketingServerContext } from "@/lib/marketing/server";
import { assertMarketingAccess } from "@/lib/marketing/instagram-access";
import { discoverAvatar, resolveDiscoveryCredentials } from "@/lib/marketing/competitor-discovery";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// O endereço da foto expira em alguns dias e a coleta é diária. Guardar por 12 h (e falha por 1 h)
// mantém isto em uma consulta leve por perfil, no máximo duas vezes por dia.
const guardadas = new Map<string, { url: string | null; ate: number }>();

/** Fotos dos perfis: { [id]: url }. Falha aqui nunca quebra a tela, que mostra as iniciais. */
export async function GET() {
  try {
    const sessao = await createServerSupabaseClient();
    const ctx = await getMarketingServerContext(sessao);
    assertMarketingAccess(ctx, "marketing.concorrentes");
    const { data, error } = await sessao.from("marketing_competitors").select("id,username").eq("organization_id", ctx.organizationId).limit(20);
    if (error) throw new Error(error.message);
    const perfis = (data ?? []) as Array<{ id: string; username: string }>, agora = Date.now();
    const faltam = perfis.filter((p) => (guardadas.get(p.id)?.ate ?? 0) < agora);
    if (faltam.length) {
      const credencial = await resolveDiscoveryCredentials(createAdminSupabaseClient(), ctx.organizationId).catch(() => null);
      if (credencial) await Promise.all(faltam.map(async (p) => {
        const url = await discoverAvatar(p.username, credencial).catch(() => null);
        guardadas.set(p.id, { url, ate: agora + (url ? 12 : 1) * 3_600_000 });
      }));
    }
    return NextResponse.json({ avatars: Object.fromEntries(perfis.flatMap((p) => { const url = guardadas.get(p.id)?.url; return url ? [[p.id, url]] : []; })) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    const { status, message } = apiError(e);
    return NextResponse.json({ error: status === 500 ? "Não foi possível carregar as fotos." : message }, { status });
  }
}
