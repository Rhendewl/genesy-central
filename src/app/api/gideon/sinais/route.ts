import { NextRequest, NextResponse } from "next/server";
import { exigirAdminGideon } from "@/lib/gideon/acesso";
import { etiquetaGideon, fecharTarefas, inicioDoDia } from "@/lib/gideon/tarefas";
import { todayInFortaleza } from "@/lib/crm/sale";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const SEVERITY_ORDER = { alta: 0, media: 1, baixa: 2 } as const;

const STATUS_TAREFA: Record<string, string> = { a_fazer: "a fazer", em_andamento: "em andamento", aguardando: "aguardando", concluido: "concluída" };

// GET /api/gideon/sinais → sinais vivos (abertos e vistos), a tarefa ligada a cada um e a contagem de não vistos
export async function GET() {
  const acesso = await exigirAdminGideon();
  if (!acesso.ok) return NextResponse.json({ error: acesso.error }, { status: acesso.status });

  const { data, error } = await acesso.supabase
    .from("gideon_sinais")
    .select("id, rule_code, module, severity, title, detail, action_url, metrics, status, first_seen_at, last_seen_at, task_id")
    .eq("owner_id", acesso.ownerId)
    .in("status", ["aberto", "visto"])
    .order("last_seen_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const taskIds = (data ?? []).map(s => s.task_id).filter((id): id is string => !!id);
  const tarefas = new Map<string, { id: string; status: string; due_date: string | null; responsavel: string | null }>();
  if (taskIds.length > 0) {
    const admin = createAdminSupabaseClient();
    const [{ data: tasks }, { data: assignees }] = await Promise.all([
      // Os ids vêm dos sinais desta conta; a tarefa pode estar no Workspace do responsável do pipeline.
      admin.from("workspace_tasks").select("id,status,due_date").in("id", taskIds),
      admin.from("workspace_task_assignees").select("task_id,assignee_id").in("task_id", taskIds),
    ]);
    const perfilIds = Array.from(new Set((assignees ?? []).map(a => a.assignee_id as string)));
    const { data: perfis } = perfilIds.length
      ? await admin.from("user_profiles").select("id,full_name").in("id", perfilIds)
      : { data: [] as Array<{ id: string; full_name: string | null }> };
    const nome = new Map((perfis ?? []).map(p => [p.id as string, (p.full_name as string | null) ?? null]));
    for (const task of tasks ?? []) {
      const quem = (assignees ?? []).find(a => a.task_id === task.id);
      tarefas.set(task.id as string, {
        id: task.id as string,
        status: STATUS_TAREFA[task.status as string] ?? (task.status as string),
        due_date: (task.due_date as string | null) ?? null,
        responsavel: quem ? nome.get(quem.assignee_id as string) ?? null : null,
      });
    }
  }

  const sinais = (data ?? [])
    .map(({ task_id, ...s }) => ({ ...s, tarefa: task_id ? tarefas.get(task_id) ?? null : null }))
    .sort((a, b) => SEVERITY_ORDER[a.severity as keyof typeof SEVERITY_ORDER] - SEVERITY_ORDER[b.severity as keyof typeof SEVERITY_ORDER]);
  // Cartão "Hoje": o que pede você e o que o Gideon fez
  const admin = createAdminSupabaseClient();
  const now = new Date();
  const tag = await etiquetaGideon(admin, acesso.ownerId, false);
  const vazio = { count: 0 };
  const [criadas, fechadas, vencidas] = tag ? await Promise.all([
    admin.from("workspace_tasks").select("id", { count: "exact", head: true }).eq("user_id", acesso.ownerId).contains("tags", [tag]).gte("created_at", inicioDoDia(now)),
    admin.from("workspace_tasks").select("id", { count: "exact", head: true }).eq("user_id", acesso.ownerId).contains("tags", [tag]).eq("status", "concluido").gte("completed_at", inicioDoDia(now)),
    admin.from("workspace_tasks").select("id", { count: "exact", head: true }).eq("user_id", acesso.ownerId).contains("tags", [tag]).neq("status", "concluido").lt("due_date", todayInFortaleza(now)),
  ]) : [vazio, vazio, vazio];

  return NextResponse.json({
    sinais,
    naoVistos: sinais.filter(s => s.status === "aberto").length,
    hoje: {
      urgentes: sinais.filter(s => s.severity === "alta").length,
      tarefasCriadas: criadas.count ?? 0,
      tarefasFechadas: fechadas.count ?? 0,
      tarefasVencidas: vencidas.count ?? 0,
    },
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
  const { data: alterados, error } = await query.select("task_id, status");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Descartar o alerta fecha a tarefa que o Gideon criou para ele.
  if (status === "descartado") {
    try {
      await fecharTarefas(createAdminSupabaseClient(), (alterados ?? []) as Array<{ task_id: string | null; status: string }>);
    } catch (err) {
      console.warn("[gideon] fechar tarefa ao descartar:", err);
    }
  }
  return NextResponse.json({ ok: true });
}
