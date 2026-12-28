"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type GideonSeveridade = "alta" | "media" | "baixa";
export type GideonModulo = "crm" | "trafego" | "financeiro" | "atribuicao";

export interface GideonSinal {
  id: string;
  rule_code: string;
  module: GideonModulo;
  severity: GideonSeveridade;
  title: string;
  detail: string;
  action_url: string | null;
  metrics: Record<string, unknown>;
  status: "aberto" | "visto";
  tarefa: { id: string; status: string; due_date: string | null; responsavel: string | null } | null;
  first_seen_at: string;
  last_seen_at: string;
}

export interface GideonHoje { urgentes: number; tarefasCriadas: number; tarefasFechadas: number; tarefasVencidas: number }

const REFRESH_MS = 5 * 60_000;

/** Sinais do Gideon para administradores. Com enabled = false, não busca nada. */
export function useGideonSinais(enabled: boolean) {
  const [sinais, setSinais] = useState<GideonSinal[]>([]);
  const [naoVistos, setNaoVistos] = useState(0);
  const [hoje, setHoje] = useState<GideonHoje | null>(null);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (!enabled || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const res = await fetch("/api/gideon/sinais", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Não foi possível carregar os alertas");
      setSinais(json.sinais ?? []);
      setNaoVistos(json.naoVistos ?? 0);
      setHoje(json.hoje ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar os alertas");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, load]);

  const patch = useCallback(async (ids: string[], status: "visto" | "descartado") => {
    if (ids.length === 0) return;
    const res = await fetch("/api/gideon/sinais", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, status }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Falha ao atualizar o alerta");
  }, []);

  /** Marca como vistos os alertas abertos (zera o contador). */
  const markSeen = useCallback(async () => {
    const ids = sinais.filter(s => s.status === "aberto").map(s => s.id);
    if (ids.length === 0) return;
    setNaoVistos(0);
    setSinais(prev => prev.map(s => (ids.includes(s.id) ? { ...s, status: "visto" } : s)));
    try { await patch(ids, "visto"); } catch { void load(); }
  }, [sinais, patch, load]);

  const dismiss = useCallback(async (id: string) => {
    const previous = sinais;
    setSinais(prev => prev.filter(s => s.id !== id));
    setNaoVistos(prev => Math.max(0, prev - (previous.find(s => s.id === id)?.status === "aberto" ? 1 : 0)));
    try {
      await patch([id], "descartado");
    } catch (err) {
      setSinais(previous);
      throw err;
    }
  }, [sinais, patch]);

  /** Recalcula os sinais agora e recarrega a lista. */
  const runNow = useCallback(async () => {
    setRunning(true);
    try {
      const res = await fetch("/api/gideon/sinais/run", { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Falha ao atualizar");
      await load();
    } finally {
      setRunning(false);
    }
  }, [load]);

  return { sinais, naoVistos, hoje, loading, running, error, reload: load, markSeen, dismiss, runNow };
}
