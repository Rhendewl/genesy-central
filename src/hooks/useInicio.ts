"use client";

// ─────────────────────────────────────────────────────────────────────────────
// Leituras da tela inicial. Cada hook busca só o que o cartão mostra e não faz
// nada quando a pessoa não tem acesso ao módulo (enabled = false).
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import type { TimingEvent, TimingStage } from "@/lib/crm/operation-analytics";
import { cplPorConta, metaVigente, somarDias, type ContaCpl, type LinhaMetrica } from "@/lib/inicio/resumo";

type Pagina = { data: unknown[] | null; error: { message: string } | null };

/** Lê em páginas: o limite de linhas da API não pode cortar os totais. */
async function lerTudo<T>(pagina: (de: number, ate: number) => PromiseLike<Pagina>): Promise<T[]> {
  const linhas: T[] = [];
  for (let de = 0; ; de += 500) {
    const { data, error } = await pagina(de, de + 499);
    if (error) throw new Error(error.message);
    linhas.push(...((data ?? []) as T[]));
    if ((data?.length ?? 0) < 500) return linhas;
  }
}

function useLeitura<T>(enabled: boolean, chave: string, ler: () => Promise<T>) {
  const [estado, setEstado] = useState<{ dados: T | null; erro: boolean; carregando: boolean }>({ dados: null, erro: false, carregando: true });
  useEffect(() => {
    if (!enabled) return;
    let vivo = true;
    ler()
      .then(dados => { if (vivo) setEstado({ dados, erro: false, carregando: false }); })
      .catch(error => {
        console.error("[inicio]", error);
        if (vivo) setEstado(atual => ({ ...atual, erro: true, carregando: false }));
      });
    return () => { vivo = false; };
    // `ler` é recriada a cada render; a chave diz quando os dados mudam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, chave]);
  return estado;
}

/** Etapas e movimentações desde o começo do mês, para o funil contar por onde o lead passou. */
export function useEtapasDoMes(enabled: boolean, inicioDoMes: string) {
  return useLeitura(enabled, inicioDoMes, async () => {
    const db = getSupabaseClient();
    const [etapas, historico] = await Promise.all([
      lerTudo<TimingStage>((de, ate) => db.from("crm_stages")
        .select("id,pipeline_id,name,order_index,is_active,metric_type,legacy_column,is_won,is_lost").order("id").range(de, ate)),
      lerTudo<TimingEvent>((de, ate) => db.from("crm_lead_stage_history")
        .select("id,lead_id,stage_id,pipeline_id,moved_at").gte("moved_at", `${inicioDoMes}T00:00:00-03:00`)
        .order("moved_at").order("id").range(de, ate)),
    ]);
    return { etapas, historico };
  });
}

export interface AnunciosDoInicio { contas: ContaCpl[]; totalContas: number; investidoNoMes: number }

/** Custo por lead das contas conectadas em 30 dias e o investido no mês. */
export function useAnunciosDoInicio(enabled: boolean, hoje: string) {
  return useLeitura<AnunciosDoInicio>(enabled, hoje, async () => {
    const db = getSupabaseClient();
    const inicio30 = somarDias(hoje, -29);
    const inicioMes = `${hoje.slice(0, 7)}-01`;
    const desde = inicio30 < inicioMes ? inicio30 : inicioMes;
    const [linhas, contas, campanhas] = await Promise.all([
      lerTudo<LinhaMetrica>((de, ate) => db.from("campaign_metrics").select("id,date,spend,leads,platform_account_id")
        .not("platform_account_id", "is", null).gte("date", desde).lte("date", hoje).order("id").range(de, ate)),
      lerTudo<{ id: string; account_name: string; status: string }>((de, ate) => db.from("ad_platform_accounts")
        .select("id,account_name,status").eq("platform", "meta").order("id").range(de, ate)),
      lerTudo<{ platform_account_id: string }>((de, ate) => db.from("campaigns").select("id,platform_account_id")
        .eq("platform", "meta").eq("status", "ativa").not("platform_account_id", "is", null).order("id").range(de, ate)),
    ]);
    const conectadas = contas.filter(c => c.status !== "disconnected");
    return {
      contas: cplPorConta(linhas.filter(l => l.date >= inicio30), conectadas, new Set(campanhas.map(c => c.platform_account_id))),
      totalContas: conectadas.length,
      investidoNoMes: linhas.filter(l => l.date >= inicioMes).reduce((t, l) => t + (Number(l.spend) || 0), 0),
    };
  });
}

export interface Recebimento { id: string; dia: string; valor: number; quem: string }
export interface FinanceiroDoInicio { receitaFixa: number; meta: number | null; recebimentos: Recebimento[] }

/** Receita fixa dos clientes ativos, a meta que vale no mês e o que entra nas próximas duas semanas. */
export function useFinanceiroDoInicio(enabled: boolean, hoje: string) {
  return useLeitura<FinanceiroDoInicio>(enabled, hoje, async () => {
    const db = getSupabaseClient();
    const [clientes, metas, receitas] = await Promise.all([
      db.from("agency_clients").select("monthly_fee").eq("status", "ativo"),
      db.from("financial_goals").select("year,month,mrr_goal").gt("mrr_goal", 0),
      db.from("revenues").select("id,amount,date,due_date,description,client:agency_clients(name)")
        .in("status", ["pendente", "atrasado"]).gte("due_date", hoje).lte("due_date", somarDias(hoje, 14)).order("due_date").limit(20),
    ]);
    const erro = clientes.error ?? metas.error ?? receitas.error;
    if (erro) throw new Error(erro.message);
    type LinhaReceita = { id: string; amount: number; date: string; due_date: string | null; description: string; client: { name: string } | { name: string }[] | null };
    return {
      receitaFixa: (clientes.data ?? []).reduce((t, c) => t + (Number(c.monthly_fee) || 0), 0),
      meta: metaVigente(metas.data ?? [], hoje),
      recebimentos: ((receitas.data ?? []) as unknown as LinhaReceita[]).map(r => ({
        id: r.id,
        dia: r.due_date ?? r.date,
        valor: Number(r.amount) || 0,
        quem: (Array.isArray(r.client) ? r.client[0]?.name : r.client?.name) ?? r.description,
      })),
    };
  });
}
