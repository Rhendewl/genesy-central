// ── BookingCrmSyncService ──────────────────────────────────────────────────────
// Syncs a new booking to the Genesy CRM.
//
// DESIGN CONTRACT:
//   • Never throws — failure is recorded in history but never blocks booking.
//   • Deduplicates leads by email OR phone before creating.
//   • Reuses LeadService directly — zero logic duplication.

import { moverLead } from "@/lib/whatsapp-central/ia-server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LeadService }         from "@/lib/crm/lead-service";
import { formatDateTimeInTimezone, utcToLocalDate } from "@/lib/appointments/scheduling/timezone-resolver";
import type { AppointmentCrmSettings } from "@/types/appointments";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

// Linha de destaque em integration_notes — precisa ficar óbvia lendo por
// cima, sem depender do resto do texto ("Calendário:", "Data/Hora:" etc).
function meetingScheduledLine(startsAt: string, timezone: string): string {
  return `Reunião agendada para ${formatDateTimeInTimezone(new Date(startsAt), timezone)}`;
}

export interface CrmSyncPayload {
  bookingId:    string;
  calendarId:   string;
  calendarName: string;
  calendarTimezone: string;
  userId:       string;
  crmSettings:  AppointmentCrmSettings | null | undefined;
  visitorName:  string;
  visitorEmail: string;
  visitorPhone: string | null;
  visitorNotes: string | null;
  startsAt:     string;
  attribution:  Record<string, unknown>;
  correlationId: string | null;
  /** IQ já calculado pelo bloco Calendário do formulário (LeadScoreEngine),
   *  quando o agendamento aconteceu dentro de um formulário com pergunta
   *  ponderada. `null` = agendamento fora de um formulário, ou formulário
   *  sem pergunta ponderada — não há o que propagar. */
  iqScore:      number | null;
  /** Lead já criado pela submissão do formulário. Tem precedência sobre
   *  qualquer deduplicação por e-mail/telefone. */
  preferredLeadId: string | null;
  /** País escolhido no formulário (nome em português), quando houver. */
  visitorCountry?: string | null;
  /** user_profiles.id do responsável da agenda, quando ele deve ficar com o lead. */
  assigneeProfileId?: string | null;
}

/** Nome que a captura põe quando o lead veio sem nome ("Lead", "Lead Meta", "Lead | FORM - X"). */
export function nomeProvisorio(nome: string | null | undefined): boolean {
  const n = (nome ?? "").trim();
  return !n || /^lead( meta)?(\s*\|.*)?$/i.test(n);
}
/** Troca só a parte provisória, mantendo o nome do formulário: "Lead | FORM - MOVA" → "Ana | FORM - MOVA". */
export function trocarNomeProvisorio(nome: string, novo: string): string {
  const resto = (nome ?? "").match(/\|\s*(.+)$/)?.[1]?.trim();
  return resto ? `${novo} | ${resto}` : novo;
}

export class BookingCrmSyncService {
  constructor(private readonly db: Db) {}

  async syncBooking(payload: CrmSyncPayload): Promise<void> {
    try {
      await this._doSync(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[CrmSync] Failed for booking ${payload.bookingId}:`, msg);
      void this.db.from("appointment_booking_history").insert({
        booking_id: payload.bookingId,
        user_id:    payload.userId,
        event_type: "crm_failed",
        actor:      "system",
        actor_id:   null,
        payload:    { error: msg },
      }).then();
    }
  }

  private async _doSync(payload: CrmSyncPayload): Promise<void> {
    const cfg = payload.crmSettings;
    const hasActiveCrmIntegration = !!(cfg?.enabled && cfg.stage_id);

    let existingLeadId: string | null = null;

    if (payload.preferredLeadId) {
      const { data: preferredLead } = await this.db
        .from("leads")
        .select("id")
        .eq("id", payload.preferredLeadId)
        .eq("user_id", payload.userId)
        .maybeSingle();
      existingLeadId = preferredLead?.id ?? null;
    }

    // Sem lead vindo do formulário e sem integração própria da Agenda,
    // não há sincronização de CRM a executar.
    if (!existingLeadId && !hasActiveCrmIntegration) return;

    // 1. Fallback para agendamentos standalone: deduplicar por e-mail/telefone.
    const filters: string[] = [];
    if (payload.visitorEmail) filters.push(`email.eq.${payload.visitorEmail}`);
    if (payload.visitorPhone) filters.push(`contact.eq.${payload.visitorPhone}`);

    if (!existingLeadId && filters.length > 0) {
      const { data } = await this.db
        .from("leads")
        .select("id")
        .eq("user_id", payload.userId)
        .or(filters.join(","))
        .limit(1)
        .maybeSingle();
      existingLeadId = data?.id ?? null;
    }

    const svc = new LeadService(this.db);

    if (existingLeadId) {
      // Lead do formulário sempre é enriquecido com a reunião. A mudança de
      // etapa só ocorre quando o calendário possui integração CRM ativa.
      if (hasActiveCrmIntegration) {
        // Move pelo caminho do sistema: aqui não há usuário logado, e o crm_move_lead
        // (que usa o dono da sessão) não acha o lead com o cliente de serviço.
        const movido = await moverLead(
          this.db, payload.userId, existingLeadId, cfg!.stage_id!,
          `Agendamento via calendário: ${payload.calendarName} em ${formatDateTimeInTimezone(new Date(payload.startsAt), payload.calendarTimezone)}`,
        );
        if (!movido) throw new Error("Não foi possível mover o lead para a etapa da agenda.");
      }

      // Backfill de IQ: só se o lead existente ainda não tiver um (nunca
      // sobrescreve um IQ já calculado — "nunca muda depois de calculado").
      // Também anexa os dados deste agendamento em integration_notes (nunca
      // em "notes" — reservado para observações manuais do CRM).
      const { data: existingLead } = await this.db
        .from("leads")
        .select("iq_score, integration_notes, assigned_to, name")
        .eq("id", existingLeadId)
        .maybeSingle();

      const bookingEntry = [
        meetingScheduledLine(payload.startsAt, payload.calendarTimezone),
        `Calendário: ${payload.calendarName}`,
        payload.visitorCountry ? `País: ${payload.visitorCountry}` : null,
        payload.visitorNotes ? `Observações: ${payload.visitorNotes}` : null,
      ].filter(Boolean).join("\n");

      const nextIntegrationNotes = existingLead?.integration_notes
        ? `${existingLead.integration_notes}\n\n${bookingEntry}`
        : bookingEntry;

      await this.db
        .from("leads")
        .update({
          integration_notes: nextIntegrationNotes,
          ...(payload.iqScore !== null && existingLead?.iq_score === null ? { iq_score: payload.iqScore } : {}),
          // Lead que chegou sem nome (formulário sem a pergunta de nome) ganha o nome do agendamento.
          ...(nomeProvisorio(existingLead?.name as string | undefined) && payload.visitorName.trim()
            ? { name: trocarNomeProvisorio(existingLead?.name as string, payload.visitorName.trim()) } : {}),
          // Responsável da agenda só entra quando o lead ainda não tem um.
          ...(payload.assigneeProfileId && !existingLead?.assigned_to ? { assigned_to: payload.assigneeProfileId } : {}),
        })
        .eq("id", existingLeadId);

      // Link booking → lead
      await this.db
        .from("appointment_bookings")
        .update({ lead_id: existingLeadId })
        .eq("id", payload.bookingId)
        .eq("user_id", payload.userId);

      void this.db.from("appointment_booking_history").insert({
        booking_id: payload.bookingId,
        user_id:    payload.userId,
        event_type: "crm_updated",
        actor:      "system",
        actor_id:   null,
        payload:    { lead_id: existingLeadId, stage_id: cfg?.stage_id ?? null },
      }).then();
    } else {
      if (!hasActiveCrmIntegration) return;
      // 2b. New lead → create in configured pipeline/stage.
      // Dados do agendamento vão em integration_notes, nunca em "notes"
      // (reservado para observações manuais do CRM).
      const integrationNotes = [
        meetingScheduledLine(payload.startsAt, payload.calendarTimezone),
        `Calendário: ${payload.calendarName}`,
        payload.visitorCountry ? `País: ${payload.visitorCountry}` : null,
        payload.visitorNotes ? `Observações: ${payload.visitorNotes}` : null,
        payload.correlationId ? `Correlation ID: ${payload.correlationId}` : null,
      ].filter(Boolean).join("\n");

      const createResult = await svc.createLead({
        user_id:  payload.userId,
        stageId:  cfg!.stage_id!,
        name:     payload.visitorName,
        contact:  payload.visitorPhone ?? payload.visitorEmail,
        email:    payload.visitorEmail,
        source:   "Agenda",
        integration_notes: integrationNotes || null,
        entered_at: utcToLocalDate(new Date(payload.startsAt), payload.calendarTimezone),
        iq_score: payload.iqScore,
      });

      if (!createResult.ok || !createResult.leadId) {
        throw new Error(`createLead failed: ${createResult.error}`);
      }

      if (payload.assigneeProfileId) {
        await this.db.from("leads").update({ assigned_to: payload.assigneeProfileId }).eq("id", createResult.leadId);
      }

      // Link booking → lead
      await this.db
        .from("appointment_bookings")
        .update({ lead_id: createResult.leadId })
        .eq("id", payload.bookingId)
        .eq("user_id", payload.userId);

      void this.db.from("appointment_booking_history").insert({
        booking_id: payload.bookingId,
        user_id:    payload.userId,
        event_type: "crm_created",
        actor:      "system",
        actor_id:   null,
        payload:    { lead_id: createResult.leadId, stage_id: cfg!.stage_id! },
      }).then();
    }
  }
}
