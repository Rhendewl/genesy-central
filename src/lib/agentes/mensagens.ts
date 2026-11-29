// ─────────────────────────────────────────────────────────────────────────────
// Conversa com os agentes (Alfred, Bruce) pela plataforma.
// Mensagens para o agente ficam pendentes; o servidor dos agentes entrega na
// sessão tmux dele; a resposta volta por /api/agentes/agente/responder.
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import { persistOperationalAlert } from "@/lib/notifications/operational-alert";

export const AGENTES_CONVERSA = ["alfred", "bruce"] as const;
export type AgenteConversa = (typeof AGENTES_CONVERSA)[number];
export const NOME_AGENTE: Record<AgenteConversa, string> = { alfred: "Alfred", bruce: "Bruce" };

export function lerAgente(v: unknown): AgenteConversa | null {
  return typeof v === "string" && (AGENTES_CONVERSA as readonly string[]).includes(v) ? (v as AgenteConversa) : null;
}

export function lerTextoMensagem(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length >= 1 && t.length <= 4000 ? t : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

export async function enviarParaAgente(db: Db, m: {
  ownerId: string; agente: AgenteConversa; texto: string; origem: "plataforma" | "gideon";
  autorUserId?: string | null; autorNome?: string | null;
}) {
  const { data, error } = await db.from("agentes_mensagens").insert({
    owner_id: m.ownerId, agente: m.agente, direcao: "para_agente", origem: m.origem,
    autor_user_id: m.autorUserId ?? null, autor_nome: m.autorNome ?? null, texto: m.texto,
  }).select("id,agente,texto,created_at").single();
  if (error) throw new Error(error.message);
  return data;
}

/** Resposta (ou mensagem por iniciativa) do agente: grava e avisa os administradores. */
export async function registrarRespostaDoAgente(db: Db, ownerId: string, agente: AgenteConversa, texto: string, respondeA?: string | null) {
  let original: { id: string; origem: string } | null = null;
  if (respondeA) {
    const { data } = await db.from("agentes_mensagens").select("id,origem").eq("id", respondeA).eq("owner_id", ownerId).eq("agente", agente).maybeSingle();
    original = (data as { id: string; origem: string } | null) ?? null;
  }
  const { data, error } = await db.from("agentes_mensagens").insert({
    owner_id: ownerId, agente, direcao: "do_agente", origem: "agente", texto, responde_a: original?.id ?? null, status: "registrada",
  }).select("id").single();
  if (error) throw new Error(error.message);
  if (original) await db.from("agentes_mensagens").update({ status: "respondida" }).eq("id", original.id);

  try {
    await persistOperationalAlert(db, {
      ownerUserId: ownerId,
      roles: ["admin"],
      eventId: `agente-msg:${data.id}`,
      source: "agentes",
      title: `${NOME_AGENTE[agente]} respondeu`,
      body: texto.length > 180 ? `${texto.slice(0, 177)}…` : texto,
      actionUrl: `/agentes?agente=${agente}`,
    });
  } catch (e) {
    console.warn("[agentes] aviso da resposta:", e instanceof Error ? e.message : e);
  }
  return data;
}
