import type { WaDb } from "@/lib/whatsapp-central/server";
import { ENVIO_COLUNAS, ROTINA_COLUNAS, linhaParaEnvio, linhaParaRotina, proximaExecucao, type Rotina, type RotinaEnvio, type RotinaEntrada } from "./rules";

export async function listarRotinas(db: WaDb, ownerId: string): Promise<Rotina[]> {
  const { data, error } = await db.from("wa_rotinas").select(ROTINA_COLUNAS).eq("owner_id", ownerId).order("ativa", { ascending: false }).order("proxima_em", { ascending: true, nullsFirst: false }).order("created_at");
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(linhaParaRotina);
}

export async function carregarRotina(db: WaDb, ownerId: string, id: string): Promise<Rotina | null> {
  const { data } = await db.from("wa_rotinas").select(ROTINA_COLUNAS).eq("owner_id", ownerId).eq("id", id).maybeSingle();
  return data ? linhaParaRotina(data as Record<string, unknown>) : null;
}

/** Últimos envios de todas as rotinas do dono (para o histórico da aba). */
export async function listarEnvios(db: WaDb, ownerId: string, limite = 40): Promise<RotinaEnvio[]> {
  const { data } = await db.from("wa_rotina_envios").select(ENVIO_COLUNAS).eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(limite);
  return ((data ?? []) as Record<string, unknown>[]).map(linhaParaEnvio);
}

export function colunasDaEntrada(e: RotinaEntrada, ativa: boolean, agora = new Date()) {
  const proxima = ativa ? proximaExecucao(e, agora) : null;
  return {
    nome: e.nome, frequencia: e.frequencia, dias_semana: e.dias_semana, dia_mes: e.dia_mes, hora_min: e.hora_min, intervalo_seg: e.intervalo_seg,
    destinos: e.destinos, blocos: e.blocos, ativa: ativa && Boolean(proxima), proxima_em: proxima ? proxima.toISOString() : null,
    updated_at: agora.toISOString(),
  };
}
