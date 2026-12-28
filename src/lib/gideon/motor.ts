// ─────────────────────────────────────────────────────────────────────────────
// Motor de sinais do Gideon
//
// Para cada conta (dono): carrega os dados, roda as regras ligadas e concilia
// com os sinais vivos em gideon_sinais:
//   - sinal novo        → abre como "aberto" (push se for alta: aos admins; leads, só ao responsável do pipeline)
//   - sinal que segue   → atualiza números e last_seen_at
//   - sinal que sumiu   → marca "resolvido"
// Se um bloco de dados falhar ao carregar, as regras que dependem dele não
// rodam e os sinais delas ficam como estão (não são resolvidos por engano).
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import { persistOperationalAlert } from "@/lib/notifications/operational-alert";
import { todayInFortaleza } from "@/lib/crm/sale";
import { destinatarioDeLeads, sincronizarTarefas, soDoResponsavel, type ResultadoTarefas } from "./tarefas";
import type { GideonModulo } from "./metricas";
import {
  resolveRegras,
  shiftDate,
  type GideonDados,
  type GideonSeveridade,
  type GideonSinalCalculado,
  type RegraOverride,
} from "./regras";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

const LEAD_WINDOW_DAYS = 90;
const PAGE = 1000;

export interface SinalVivo {
  id: string;
  fingerprint: string;
  severity: GideonSeveridade;
  status: "aberto" | "visto" | "descartado";
  notified_at: string | null;
}

export interface ConciliacaoPlano {
  inserir: GideonSinalCalculado[];
  atualizar: Array<{ id: string; sinal: GideonSinalCalculado; reabrir: boolean; notificar: boolean }>;
  resolver: string[];
}

const RANK: Record<GideonSeveridade, number> = { baixa: 0, media: 1, alta: 2 };

/**
 * Decide o que fazer com cada sinal. Só resolve sinais de regras que rodaram
 * nesta passada (avaliadas), para não fechar alertas quando um dado falhou.
 */
export function planejarConciliacao(
  calculados: GideonSinalCalculado[],
  vivos: Array<SinalVivo & { rule_code: string }>,
  avaliadas: Set<string>,
  pushPorRegra: Map<string, boolean>,
): ConciliacaoPlano {
  const vivosPorFp = new Map(vivos.map(v => [v.fingerprint, v]));
  const vistos = new Set<string>();
  const plano: ConciliacaoPlano = { inserir: [], atualizar: [], resolver: [] };

  for (const sinal of calculados) {
    if (vistos.has(sinal.fingerprint)) continue;
    vistos.add(sinal.fingerprint);
    const vivo = vivosPorFp.get(sinal.fingerprint);
    if (!vivo) {
      plano.inserir.push(sinal);
      continue;
    }
    const piorou = RANK[sinal.severity] > RANK[vivo.severity];
    const reabrir = piorou && vivo.status === "visto";
    const notificar = sinal.severity === "alta" && !vivo.notified_at && vivo.status !== "descartado"
      && (pushPorRegra.get(sinal.ruleCode) ?? false);
    plano.atualizar.push({ id: vivo.id, sinal, reabrir, notificar });
  }

  for (const vivo of vivos) {
    if (!vistos.has(vivo.fingerprint) && avaliadas.has(vivo.rule_code)) plano.resolver.push(vivo.id);
  }
  return plano;
}

// ─── Carregamento ────────────────────────────────────────────────────────────

async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

type Bloco = "crm" | "trafego" | "financeiro";
const BLOCO_DO_MODULO: Record<GideonModulo, Bloco> = { crm: "crm", atribuicao: "crm", trafego: "trafego", financeiro: "financeiro" };

async function carregarDados(db: Db, ownerId: string, now: Date) {
  const today = todayInFortaleza(now);
  const sinceLeads = new Date(now.getTime() - LEAD_WINDOW_DAYS * 86_400_000).toISOString();
  const falhas = new Set<Bloco>();
  const dados: GideonDados = {
    now, today,
    pipelines: [], stages: [], leads: [], lastMoveByLead: new Map(),
    accounts: [], campaigns: [], metrics: [], overdueRevenues: [],
  };

  const crm = (async () => {
    const [pipelines, stages, leads] = await Promise.all([
      db.from("crm_pipelines").select("id,name").eq("user_id", ownerId).eq("is_active", true),
      db.from("crm_stages").select("id,pipeline_id,name,order_index,is_active,is_won,is_lost,stage_kind").eq("user_id", ownerId),
      fetchAll((from, to) => db.from("leads")
        .select("id,pipeline_id,stage_id,created_at,source,campaign_name")
        .eq("user_id", ownerId)
        .or("is_pipeline_copy.is.null,is_pipeline_copy.eq.false")
        .gte("created_at", sinceLeads)
        .order("created_at", { ascending: true })
        .range(from, to)),
    ]);
    if (pipelines.error) throw new Error(pipelines.error.message);
    if (stages.error) throw new Error(stages.error.message);
    dados.pipelines = pipelines.data ?? [];
    dados.stages = stages.data ?? [];
    const pipelineIds = new Set(dados.pipelines.map(p => p.id));
    dados.leads = (leads as GideonDados["leads"]).filter(l => l.pipeline_id && pipelineIds.has(l.pipeline_id));

    if (pipelineIds.size > 0) {
      const history = await fetchAll<{ lead_id: string; moved_at: string }>((from, to) => db.from("crm_lead_stage_history")
        .select("lead_id,moved_at")
        .in("pipeline_id", Array.from(pipelineIds))
        .not("from_stage_id", "is", null)
        .gte("moved_at", sinceLeads)
        .order("moved_at", { ascending: true })
        .range(from, to));
      for (const row of history) dados.lastMoveByLead.set(row.lead_id, row.moved_at);
    }
  })().catch(error => { falhas.add("crm"); console.warn("[gideon] crm:", error); });

  const trafego = (async () => {
    const accounts = await db.from("ad_platform_accounts").select("id,account_name,status,last_sync_at").eq("user_id", ownerId).eq("status", "connected");
    if (accounts.error) throw new Error(accounts.error.message);
    dados.accounts = accounts.data ?? [];
    const accountIds = dados.accounts.map(a => a.id);
    if (accountIds.length === 0) return;
    const [campaigns, metrics] = await Promise.all([
      fetchAll((from, to) => db.from("campaigns").select("id,name,objective,platform_account_id").in("platform_account_id", accountIds).order("id").range(from, to)),
      fetchAll((from, to) => db.from("campaign_metrics")
        .select("campaign_id,date,spend,leads,conversions")
        .in("platform_account_id", accountIds)
        .gte("date", shiftDate(today, -27))
        .order("date", { ascending: true })
        .range(from, to)),
    ]);
    dados.campaigns = campaigns as GideonDados["campaigns"];
    dados.metrics = metrics as GideonDados["metrics"];
  })().catch(error => { falhas.add("trafego"); console.warn("[gideon] trafego:", error); });

  const financeiro = (async () => {
    const { data, error } = await db.from("revenues")
      .select("id,amount,due_date,description")
      .eq("user_id", ownerId)
      .eq("status", "pendente")
      .lt("due_date", today);
    if (error) throw new Error(error.message);
    dados.overdueRevenues = data ?? [];
  })().catch(error => { falhas.add("financeiro"); console.warn("[gideon] financeiro:", error); });

  await Promise.all([crm, trafego, financeiro]);
  return { dados, falhas };
}

// ─── Execução ────────────────────────────────────────────────────────────────

export interface GideonRunOwnerResult {
  ownerId: string;
  abertos: number;
  atualizados: number;
  resolvidos: number;
  notificados: number;
  tarefas?: ResultadoTarefas;
  falhas: string[];
}

export async function runGideonForOwner(db: Db, ownerId: string, now = new Date()): Promise<GideonRunOwnerResult> {
  const { data: overrides, error: overridesError } = await db.from("gideon_regras").select("code,enabled,params").eq("owner_id", ownerId);
  if (overridesError) throw new Error(`Erro ao ler regras: ${overridesError.message}`);

  const regras = resolveRegras((overrides ?? []) as RegraOverride[]);
  const { dados, falhas } = await carregarDados(db, ownerId, now);

  const calculados: GideonSinalCalculado[] = [];
  const avaliadas = new Set<string>();
  const pushPorRegra = new Map<string, boolean>();
  for (const { regra, params } of regras) {
    pushPorRegra.set(regra.code, regra.push);
    if (falhas.has(BLOCO_DO_MODULO[regra.module])) continue;
    try {
      calculados.push(...regra.avaliar(dados, params));
      avaliadas.add(regra.code);
    } catch (error) {
      console.warn(`[gideon] regra ${regra.code}:`, error);
    }
  }
  // Regras desligadas: os sinais delas são resolvidos.
  const ligadas = new Set(regras.map(r => r.regra.code));

  const { data: vivosData, error: vivosError } = await db.from("gideon_sinais")
    .select("id,fingerprint,severity,status,notified_at,rule_code")
    .eq("owner_id", ownerId)
    .neq("status", "resolvido");
  if (vivosError) throw new Error(`Erro ao ler sinais: ${vivosError.message}`);
  const vivos = (vivosData ?? []) as Array<SinalVivo & { rule_code: string }>;
  for (const vivo of vivos) if (!ligadas.has(vivo.rule_code)) avaliadas.add(vivo.rule_code);

  const plano = planejarConciliacao(calculados, vivos, avaliadas, pushPorRegra);
  const nowIso = now.toISOString();
  const result: GideonRunOwnerResult = { ownerId, abertos: 0, atualizados: 0, resolvidos: 0, notificados: 0, falhas: Array.from(falhas) };
  const paraNotificar: Array<{ id: string; sinal: GideonSinalCalculado }> = [];

  for (const sinal of plano.inserir) {
    const { data, error } = await db.from("gideon_sinais").insert({
      owner_id: ownerId,
      rule_code: sinal.ruleCode,
      module: sinal.module,
      severity: sinal.severity,
      fingerprint: sinal.fingerprint,
      title: sinal.title,
      detail: sinal.detail,
      action_url: sinal.actionUrl,
      entity_type: sinal.entityType ?? null,
      entity_id: sinal.entityId ?? null,
      metrics: sinal.metrics,
      first_seen_at: nowIso,
      last_seen_at: nowIso,
    }).select("id").single();
    if (error?.code === "23505") continue; // outra execução abriu o mesmo sinal
    if (error || !data) throw new Error(`Erro ao abrir sinal: ${error?.message ?? "sem retorno"}`);
    result.abertos++;
    if (sinal.severity === "alta" && pushPorRegra.get(sinal.ruleCode)) paraNotificar.push({ id: data.id, sinal });
  }

  for (const item of plano.atualizar) {
    const patch: Record<string, unknown> = {
      severity: item.sinal.severity,
      title: item.sinal.title,
      detail: item.sinal.detail,
      action_url: item.sinal.actionUrl,
      metrics: item.sinal.metrics,
      last_seen_at: nowIso,
    };
    if (item.reabrir) { patch.status = "aberto"; patch.seen_at = null; }
    const { error } = await db.from("gideon_sinais").update(patch).eq("id", item.id);
    if (error) throw new Error(`Erro ao atualizar sinal: ${error.message}`);
    result.atualizados++;
    if (item.notificar) paraNotificar.push({ id: item.id, sinal: item.sinal });
  }

  if (plano.resolver.length > 0) {
    const { error } = await db.from("gideon_sinais")
      .update({ status: "resolvido", resolved_at: nowIso })
      .in("id", plano.resolver);
    if (error) throw new Error(`Erro ao resolver sinais: ${error.message}`);
    result.resolvidos = plano.resolver.length;
  }

  for (const { id, sinal } of paraNotificar) {
    try {
      // Leads de um pipeline: o aviso vai só para o responsável (nunca para o dono ou os admins).
      // Sem responsável, marca como avisado para não tentar de novo a cada hora.
      let destino: { recipientAuthUserId: string } | { roles: string[] } = { roles: ["admin"] };
      if (soDoResponsavel(sinal)) {
        const responsavel = await destinatarioDeLeads(db, ownerId, sinal.entityId ?? null);
        if (!responsavel?.authUserId) {
          await db.from("gideon_sinais").update({ notified_at: new Date().toISOString() }).eq("id", id);
          continue;
        }
        destino = { recipientAuthUserId: responsavel.authUserId };
      }
      await persistOperationalAlert(db, {
        ownerUserId: ownerId,
        ...destino,
        eventId: `gideon:${id}`,
        source: "gideon",
        title: `Gideon · ${sinal.title}`,
        body: sinal.detail,
        // O painel do Gideon é só dos admins: para o responsável, o link vai direto ao CRM.
        actionUrl: "recipientAuthUserId" in destino ? sinal.actionUrl : `${sinal.actionUrl}${sinal.actionUrl.includes("?") ? "&" : "?"}gideon=${id}`,
      });
      await db.from("gideon_sinais").update({ notified_at: new Date().toISOString() }).eq("id", id);
      result.notificados++;
    } catch (error) {
      console.warn("[gideon] notificação:", error);
    }
  }

  try {
    result.tarefas = await sincronizarTarefas(db, ownerId, calculados, now);
  } catch (error) {
    result.falhas.push(`tarefas: ${error instanceof Error ? error.message : String(error)}`);
  }

  return result;
}

/** Roda o motor para todas as contas (donos) com perfis ativos. */
export async function runGideonSignals(db: Db, now = new Date()) {
  const { data, error } = await db.from("user_profiles").select("owner_id").eq("is_active", true);
  if (error) throw new Error(`Erro ao listar contas: ${error.message}`);
  const owners = Array.from(new Set((data ?? []).map(row => row.owner_id as string).filter(Boolean)));
  const results: GideonRunOwnerResult[] = [];
  for (const ownerId of owners) {
    try {
      results.push(await runGideonForOwner(db, ownerId, now));
    } catch (error) {
      results.push({ ownerId, abertos: 0, atualizados: 0, resolvidos: 0, notificados: 0, falhas: [error instanceof Error ? error.message : String(error)] });
    }
  }
  return { owners: owners.length, results };
}
