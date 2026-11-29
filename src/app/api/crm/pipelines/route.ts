import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

export async function GET(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const all = new URL(req.url).searchParams.get("all") === "1";

  let query = supabase
    .from("crm_pipelines")
    .select("*, crm_stages(*)")
    .order("order_index", { ascending: true })
    .order("order_index", { foreignTable: "crm_stages", ascending: true });

  if (!all) query = query.eq("is_active", true);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ pipelines: data });
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const body = await req.json() as Record<string, unknown>;
  const name = body.name as string | undefined;

  if (!name?.trim()) {
    return NextResponse.json({ error: "Nome é obrigatório" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("crm_pipelines")
    .insert({
      name:        name.trim(),
      default_assignee_id: typeof body.default_assignee_id === "string" ? body.default_assignee_id || null : null,
      description: (body.description as string | null) ?? null,
      color:       (body.color as string) ?? "#4a8fd4",
      icon:        (body.icon  as string) ?? "kanban",
      order_index: (body.order_index as number) ?? 0,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Modelo: copia as etapas (e as regras de cada etapa) de outra pipeline da conta.
  const templateId = typeof body.template_pipeline_id === "string" ? body.template_pipeline_id : "";
  if (templateId) {
    const { data: stages, error: templateError } = await supabase.from("crm_stages")
      .select("name,description,color,icon,order_index,is_active,allow_free_move,require_note,require_attachment,allow_edit,legacy_column,is_won,is_lost,metric_type,stage_kind")
      .eq("pipeline_id", templateId).order("order_index");
    if (templateError || !stages?.length) {
      await supabase.from("crm_pipelines").delete().eq("id", data.id);
      return NextResponse.json({ error: "Não foi possível copiar as etapas da pipeline modelo." }, { status: 400 });
    }
    const copied = await supabase.from("crm_stages").insert(stages.map(stage => ({ ...stage, pipeline_id: data.id })));
    if (copied.error) {
      await supabase.from("crm_pipelines").delete().eq("id", data.id);
      return NextResponse.json({ error: `Não foi possível copiar as etapas: ${copied.error.message}` }, { status: 400 });
    }
  }
  return NextResponse.json({ pipeline: data }, { status: 201 });
}
