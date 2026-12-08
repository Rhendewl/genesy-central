import { NextResponse } from "next/server";
import { leadOriginKey } from "@/lib/crm/lead-filters";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

const legivel = (slug: string) => slug.replace(/^site_/, "Site: ").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** O que os filtros de público e os gatilhos oferecem: o mesmo que existe no CRM. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const [pipelines, tags, origens, perfis, leads] = await Promise.all([
    db.from("crm_pipelines").select("id,name,is_active,crm_stages(id,name,order_index,is_active,is_won,is_lost)").eq("user_id", ownerId).eq("is_active", true).order("created_at"),
    db.from("crm_pipeline_tags").select("id,name,color,pipeline_id").eq("user_id", ownerId).order("name"),
    db.from("crm_lead_origins").select("id,name").eq("user_id", ownerId),
    db.from("user_profiles").select("id,full_name,is_active").eq("owner_id", ownerId).eq("is_active", true).order("full_name"),
    db.from("leads").select("source,origin_id,campaign_name").eq("user_id", ownerId).order("created_at", { ascending: false }).limit(10000),
  ]);
  if (pipelines.error) return erro(pipelines.error.message);
  const nomeOrigem = new Map((origens.data ?? []).map((o) => [String(o.id), String(o.name)]));
  const contagemOrigem = new Map<string, number>();
  const contagemCampanha = new Map<string, number>();
  for (const lead of leads.data ?? []) {
    const chave = leadOriginKey({ origin_id: lead.origin_id as string | null, source: (lead.source as string | null) ?? "" });
    contagemOrigem.set(chave, (contagemOrigem.get(chave) ?? 0) + 1);
    const campanha = String(lead.campaign_name ?? "").trim();
    if (campanha) contagemCampanha.set(campanha, (contagemCampanha.get(campanha) ?? 0) + 1);
  }
  const ordenar = (m: Map<string, number>) => Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  return NextResponse.json({
    pipelines: (pipelines.data ?? []).map((p) => ({
      id: String(p.id),
      nome: String(p.name),
      etapas: ((p.crm_stages ?? []) as { id: string; name: string; order_index: number; is_active: boolean; is_won: boolean | null; is_lost: boolean | null }[])
        .filter((s) => s.is_active !== false)
        .sort((a, b) => a.order_index - b.order_index)
        .map((s) => ({ id: s.id, nome: s.name, final: Boolean(s.is_won || s.is_lost) })),
    })),
    tags: (tags.data ?? []).map((t) => ({ id: String(t.id), nome: String(t.name), cor: String(t.color ?? "#4a8fd4"), pipeline_id: String(t.pipeline_id) })),
    origens: ordenar(contagemOrigem)
      .filter(([chave]) => chave.startsWith("origin:") || chave.startsWith("source:"))
      .map(([chave, total]) => ({ id: chave, nome: chave.startsWith("origin:") ? nomeOrigem.get(chave.slice(7)) ?? "Origem removida" : legivel(chave.slice(7)), total })),
    campanhas: ordenar(contagemCampanha).slice(0, 200).map(([nome, total]) => ({ id: nome, nome, total })),
    responsaveis: (perfis.data ?? []).map((p) => ({ id: String(p.id), nome: String(p.full_name ?? "Sem nome") })),
  });
}
