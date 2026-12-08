// Central do WhatsApp: o que o disparo faz no CRM depois que a mensagem sai.
// Mover o lead de etapa e deixar um lembrete no cartão dele.
import { createHash, randomUUID } from "node:crypto";
import { moverLead } from "./ia-server";
import { disparoTemAcoes, normalizarAcoesDoDisparo, normalizarFiltros } from "./rules";
import type { WaDb } from "./server";
import type { WaDisparoAcoes } from "./types";

export interface DisparoComAcoes {
  id: string;
  nome: string;
  acoes: WaDisparoAcoes;
  /** Etapas do filtro do disparo: quem já saiu delas não é movido. */
  etapasDoFiltro: string[];
  criadoPor: string | null;
  /** Perfil de quem criou o disparo: é quem vê e recebe o lembrete. */
  perfilId: string | null;
}

/** Lê as ações de um disparo. Devolve null quando não há nada a fazer. */
export async function carregarAcoesDoDisparo(db: WaDb, ownerId: string, disparoId: string): Promise<DisparoComAcoes | null> {
  const { data } = await db.from("wa_disparos").select("id, nome, acoes, filtros, criado_por").eq("id", disparoId).eq("owner_id", ownerId).maybeSingle();
  if (!data) return null;
  const acoes = normalizarAcoesDoDisparo(data.acoes);
  if (!disparoTemAcoes(acoes)) return null;
  const criadoPor = (data.criado_por as string | null) ?? null;
  let perfilId: string | null = null;
  if (acoes.lembrete && criadoPor) {
    const { data: perfil } = await db.from("user_profiles").select("id").eq("auth_user_id", criadoPor).eq("owner_id", ownerId).eq("is_active", true).maybeSingle();
    perfilId = perfil ? String(perfil.id) : null;
  }
  return { id: String(data.id), nome: String(data.nome ?? ""), acoes, etapasDoFiltro: normalizarFiltros(data.filtros).stage_ids, criadoPor, perfilId };
}

/** Aplica as ações em um lead. Roda logo depois de a mensagem dele sair. */
export async function aplicarAcoesDoDisparo(db: WaDb, ownerId: string, disparo: DisparoComAcoes, leadId: string, agora: Date): Promise<void> {
  const { acoes } = disparo;
  if (acoes.mover_para_stage_id) {
    const { data: lead } = await db.from("leads").select("stage_id").eq("id", leadId).eq("user_id", ownerId).maybeSingle();
    const etapaAtual = (lead?.stage_id as string | null | undefined) ?? null;
    // Se o disparo filtrou por etapa e o lead já saiu dela (alguém moveu, ele respondeu), fica onde está.
    const aindaNoFiltro = !disparo.etapasDoFiltro.length || (etapaAtual !== null && disparo.etapasDoFiltro.includes(etapaAtual));
    if (lead && aindaNoFiltro && etapaAtual !== acoes.mover_para_stage_id) {
      await moverLead(db, ownerId, leadId, acoes.mover_para_stage_id, `Movido pelo disparo "${disparo.nome}" no WhatsApp`);
    }
  }

  const lembrete = acoes.lembrete;
  if (!lembrete || !disparo.criadoPor || !disparo.perfilId) return;
  const inicio = new Date(lembrete.quando);
  if (inicio.getTime() <= agora.getTime()) return; // a mensagem saiu depois do horário do lembrete
  // Um lembrete por lead, no cartão dele. Só o primeiro avisa no horário, para
  // não chegar um aviso por lead ao mesmo tempo.
  const { data: primeiro } = await db.from("wa_disparos").update({ lembrete_avisado: true }).eq("id", disparo.id).eq("lembrete_avisado", false).select("id").maybeSingle();
  const marca = createHash("sha256").update(`wa-disparo:${disparo.id}:${leadId}`).digest("hex");
  const { error } = await db.from("crm_lead_reminders").insert({
    id: randomUUID(),
    lead_id: leadId,
    owner_id: ownerId,
    creator_auth_id: disparo.criadoPor,
    recipient_profile_id: disparo.perfilId,
    title: (primeiro ? `${lembrete.titulo} (leads do disparo "${disparo.nome}")` : lembrete.titulo).slice(0, 240),
    description: `Criado pelo disparo "${disparo.nome}" no WhatsApp.`,
    start_at: inicio.toISOString(),
    end_at: new Date(inicio.getTime() + 30 * 60_000).toISOString(),
    timezone: "America/Fortaleza",
    notice_minutes: 0,
    notify_at: inicio.toISOString(),
    status: "scheduled",
    // Sem evento no Google Agenda: o prefixo avisa o cancelamento para não procurar um.
    google_event_id: `wa-${marca}`,
    payload_hash: marca,
    notified_at: primeiro ? null : agora.toISOString(),
  });
  if (error) console.error("[whatsapp-central/acoes] lembrete", error.message);
}
