"use client";

import type { AoVivoEvento, AoVivoRoteiroItem, ChatMensagem, Fixado } from "@/lib/aovivo/types";

export async function aoVivoApi<T = Record<string, unknown>>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/ao-vivo${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(json.error ?? "Algo deu errado. Tente de novo.");
  return json;
}

export interface EventoResumo extends AoVivoEvento {
  inscritos: number;
  entraram: number;
  proxima: string | null;
}

export interface SessaoNumeros {
  id: string;
  inicio: string;
  fim: string;
  inscritos: number;
  entraram: number;
  presentes: number;
}

export interface Pipeline {
  id: string;
  name: string;
  crm_stages: { id: string; name: string; order_index: number; is_active: boolean }[];
}

export interface EventoCompleto {
  evento: AoVivoEvento;
  roteiro: AoVivoRoteiroItem[];
  sessoes: SessaoNumeros[];
  proximas: string[];
  equipe: { id: string; nome: string }[];
  pipelines: Pipeline[];
}

export interface ControlePayload {
  agora: string;
  sessao: { id: string; evento_id: string; inicio: string; fim: string };
  evento: { id: string; titulo: string; slug: string; apresentador_nome: string; video_duracao_seg: number };
  numeros: { inscritos: number; entraram: number; presentes: number };
  mensagens: ChatMensagem[];
  fixado: Fixado | null;
  perguntas: { id: string; autor: string; texto: string; resposta: string | null; respondida_por: string | null; em: string; whatsapp: string | null }[];
  proximas: AoVivoRoteiroItem[];
}

export function situacaoSessao(inicio: string, fim: string, agoraMs = Date.now()): { rotulo: string; cor: string } {
  const i = Date.parse(inicio);
  const f = Date.parse(fim);
  if (agoraMs >= f) return { rotulo: "Encerrada", cor: "var(--muted-foreground)" };
  if (agoraMs >= i) return { rotulo: "No ar", cor: "#ef4444" };
  return { rotulo: "Agendada", cor: "#60a5fa" };
}
