// ─────────────────────────────────────────────────────────────────────────────
// Tarefas automáticas do Gideon
//
// - Sinal aberto com tarefa prevista → cria a tarefa no Workspace.
//   · Leads (sem atendimento, parados): só no Workspace do responsável do
//     pipeline. Sem responsável (ou se ele for o dono), não cria tarefa —
//     não vai para o dono nem para os administradores.
//   · Demais (tráfego, financeiro, queda de volume): no Workspace do dono.
// - Sinal resolvido ou descartado → fecha a tarefa sozinho, com uma nota.
// - Tarefa vencida com o problema ainda aberto → avisa uma vez (leads: só o
//   responsável; demais: os administradores).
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

interface TaskRow { id: string; status: string; due_date: string | null; title: string; notes: string | null; user_id?: string }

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

export interface ResponsavelPipeline {
  perfilId: string;
  authUserId: string | null;
  /** Pode ter tarefas no Workspace (admin ou com a permissão "workspace"). */
  podeWorkspace: boolean;
}

/** Responsável padrão do pipeline (ativo ou com o acesso pausado). */
export async function responsavelDoPipelineCompleto(db: Db, ownerId: string, pipelineId: string | null): Promise<ResponsavelPipeline | null> {
  if (!pipelineId) return null;
  const { data: pipeline } = await db.from("crm_pipelines").select("default_assignee_id").eq("id", pipelineId).eq("user_id", ownerId).maybeSingle();
  const perfilId = pipeline?.default_assignee_id as string | null | undefined;
  if (!perfilId) return null;
  const { data: perfil } = await db.from("user_profiles").select("id,role,permissions,is_active,pausado_em,auth_user_id").eq("id", perfilId).eq("owner_id", ownerId).maybeSingle();
  if (!perfil?.is_active && !perfil?.pausado_em) return null;
  const permissoes = Array.isArray(perfil.permissions) ? perfil.permissions as string[] : [];
  return {
    perfilId: perfil.id as string,
    authUserId: (perfil.auth_user_id as string | null) ?? null,
    podeWorkspace: perfil.role === "admin" || permissoes.includes("workspace"),
  };
}

export async function responsavelDoPipeline(db: Db, ownerId: string, pipelineId: string | null): Promise<string | null> {
  const responsavel = await responsavelDoPipelineCompleto(db, ownerId, pipelineId);
  return responsavel?.podeWorkspace ? responsavel.perfilId : null;
}

/**
 * Para quem vão a tarefa e os avisos de um sinal de leads: só o responsável do
 * pipeline, desde que tenha login e não seja o dono da conta. Senão, ninguém.
 */
export async function destinatarioDeLeads(db: Db, ownerId: string, pipelineId: string | null): Promise<ResponsavelPipeline | null> {
  const responsavel = await responsavelDoPipelineCompleto(db, ownerId, pipelineId);
  if (!responsavel?.authUserId || responsavel.authUserId === ownerId) return null;
  return responsavel;
}

/** Sinal de leads de um pipeline: tarefa e avisos só para o responsável. */
export const soDoResponsavel = (sinal: Pick<GideonSinalCalculado, "tarefa">) => sinal.tarefa?.para === "pipeline";

function soDoResponsavelFp(comTarefa: Map<string, GideonSinalCalculado>, fingerprint: string) {
  const calc = comTarefa.get(fingerprint);
  return calc ? soDoResponsavel(calc) : fingerprint.startsWith("crm.lead_sem_atendimento:") || fingerprint.startsWith("crm.leads_parados:");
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

  // 2a. Tarefas de leads que ficaram no Workspace do dono (regra antiga): fecha e
  //     desliga do sinal, para a tarefa ir só para o responsável do pipeline.
  const deLeadsComTarefa = sinais.filter(s => (s.status === "aberto" || s.status === "visto") && s.task_id && soDoResponsavelFp(comTarefa, s.fingerprint));
  if (deLeadsComTarefa.length > 0) {
    const { data: antigas, error } = await db.from("workspace_tasks").select("id,status,notes,user_id")
      .in("id", deLeadsComTarefa.map(s => s.task_id as string)).eq("user_id", ownerId);
    if (error) throw new Error(`Erro ao ler tarefas: ${error.message}`);
    for (const task of (antigas ?? []) as TaskRow[]) {
      if (task.status !== "concluido") {
        const { error: updateError } = await db.from("workspace_tasks")
          .update({ status: "concluido", completed_at: now.toISOString(), notes: anexarNota(task.notes, "Fechada pelo Gideon: tarefas de leads agora vão só para o responsável do pipeline.") })
          .eq("id", task.id);
        if (updateError) throw new Error(`Erro ao fechar tarefa: ${updateError.message}`);
        result.fechadas++;
      }
      const sinal = deLeadsComTarefa.find(s => s.task_id === task.id)!;
      const { error: unlinkError } = await db.from("gideon_sinais").update({ task_id: null }).eq("id", sinal.id);
      if (unlinkError) throw new Error(`Erro ao desligar tarefa: ${unlinkError.message}`);
      sinal.task_id = null;
    }
  }

  // 2b. Criar tarefas para sinais abertos que ainda não têm
  const semTarefa = sinais.filter(s => (s.status === "aberto" || s.status === "visto") && !s.task_id && comTarefa.has(s.fingerprint));
  if (semTarefa.length > 0) {
    let restantes: number | null = null;
    let tagDono: string | null = null;
    let dono: string | null = null;
    const posicoes = new Map<string, number>();
    const proximaPosicao = async (workspaceId: string) => {
      if (!posicoes.has(workspaceId)) {
        const { data: ultima } = await db.from("workspace_tasks").select("position").eq("user_id", workspaceId).eq("status", "a_fazer")
          .order("position", { ascending: false }).limit(1).maybeSingle();
        posicoes.set(workspaceId, Number(ultima?.position ?? 0));
      }
      const proxima = posicoes.get(workspaceId)! + 1;
      posicoes.set(workspaceId, proxima);
      return proxima;
    };

    for (const sinal of semTarefa) {
      const calc = comTarefa.get(sinal.fingerprint)!;
      const spec = calc.tarefa!;
      let workspaceId: string, tag: string, responsavel: string | null;

      if (soDoResponsavel(calc)) {
        // Leads: só no Workspace do responsável; sem responsável, sem tarefa.
        const destino = await destinatarioDeLeads(db, ownerId, calc.entityId ?? null);
        if (!destino?.podeWorkspace || !destino.authUserId) continue;
        workspaceId = destino.authUserId;
        tag = (await etiquetaGideon(db, workspaceId)) as string;
        responsavel = destino.perfilId;
      } else {
        if (tagDono === null) {
          tagDono = (await etiquetaGideon(db, ownerId)) as string;
          const { count, error: countError } = await db.from("workspace_tasks").select("id", { count: "exact", head: true })
            .eq("user_id", ownerId).contains("tags", [tagDono]).gte("created_at", inicioDoDia(now));
          if (countError) throw new Error(`Erro ao contar tarefas: ${countError.message}`);
          restantes = Math.max(0, LIMITE_DIARIO - (count ?? 0));
          dono = await perfilDoDono(db, ownerId);
        }
        if ((restantes ?? 0) <= 0) { result.limitadas++; continue; }
        workspaceId = ownerId;
        tag = tagDono;
        responsavel = dono;
        restantes = (restantes ?? 0) - 1;
      }

      const { data: task, error } = await db.from("workspace_tasks").insert({
        user_id: workspaceId,
        created_by: workspaceId,
        title: spec.titulo,
        description: descricaoTarefa(calc),
        status: "a_fazer",
        priority: spec.prioridade,
        due_date: shiftDate(today, spec.prazoDias),
        tags: [tag],
        position: await proximaPosicao(workspaceId),
      }).select("id").single();
      if (error || !task) throw new Error(`Erro ao criar tarefa: ${error?.message ?? "sem retorno"}`);
      if (responsavel) {
        const { error: assignError } = await db.from("workspace_task_assignees").insert({ user_id: workspaceId, task_id: task.id, assignee_id: responsavel });
        if (assignError) console.warn("[gideon] responsável da tarefa:", assignError.message);
      }
      const { error: linkError } = await db.from("gideon_sinais").update({ task_id: task.id }).eq("id", sinal.id);
      if (linkError) throw new Error(`Erro ao ligar tarefa: ${linkError.message}`);
      sinal.task_id = task.id as string;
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
      // Leads: o aviso vai só para o responsável do pipeline (nunca para o dono ou os admins).
      const deLeads = soDoResponsavelFp(comTarefa, sinal.fingerprint);
      const destino = deLeads ? await destinatarioDeLeads(db, ownerId, sinal.entity_id) : null;
      if (deLeads && !destino?.authUserId) continue;
      try {
        await persistOperationalAlert(db, {
          ownerUserId: ownerId,
          ...(destino?.authUserId ? { recipientAuthUserId: destino.authUserId } : { roles: ["admin"] }),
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
