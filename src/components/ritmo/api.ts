"use client";

import type { ConfigAvisos, Contagem, Pauta, Rodada } from "@/lib/ritmo/regras";

export interface Dados { pautas: Pauta[]; config: ConfigAvisos; contagem: Contagem; contas: string[]; rodada: Rodada | null; reserva: number }

export async function ritmoApi<T>(path = "", method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(`/api/ritmo${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(json.error ?? "Algo deu errado. Tente de novo.");
  return json;
}

const FUSO = { timeZone: "America/Fortaleza" } as const;

/** "Hoje, 20h", "Amanhã, 12h", "Terça, 20h" ou "12 de janeiro, 20h". */
export function quando(iso: string | null, agora = new Date()): string {
  if (!iso) return "Sem data";
  const d = new Date(iso), dia = (x: Date) => x.toLocaleDateString("en-CA", FUSO);
  const [h, m] = d.toLocaleTimeString("pt-BR", { ...FUSO, hour: "2-digit", minute: "2-digit" }).split(":");
  const hora = `${Number(h)}h${m === "00" ? "" : m}`;
  const dias = Math.round((Date.parse(dia(d)) - Date.parse(dia(agora))) / 86_400_000);
  const semana = d.toLocaleDateString("pt-BR", { ...FUSO, weekday: "long" }).replace("-feira", "");
  const nome = dias === 0 ? "Hoje" : dias === 1 ? "Amanhã" : dias === -1 ? "Ontem" : dias > 1 && dias < 7 ? semana[0].toUpperCase() + semana.slice(1) : d.toLocaleDateString("pt-BR", { ...FUSO, day: "numeric", month: "long" });
  return `${nome}, ${hora}`;
}

/** Valor do campo de data e hora (relógio de Fortaleza) e volta. */
export const paraCampo = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - 10_800_000).toISOString().slice(0, 16) : "");
export const doCampo = (v: string) => (v ? `${v}:00-03:00` : null);
