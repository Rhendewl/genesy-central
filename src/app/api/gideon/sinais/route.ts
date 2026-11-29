import { NextRequest, NextResponse } from "next/server";
import { exigirAdminGideon } from "@/lib/gideon/acesso";

export const dynamic = "force-dynamic";

const SEVERITY_ORDER = { alta: 0, media: 1, baixa: 2 } as const;

// GET /api/gideon/sinais → sinais vivos (abertos e vistos) + contagem de não vistos
export async function GET() {
  const acesso = await exigirAdminGideon();
  if (!acesso.ok) return NextResponse.json({ error: acesso.error }, { status: acesso.status });

  const { data, error } = await acesso.supabase
    .from("gideon_sinais")
    .select("id, rule_code, module, severity, title, detail, action_url, metrics, status, first_seen_at, last_seen_at")
    .eq("owner_id", acesso.ownerId)
    .in("status", ["aberto", "visto"])
    .order("last_seen_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const sinais = (data ?? []).sort((a, b) =>
    SEVERITY_ORDER[a.severity as keyof typeof SEVERITY_ORDER] - SEVERITY_ORDER[b.severity as keyof typeof SEVERITY_ORDER]);
  return NextResponse.json({
    sinais,
    naoVistos: sinais.filter(s => s.status === "aberto").length,
  });
}

// PATCH /api/gideon/sinais  { ids: string[], status: "visto" | "descartado" }
export async function PATCH(req: NextRequest) {
  const acesso = await exigirAdminGideon();
  if (!acesso.ok) return NextResponse.json({ error: acesso.error }, { status: acesso.status });

  const body = await req.json().catch(() => null) as { ids?: unknown; status?: unknown } | null;
  const ids = Array.isArray(body?.ids) ? body.ids.filter((id): id is string => typeof id === "string").slice(0, 100) : [];
  const status = body?.status;
  if (ids.length === 0 || (status !== "visto" && status !== "descartado")) {
    return NextResponse.json({ error: "Informe ids e status (visto ou descartado)" }, { status: 400 });
  }

  const now = new Date().toISOString();
  let query = acesso.supabase
    .from("gideon_sinais")
    .update(status === "visto" ? { status, seen_at: now } : { status })
    .eq("owner_id", acesso.ownerId)
    .in("id", ids);
  // "Visto" só vale para o que ainda está aberto; descartar vale para aberto ou visto.
  query = status === "visto" ? query.eq("status", "aberto") : query.in("status", ["aberto", "visto"]);
  const { error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
