import { NextRequest, NextResponse } from "next/server";
import { exigirAdminGideon } from "@/lib/gideon/acesso";
import { sugerirTipoEtapa, type TipoEtapa } from "@/lib/gideon/regras";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const TIPOS: TipoEtapa[] = ["andamento", "espera", "encerrada"];

// GET /api/gideon/etapas → etapas ativas por pipeline, com o tipo atual e a sugestão do Gideon
export async function GET() {
  const acesso = await exigirAdminGideon();
  if (!acesso.ok) return NextResponse.json({ error: acesso.error }, { status: acesso.status });
  const db = createAdminSupabaseClient();

  const [{ data: pipelines, error: pErr }, { data: stages, error: sErr }] = await Promise.all([
    db.from("crm_pipelines").select("id,name,order_index").eq("user_id", acesso.ownerId).eq("is_active", true).order("order_index"),
    db.from("crm_stages").select("id,pipeline_id,name,order_index,is_active,is_won,is_lost,stage_kind").eq("user_id", acesso.ownerId).order("order_index"),
  ]);
  if (pErr || sErr) return NextResponse.json({ error: (pErr ?? sErr)?.message }, { status: 500 });

  const pipelineIds = (pipelines ?? []).map(p => p.id as string);
  const contagem = new Map<string, number>();
  if (pipelineIds.length > 0) {
    const { data: leads } = await db.from("leads").select("stage_id").eq("user_id", acesso.ownerId)
      .in("pipeline_id", pipelineIds).or("is_pipeline_copy.is.null,is_pipeline_copy.eq.false").limit(20000);
    for (const l of leads ?? []) contagem.set(l.stage_id as string, (contagem.get(l.stage_id as string) ?? 0) + 1);
  }

  const resultado = (pipelines ?? []).map(p => ({
    id: p.id,
    name: p.name,
    etapas: (stages ?? [])
      .filter(s => s.pipeline_id === p.id && s.is_active !== false)
      .map(s => ({
        id: s.id as string,
        name: s.name as string,
        leads: contagem.get(s.id as string) ?? 0,
        fixa: !!(s.is_won || s.is_lost),
        revisada: !!s.stage_kind,
        tipo: (s.is_won || s.is_lost ? "encerrada" : s.stage_kind ?? sugerirTipoEtapa(s as { name: string; is_won: boolean; is_lost: boolean })) as TipoEtapa,
      })),
  })).filter(p => p.etapas.length > 0);

  return NextResponse.json({ pipelines: resultado });
}

// POST /api/gideon/etapas  { itens: [{ id, tipo }] } → grava o tipo das etapas (não mexe em ganho, perda nem automações)
export async function POST(req: NextRequest) {
  const acesso = await exigirAdminGideon();
  if (!acesso.ok) return NextResponse.json({ error: acesso.error }, { status: acesso.status });

  const body = await req.json().catch(() => null) as { itens?: unknown } | null;
  const itens = Array.isArray(body?.itens)
    ? (body.itens as Array<{ id?: unknown; tipo?: unknown }>).filter(i => typeof i.id === "string" && TIPOS.includes(i.tipo as TipoEtapa)).slice(0, 500)
    : [];
  if (itens.length === 0) return NextResponse.json({ error: "Nada para salvar" }, { status: 400 });

  const db = createAdminSupabaseClient();

  // Etapas de ganho e perda ficam como estão: lê antes e grava só as outras,
  // filtrando por id (filtro "or" em update quebra no PostgREST self-host).
  const { data: atuais, error: erroLeitura } = await db.from("crm_stages")
    .select("id,is_won,is_lost").eq("user_id", acesso.ownerId).in("id", itens.map(i => i.id as string));
  if (erroLeitura) return NextResponse.json({ error: erroLeitura.message }, { status: 500 });
  const editaveis = new Set((atuais ?? []).filter(s => !s.is_won && !s.is_lost).map(s => s.id as string));

  let salvas = 0;
  for (const tipo of TIPOS) {
    const ids = itens.filter(i => i.tipo === tipo && editaveis.has(i.id as string)).map(i => i.id as string);
    if (ids.length === 0) continue;
    const { data, error } = await db.from("crm_stages").update({ stage_kind: tipo })
      .eq("user_id", acesso.ownerId).in("id", ids).select("id");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    salvas += data?.length ?? 0;
  }
  return NextResponse.json({ ok: true, salvas });
}
