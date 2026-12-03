"use client";

import type { AudienciaSimulada } from "@/lib/aovivo/audiencia";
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

export interface Numeros {
  inscritos: number;
  entraram: number;
  presentes: number;
  ate_oferta: number | null;
  clicaram: number;
  compraram: number;
  receita: number;
}

export interface SessaoNumeros extends Numeros {
  id: string;
  inicio: string;
  fim: string;
}

export interface Pipeline {
  id: string;
  name: string;
  crm_stages: { id: string; name: string; order_index: number; is_active: boolean }[];
}

export interface MembroEquipe {
  id: string;
  nome: string;
  avatar: string | null;
}

/** Alguém da equipe sem login na plataforma: só o nome. */
export interface MembroExtra {
  id: string;
  nome: string;
}

export interface EventoCompleto {
  evento: AoVivoEvento;
  roteiro: AoVivoRoteiroItem[];
  sessoes: SessaoNumeros[];
  resultados: Numeros & { oferta_seg: number | null; retencao: { seg: number; pct: number }[] };
  equipe: MembroEquipe[];
  equipe_extra: MembroExtra[];
  pipelines: Pipeline[];
  whatsapp_configurado: boolean;
}

export interface ControlePayload {
  agora: string;
  sessao: { id: string; evento_id: string; inicio: string; fim: string };
  evento: { id: string; titulo: string; slug: string; apresentador_nome: string; video_duracao_seg: number };
  audiencia: AudienciaSimulada | null;
  numeros: { inscritos: number; entraram: number; presentes: number };
  mensagens: ChatMensagem[];
  fixado: Fixado | null;
  perguntas: { id: string; autor: string; texto: string; resposta: string | null; respondida_por: string | null; em: string; whatsapp: string | null }[];
  proximas: AoVivoRoteiroItem[];
}

export function situacaoSessao(inicio: string, fim: string, agoraMs = Date.now()): { rotulo: "No ar" | "Agendada" | "Encerrada"; cor: string } {
  const i = Date.parse(inicio);
  const f = Date.parse(fim);
  if (agoraMs >= f) return { rotulo: "Encerrada", cor: "var(--muted-foreground)" };
  if (agoraMs >= i) return { rotulo: "No ar", cor: "#ef4444" };
  return { rotulo: "Agendada", cor: "#60a5fa" };
}

export function iniciais(nome: string): string {
  return (
    nome
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "?"
  );
}

/** Cor estável por nome, para os avatares. */
export function corDoNome(nome: string): string {
  let h = 0;
  for (const c of nome) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 55% 45%)`;
}

export function duracaoTexto(ms: number): string {
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
}

export function dinheiro(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}
