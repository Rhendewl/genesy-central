"use client";

import type { DadosModelo, Modelo } from "@/lib/whatsapp-corretor/rules";
import type { WaMidia } from "@/lib/whatsapp-central/types";
import { getSupabaseClient } from "@/lib/supabase";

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

export function quando(iso: string | null | undefined, comDia = true): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", ...(comDia ? { day: "2-digit", month: "2-digit" } : {}), hour: "2-digit", minute: "2-digit" });
}

/** Sobe foto ou arquivo do disparo para o Storage, pela rota do Meu WhatsApp (vale para corretor). */
export async function enviarArquivoCorretor(file: File, corretor: string | null): Promise<WaMidia> {
  const p = await mwApi<{ bucket: string; path: string; token: string; publicUrl: string; midia_tipo: "imagem" | "video" | "documento"; midia_nome: string }>("/upload", "POST", { nome: file.name, tamanho: file.size, corretor });
  const { error } = await getSupabaseClient().storage.from(p.bucket).uploadToSignedUrl(p.path, p.token, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw new Error(/exceed|too large|payload|413|maximum/i.test(error.message) ? "Arquivo maior que o limite do servidor de arquivos." : error.message);
  return { midia_tipo: p.midia_tipo, midia_url: p.publicUrl, midia_nome: p.midia_nome };
}
