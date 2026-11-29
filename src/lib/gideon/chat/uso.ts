import type { SupabaseClient } from "@supabase/supabase-js";
import { todayInFortaleza } from "@/lib/crm/sale";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

/** Preço por milhão de tokens (US$). Claude Sonnet 5.5, tabela de novembro/2026. */
export const PRECO = { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 };

export function tetoMensalUsd() {
  const v = Number(process.env.GIDEON_TETO_USD ?? 30);
  return Number.isFinite(v) && v > 0 ? v : 30;
}

export function mesAtual(now = new Date()) {
  return todayInFortaleza(now).slice(0, 7);
}

export interface UsoChamada {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

export function custoUsd(u: UsoChamada) {
  return (u.input_tokens * PRECO.input + u.output_tokens * PRECO.output
    + (u.cache_read_input_tokens ?? 0) * PRECO.cacheRead + (u.cache_creation_input_tokens ?? 0) * PRECO.cacheWrite) / 1_000_000;
}

export async function gastoDoMes(db: Db, ownerId: string) {
  const { data } = await db.from("gideon_uso").select("custo_usd").eq("owner_id", ownerId).eq("mes", mesAtual()).maybeSingle();
  return Number(data?.custo_usd ?? 0);
}

export async function registrarUso(db: Db, ownerId: string, u: UsoChamada) {
  const { error } = await db.rpc("gideon_registrar_uso", {
    p_owner: ownerId,
    p_mes: mesAtual(),
    p_in: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
    p_out: u.output_tokens,
    p_custo: Math.round(custoUsd(u) * 10000) / 10000,
  });
  if (error) console.warn("[gideon] uso:", error.message);
}
