"use client";

import { getSupabaseClient } from "@/lib/supabase";
import type { WaAutomacao, WaAutomacaoMetricas, WaConfig, WaContato, WaDisparo, WaFunil, WaGatilhoTipo, WaMensagem, WaMidia, WaModelo, WaModeloStatus, WaModo, WaPublicoResumo } from "@/lib/whatsapp-central/types";

export async function waApi<T = Record<string, unknown>>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/whatsapp-central${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(json.error ?? "Algo deu errado. Tente de novo.");
  return json;
}

/** Envia a foto ou o arquivo direto ao Storage e devolve os campos de mídia da mensagem. */
export async function enviarArquivo(file: File): Promise<WaMidia> {
  const p = await waApi<{ bucket: string; path: string; token: string; publicUrl: string; midia_tipo: WaMidia["midia_tipo"]; midia_nome: string }>("/upload", "POST", { nome: file.name, tamanho: file.size });
  const { error } = await getSupabaseClient().storage.from(p.bucket).uploadToSignedUrl(p.path, p.token, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw new Error(/exceed|too large|payload|413|maximum/i.test(error.message) ? "Arquivo maior que o limite do servidor de arquivos." : error.message);
  return { midia_tipo: p.midia_tipo, midia_url: p.publicUrl, midia_nome: p.midia_nome };
}

export interface Opcao { id: string; nome: string; total?: number; cor?: string; pipeline_id?: string }
export interface Opcoes {
  pipelines: { id: string; nome: string; etapas: { id: string; nome: string; final?: boolean }[] }[];
  tags: Opcao[];
  origens: Opcao[];
  campanhas: Opcao[];
  responsaveis: Opcao[];
}

export interface VisaoGeralPayload {
  config: WaConfig;
  numeros: { enviadas: number; entregues: number; lidas: number; falhas: number; responderam: number; aguardam_voce: number; pediram_para_parar: number; enviadas_hoje: number };
  fila: { na_fila: number; aguardando_aprovacao: number; modelos_em_analise: number; proximas: { id: string; origem: string; corpo: string; agendada_para: string; status: string; wa_contatos: { nome: string } | { nome: string }[] | null }[] };
  custo: { marketing: number; utilidade: number; servico: number; total: number; incompleto: boolean };
  automacoes: { id: string; nome: string; status: string; gatilho_tipo: WaGatilhoTipo }[];
  /** Últimos 14 dias: mensagens que saíram e leads diferentes que escreveram, por dia. */
  serie?: { dia: string; enviadas: number; responderam: number }[];
  /** Período que a rota usou (dias de Fortaleza) e o passo do gráfico (1 = dia, 7 = semana). */
  periodo?: { de: string; ate: string; passo: 1 | 7 };
}

export interface Ambiente { webhook_url: string; tem_segredo_do_app: boolean; tem_token_de_verificacao: boolean; tem_chave_de_cifra: boolean; tem_id_do_app: boolean }
export const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export type DisparoComFunil = WaDisparo & { funil: WaFunil };
export type AutomacaoComMetricas = WaAutomacao & { metricas: WaAutomacaoMetricas };
export type StatusDosModelos = Record<string, { status: WaModeloStatus; motivo_recusa: string | null }>;
export interface ConversaPayload {
  contato: WaContato;
  mensagens: WaMensagem[];
  modelos: WaModelo[];
  modo: WaModo;
  lead: { id: string; nome: string; perfil: string | null; origem: string | null; pipeline_id: string | null; pipeline: string | null; etapa: string | null; responsavel: string | null } | null;
}
export type { WaPublicoResumo };

const FUSO = "America/Fortaleza";
export const numero = (n: number) => n.toLocaleString("pt-BR");
export const pct = (parte: number, todo: number) => (todo ? `${Math.round((parte / todo) * 100)}%` : "–");

export function dataHora(iso: string | null | undefined): string {
  if (!iso) return "–";
  const d = new Date(iso);
  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: FUSO });
  const dia = d.toLocaleDateString("pt-BR", { timeZone: FUSO });
  const hora = d.toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
  return dia === hoje ? hora : `${d.toLocaleDateString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit" })} ${hora}`;
}

export function telefone(phone: string): string {
  const m = phone.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : phone;
}

export function duracao(ms: number): string {
  const min = Math.ceil(ms / 60000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h`;
}
