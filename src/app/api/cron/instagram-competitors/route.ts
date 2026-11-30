import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { syncCompetitor } from "@/lib/marketing/competitor-sync";
import { DiscoveryError,discoveryIssue } from "@/lib/marketing/discovery-error";
import { discover,discoveryOrganizations,resolveDiscoveryCredentials } from "@/lib/marketing/competitor-discovery";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(req: NextRequest) {
  const received =
    req.headers.get("x-cron-secret") ??
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const expectedHash = process.env.INSTAGRAM_SCHEDULER_SECRET_SHA256;
  const receivedHash = createHash("sha256")
    .update(received ?? "")
    .digest("hex");
  const vaultAuthorized = Boolean(
    received &&
    expectedHash &&
    /^[a-f0-9]{64}$/.test(expectedHash) &&
    timingSafeEqual(Buffer.from(expectedHash), Buffer.from(receivedHash)),
  );
  if (
    !vaultAuthorized &&
    (!process.env.CRON_SECRET || received !== process.env.CRON_SECRET)
  )
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const db = createAdminSupabaseClient();
  const diagnosticId=req.nextUrl.searchParams.get("diagnose");
  if(diagnosticId){
    if(!/^[0-9a-f-]{36}$/i.test(diagnosticId))return NextResponse.json({error:"Perfil inválido"},{status:400});
    const target=await db.from("marketing_competitors").select("organization_id,username").eq("id",diagnosticId).maybeSingle();
    if(target.error||!target.data)return NextResponse.json({error:"Perfil não encontrado"},{status:404});
    try{const credentials=await resolveDiscoveryCredentials(db,target.data.organization_id);const observed=await discover(target.data.organization_id,target.data.username,credentials);return NextResponse.json({diagnostic:true,available:true,source:credentials.source,username:observed.username,publicPosts:observed.posts.length},{headers:{"Cache-Control":"no-store"}});}
    catch(e){return NextResponse.json({diagnostic:true,available:false,error:e instanceof DiscoveryError?e.message:e instanceof Error?e.message:"Diagnóstico não concluído",...discoveryIssue(e),detail:e instanceof DiscoveryError?e.diagnostic:undefined},{headers:{"Cache-Control":"no-store"}});}
  }
  let organizations: string[];
  try {
    organizations = await discoveryOrganizations(db);
  } catch {
    return NextResponse.json({ error: "Falha ao consultar conexões" }, { status: 500 });
  }
  if (!organizations.length)
    return NextResponse.json(
      { skipped: true, reason: "Nenhuma conta conectada para consultar concorrentes" },
      { status: 200 },
    );
  // Até dois perfis por chamada no total, como antes: o agendamento roda a cada hora.
  const { data, error } = await db
    .from("marketing_competitors")
    .select("id,organization_id")
    .in("organization_id", organizations)
    .eq("active", true)
    .lte("next_sync_at", new Date().toISOString())
    .order("next_sync_at")
    .limit(2);
  if (error)
    return NextResponse.json(
      { error: "Falha ao consultar perfis" },
      { status: 500 },
    );
  const results = [];
  const limited = new Set<string>();
  for (const row of data ?? []) {
    if (limited.has(row.organization_id)) continue;
    try {
      results.push({
        id: row.id,
        success: true,
        ...(await syncCompetitor(db, row.organization_id, row.id)),
      });
    } catch (error) {
      results.push({ id: row.id, success: false });
      if (
        typeof error === "object" &&
        error &&
        "status" in error &&
        error.status === 429
      )
        limited.add(row.organization_id);
    }
  }
  return NextResponse.json({ results });
}

export const POST = GET;
