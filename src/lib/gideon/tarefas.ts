// ─────────────────────────────────────────────────────────────────────────────
// Tarefas automáticas do Gideon
//
// - Sinal aberto com tarefa prevista → cria a tarefa no Workspace, já com o
//   responsável (o responsável padrão do pipeline, ou o dono da conta).
// - Sinal resolvido ou descartado → fecha a tarefa sozinho, com uma nota.
// - Tarefa vencida com o problema ainda aberto → avisa os administradores, uma vez.
// - No máximo LIMITE_DIARIO tarefas novas por dia, para não virar ruído.
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import { persistOperationalAlert } from "@/lib/notifications/operational-alert";
import { todayInFortaleza } from "@/lib/crm/sale";
import { shiftDate, type GideonSinalCalculado } from "./regras";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

export const LIMITE_DIARIO = 10;
const NOME_ETIQUETA = "Gideon";
const COR_ETIQUETA = "#8FEFFF";

/**
 * Id da etiqueta "Gideon" do Workspace. As tarefas guardam ids de etiqueta
 * (workspace_tags), não texto: um texto solto é recusado pelo banco.
 */
export async function etiquetaGideon(db: Db, ownerId: string, criar = true): Promise<string | null> {
  const { data } = await db.from("workspace_tags").select("id").eq("user_id", ownerId).eq("name", NOME_ETIQUETA).maybeSingle();
  if (data?.id) return data.id as string;
  if (!criar) return null;
  const { data: nova, error } = await db.from("workspace_tags").insert({ user_id: ownerId, name: NOME_ETIQUETA, color: COR_ETIQUETA }).select("id").single();
  if (error?.code === "23505") return etiquetaGideon(db, ownerId, false);
  if (error || !nova) throw new Error(`Erro ao criar a etiqueta Gideon: ${error?.message ?? "sem retorno"}`);
  return nova.id as string;
}

interface SinalRow {
  id: string;
  fingerprint: string;
  status: string;
  task_id: string | null;
  escalated_at: string | null;
  title: string;
  detail: string;
  action_url: string | null;
  entity_type: string | null;
  entity_id: string | null;
}

interface TaskRow { id: string; status: string; due_date: string | null; title: string; notes: string | null }

export interface ResultadoTarefas { criadas: number; fechadas: number; escaladas: number; limitadas: number }

/** Início do dia de hoje em Fortaleza (UTC-3, sem horário de verão), em ISO. */
export function inicioDoDia(now: Date): string {
  return `${todayInFortaleza(now)}T03:00:00.000Z`;
}

export function descricaoTarefa(sinal: Pick<GideonSinalCalculado, "detail" | "actionUrl">): string {
  const link = sinal.actionUrl.startsWith("/") ? `\n\nAbrir: ${sinal.actionUrl}` : "";
  return `${sinal.detail}${link}\n\nCriada pelo Gideon. Ela fecha sozinha quando o problema for resolvido.`;
}

function anexarNota(atual: string | null, nota: string) {
  return atual?.trim() ? `${atual.trim()}\n\n${nota}` : nota;
}

/** Fecha as tarefas ainda abertas destes sinais. */
export async function fecharTarefas(db: Db, sinais: Array<{ task_id: string | null; status: string }>, now = new Date()) {
  const ids = sinais.map(s => s.task_id).filter((id): id is string => !!id);
  if (ids.length === 0) return 0;
  const { data, error } = await db.from("workspace_tasks").select("id,status,notes").in("id", ids).neq("status", "concluido");
  if (error) throw new Error(`Erro ao ler tarefas: ${error.message}`);
  let fechadas = 0;
  for (const task of (data ?? []) as Array<Pick<TaskRow, "id" | "status" | "notes">>) {
    const motivo = sinais.find(s => s.task_id === task.id)?.status === "descartado"
      ? "Fechada pelo Gideon: o alerta foi descartado."
      : "Fechada pelo Gideon: o problema foi resolvido.";
    const { error: updateError } = await db.from("workspace_tasks")
      .update({ status: "concluido", completed_at: now.toISOString(), notes: anexarNota(task.notes, motivo) })
      .eq("id", task.id);
    if (updateError) throw new Error(`Erro ao fechar tarefa: ${updateError.message}`);
    fechadas++;
  }
  return fechadas;
}

async function perfilDoDono(db: Db, ownerId: string): Promise<string | null> {
  const { data } = await db.from("user_profiles").select("id").eq("auth_user_id", ownerId).eq("owner_id", ownerId).eq("is_active", true).limit(1).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

export async function responsavelDoPipeline(db: Db, ownerId: string, pipelineId: string | null): Promise<string | null> {
  if (!pipelineId) return null;
  const { data: pipeline } = await db.from("crm_pipelines").select("default_assignee_id").eq("id", pipelineId).eq("user_id", ownerId).maybeSingle();
  const perfilId = pipeline?.default_assignee_id as string | null | undefined;
  if (!perfilId) return null;
  const { data: perfil } = await db.from("user_profiles").select("id,role,permissions,is_active").eq("id", perfilId).eq("owner_id", ownerId).maybeSingle();
  if (!perfil?.is_active) return null;
  const permissoes = Array.isArray(perfil.permissions) ? perfil.permissions as string[] : [];
  return perfil.role === "admin" || permissoes.includes("workspace") ? perfil.id as string : null;
}

export async function sincronizarTarefas(db: Db, ownerId: string, calculados: GideonSinalCalculado[], now = new Date()): Promise<ResultadoTarefas> {
  const result: ResultadoTarefas = { criadas: 0, fechadas: 0, escaladas: 0, limitadas: 0 };
  const today = todayInFortaleza(now);
  const comTarefa = new Map(calculados.filter(c => c.tarefa).map(c => [c.fingerprint, c]));

  const [vivos, encerrados] = await Promise.all([
    db.from("gideon_sinais").select("id,fingerprint,status,task_id,escalated_at,title,detail,action_url,entity_type,entity_id")
      .eq("owner_id", ownerId).in("status", ["aberto", "visto", "descartado"]),
    db.from("gideon_sinais").select("id,fingerprint,status,task_id,escalated_at,title,detail,action_url,entity_type,entity_id")
      .eq("owner_id", ownerId).eq("status", "resolvido").not("task_id", "is", null)
      .gte("resolved_at", new Date(now.getTime() - 3 * 86_400_000).toISOString()),
  ]);
  if (vivos.error) throw new Error(`Erro ao ler sinais: ${vivos.error.message}`);
  if (encerrados.error) throw new Error(`Erro ao ler sinais: ${encerrados.error.message}`);
  const sinais = (vivos.data ?? []) as SinalRow[];

  // 1. Fechar tarefas de sinais resolvidos ou descartados
  const paraFechar = [...((encerrados.data ?? []) as SinalRow[]), ...sinais.filter(s => s.status === "descartado")].filter(s => s.task_id);
  result.fechadas = await fecharTarefas(db, paraFechar, now);

  // 2. Criar tarefas para sinais abertos que ainda não têm
  const semTarefa = sinais.filter(s => (s.status === "aberto" || s.status === "visto") && !s.task_id && comTarefa.has(s.fingerprint));
  if (semTarefa.length > 0) {
    const tag = (await etiquetaGideon(db, ownerId)) as string;
    const { count, error: countError } = await db.from("workspace_tasks").select("id", { count: "exact", head: true })
      .eq("user_id", ownerId).contains("tags", [tag]).gte("created_at", inicioDoDia(now));
    if (countError) throw new Error(`Erro ao contar tarefas: ${countError.message}`);
    let restantes = Math.max(0, LIMITE_DIARIO - (count ?? 0));
    const dono = await perfilDoDono(db, ownerId);
    const { data: ultima } = await db.from("workspace_tasks").select("position").eq("user_id", ownerId).eq("status", "a_fazer")
      .order("position", { ascending: false }).limit(1).maybeSingle();
    let position = Number(ultima?.position ?? 0);

    for (const sinal of semTarefa) {
      if (restantes <= 0) { result.limitadas++; continue; }
      const calc = comTarefa.get(sinal.fingerprint)!;
      const spec = calc.tarefa!;
      const responsavel = (spec.para === "pipeline" ? await responsavelDoPipeline(db, ownerId, calc.entityId ?? null) : null) ?? dono;
      position += 1;
      const { data: task, error } = await db.from("workspace_tasks").insert({
        user_id: ownerId,
        created_by: ownerId,
        title: spec.titulo,
        description: descricaoTarefa(calc),
        status: "a_fazer",
        priority: spec.prioridade,
        due_date: shiftDate(today, spec.prazoDias),
        tags: [tag],
        position,
      }).select("id").single();
      if (error || !task) throw new Error(`Erro ao criar tarefa: ${error?.message ?? "sem retorno"}`);
      if (responsavel) {
        const { error: assignError } = await db.from("workspace_task_assignees").insert({ user_id: ownerId, task_id: task.id, assignee_id: responsavel });
        if (assignError) console.warn("[gideon] responsável da tarefa:", assignError.message);
      }
      const { error: linkError } = await db.from("gideon_sinais").update({ task_id: task.id }).eq("id", sinal.id);
      if (linkError) throw new Error(`Erro ao ligar tarefa: ${linkError.message}`);
      sinal.task_id = task.id as string;
      restantes--;
      result.criadas++;
    }
  }

  // 3. Avisar quando a tarefa venceu e o problema continua
  const comTask = sinais.filter(s => (s.status === "aberto" || s.status === "visto") && s.task_id && !s.escalated_at);
  if (comTask.length > 0) {
    const { data: tasks, error } = await db.from("workspace_tasks").select("id,status,due_date,title,notes")
      .in("id", comTask.map(s => s.task_id as string));
    if (error) throw new Error(`Erro ao ler tarefas: ${error.message}`);
    for (const task of (tasks ?? []) as TaskRow[]) {
      if (task.status === "concluido" || !task.due_date || task.due_date >= today) continue;
      const sinal = comTask.find(s => s.task_id === task.id)!;
      try {
        await persistOperationalAlert(db, {
          ownerUserId: ownerId,
          roles: ["admin"],
          eventId: `gideon-escala:${sinal.id}`,
          source: "gideon",
          title: `Gideon · Tarefa vencida: ${task.title}`,
          body: `Ninguém agiu ainda. ${sinal.detail}`,
          actionUrl: "/workspace",
        });
        await db.from("gideon_sinais").update({ escalated_at: now.toISOString() }).eq("id", sinal.id);
        result.escaladas++;
      } catch (err) {
        console.warn("[gideon] aviso de tarefa vencida:", err);
      }
    }
  }

  return result;
}
