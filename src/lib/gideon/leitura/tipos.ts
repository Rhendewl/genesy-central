// ─────────────────────────────────────────────────────────────────────────────
// Leituras do Gideon — o pacote que a IA recebe para "ler os dados" de uma tela.
//
// Divisão de trabalho: o código calcula (números, comparação com o período
// anterior, o que fugiu do normal e em que recorte). A IA só prioriza e diz o
// que fazer. Assim nenhum número é inventado e a resposta sai sem ruído.
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";

export type Unidade = "int" | "pct" | "brl" | "seg";

export interface NumeroLeitura {
  nome: string;
  atual: number | null;
  anterior: number | null;
  unidade: Unidade;
  /** variação relativa em %, arredondada; null sem base de comparação */
  variacao_pct: number | null;
  /** o que é bom para este número */
  melhor: "maior" | "menor";
}

export interface SinalLeitura {
  nivel: "atencao" | "positivo" | "info";
  /** 1 a 3: quanto pesa para a decisão */
  peso: number;
  texto: string;
}

export interface PacoteLeitura {
  tipo: "site" | "trafego" | "crm" | "obra";
  titulo: string;
  periodo: { de: string; ate: string; dias: number; comparado_com: { de: string; ate: string } };
  dados_suficientes: boolean;
  numeros: NumeroLeitura[];
  /** já ordenados: atenção primeiro, depois peso */
  sinais: SinalLeitura[];
  recortes: Record<string, unknown>;
  formato_resposta: string;
}

export const FORMATO_RESPOSTA = [
  "Responda em português, direto e sem rodeios, neste formato:",
  "1) Uma frase de resumo do período.",
  "2) 'Merece atenção': no máximo 3 pontos, a partir dos sinais (atenção primeiro, maior peso primeiro), cada um com o número que o sustenta.",
  "3) 'O que fazer': no máximo 3 ações práticas e específicas para esta semana.",
  "Não explique o que é cada métrica, não repita todos os números e não use dados que não estão no pacote.",
  "Se dados_suficientes for false, diga isso em uma frase e o que falta para ter uma leitura.",
].join(" ");

export const r1 = (v: number) => Math.round(v * 10) / 10;
export const r2 = (v: number) => Math.round(v * 100) / 100;

export function variacao(atual: number | null, anterior: number | null): number | null {
  if (atual == null || anterior == null || anterior === 0) return null;
  return Math.round(((atual - anterior) / anterior) * 100);
}

export function numero(nome: string, atual: number | null, anterior: number | null, unidade: Unidade, melhor: "maior" | "menor" = "maior"): NumeroLeitura {
  return { nome, atual, anterior, unidade, variacao_pct: variacao(atual, anterior), melhor };
}

export function ordenarSinais(sinais: SinalLeitura[]): SinalLeitura[] {
  const ordem = { atencao: 0, positivo: 1, info: 2 } as const;
  return [...sinais].sort((a, b) => ordem[a.nivel] - ordem[b.nivel] || b.peso - a.peso);
}

export const pctTxt = (v: number) => `${r1(v).toString().replace(".", ",")}%`;
export const brlTxt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: v < 100 ? 2 : 0 }).replace(/\u00a0/g, " ");

/** PostgREST devolve no máximo 1000 linhas por vez: busca tudo em páginas. */
export async function todasAsLinhas<T>(
  montar: (db: SupabaseClient) => { range: (a: number, b: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> },
  db: SupabaseClient,
  maxPaginas = 50,
): Promise<T[]> {
  const out: T[] = [];
  for (let p = 0; p < maxPaginas; p++) {
    const { data, error } = await montar(db).range(p * 1000, p * 1000 + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}
