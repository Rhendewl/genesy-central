"use client";

import type { DadosModelo, Modelo } from "@/lib/whatsapp-corretor/rules";

export async function mwApi<T = Record<string, unknown>>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/meu-whatsapp${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(json.error ?? "Algo deu errado. Tente de novo.");
  return json;
}

export interface Conexao {
  sessao: boolean;
  numero: string | null;
  estado: "desconectado" | "aguardando" | "conectado";
  ativo: boolean;
  conectado_em: string | null;
  ultimo_erro: string | null;
}

export interface Formulario { chave: string; nome: string; origem: "Meta" | "Genesy" | "Outro"; leads: number; ultimo: string }
export interface Envio { id: string; lead_id: string; lead_nome: string | null; status: string; motivo: string | null; modelo_id: string | null; created_at: string; enviada_em: string | null }
export interface PessoaEquipe { id: string; nome: string; dono: boolean; estado: string; ativo: boolean; numero: string | null; enviadas_7d: number }

export interface Painel {
  eu: { id: string; nome: string };
  alvo: { id: string; nome: string; proprio: boolean };
  admin: boolean;
  astracalls: boolean;
  apresentacao_padrao: string;
  conexao: Conexao;
  modelos: Modelo[];
  formularios: Formulario[];
  envios: Envio[];
  equipe: PessoaEquipe[] | null;
}

export type { DadosModelo, Modelo };

/** 5583999998888 → +55 83 99999-8888 */
export function telefoneBonito(numero: string | null | undefined): string {
  const d = String(numero ?? "").replace(/\D/g, "");
  if (d.length < 12) return d ? `+${d}` : "";
  const ddd = d.slice(2, 4);
  const resto = d.slice(4);
  return `+55 ${ddd} ${resto.slice(0, resto.length - 4)}-${resto.slice(-4)}`;
}

export function quando(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
