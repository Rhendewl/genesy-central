// ─────────────────────────────────────────────────────────────────────────────
// Sincronização automática das contas de anúncio (Meta)
//
// Até jan/2027 as contas só sincronizavam quando alguém abria o Tráfego, a
// Análise Comercial ou o portal. Conta que ninguém abria ficava parada e o
// Gideon pedia para "reconectar", mesmo com a conexão funcionando.
//
// Agora o cron do Gideon (a cada hora) chama esta função antes de avaliar as
// regras: ela atualiza as contas conectadas mais antigas, poucas por vez, para
// que todas fiquem em dia ao longo do dia. Se a Meta recusar, o syncMetaAccount
// marca a conta como "error" e a tela de Integrações mostra o problema.
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import { format, startOfMonth, endOfToday } from "date-fns";
import { decryptToken } from "@/lib/crypto";
import { syncMetaAccount } from "@/lib/meta-sync";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

export interface OpcoesSyncAutomatico {
  now?: Date;
  /** Sincroniza só as contas paradas há mais que isso. */
  horas?: number;
  /** Máximo de contas por rodada. */
  limite?: number;
  /** Para de começar contas novas depois deste tempo (ms). */
  prazoMs?: number;
}

export interface ResultadoSyncAutomatico { sincronizadas: number; falhas: number; puladas: number }

export async function sincronizarContasParadas(db: Db, opcoes: OpcoesSyncAutomatico = {}): Promise<ResultadoSyncAutomatico> {
  const now = opcoes.now ?? new Date();
  const horas = opcoes.horas ?? 6;
  const limite = opcoes.limite ?? 4;
  const prazoMs = opcoes.prazoMs ?? 60_000;
  const inicio = Date.now();
  const corte = new Date(now.getTime() - horas * 3_600_000).toISOString();

  const { data: contas, error } = await db.from("ad_platform_accounts")
    .select("id,user_id,account_id,client_id,include_in_expenses,last_sync_at")
    .eq("platform", "meta").eq("status", "connected")
    .or(`last_sync_at.is.null,last_sync_at.lt.${corte}`)
    .order("last_sync_at", { ascending: true, nullsFirst: true })
    .limit(limite);
  if (error) throw new Error(`Erro ao listar contas de anúncio: ${error.message}`);
  const resultado: ResultadoSyncAutomatico = { sincronizadas: 0, falhas: 0, puladas: 0 };
  if (!contas?.length) return resultado;

  const { data: tokens, error: tokenError } = await db.from("meta_tokens")
    .select("platform_account_id,encrypted_token,token_expires_at,updated_at")
    .in("platform_account_id", contas.map(c => c.id))
    .order("updated_at", { ascending: false });
  if (tokenError) throw new Error(`Erro ao ler os tokens da Meta: ${tokenError.message}`);
  const tokenPorConta = new Map<string, { encrypted_token: string | null; token_expires_at: string | null }>();
  for (const t of tokens ?? []) if (!tokenPorConta.has(t.platform_account_id)) tokenPorConta.set(t.platform_account_id, t);

  const since = format(startOfMonth(now), "yyyy-MM-dd");
  const until = format(endOfToday(), "yyyy-MM-dd");
  for (const conta of contas) {
    if (Date.now() - inicio > prazoMs) { resultado.puladas++; continue; }
    const token = tokenPorConta.get(conta.id);
    if (!token?.encrypted_token) { resultado.puladas++; continue; }
    if (token.token_expires_at && new Date(token.token_expires_at) <= now) {
      // Token vencido de verdade: aí sim a conta precisa ser reconectada.
      await db.from("ad_platform_accounts").update({ status: "error" }).eq("id", conta.id);
      resultado.falhas++;
      continue;
    }
    try {
      await syncMetaAccount({
        supabase: db, userId: conta.user_id, platformAccountId: conta.id, adAccountId: conta.account_id,
        clientId: conta.client_id, includeInExpenses: conta.include_in_expenses === true,
        accessToken: decryptToken(token.encrypted_token), since, until,
      });
      resultado.sincronizadas++;
    } catch (e) {
      console.warn("[meta-sync-automatico]", conta.account_id, e instanceof Error ? e.message : e);
      resultado.falhas++;
    }
  }
  return resultado;
}
