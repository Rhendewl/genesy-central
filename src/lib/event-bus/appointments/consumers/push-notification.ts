// Push Notification Consumer — subscribed to booking.created.
//
// Reads the calendar's notification settings, renders the template,
// and dispatches to the user's push subscriptions via the shared dispatcher.

import type { SupabaseClient }                  from "@supabase/supabase-js";
import type { BusEvent }                        from "@/lib/event-bus/types";
import type { BookingCreatedPayload }           from "@/lib/event-bus/domain-events";
import { ConsumerPriority }                     from "@/lib/event-bus/types";
import type { EventConsumer }                   from "@/lib/event-bus/types";
import type { AppointmentCalendarSettings, AppointmentNotificationSettings } from "@/types/appointments";
import { renderTemplate, dispatchPushToUser }   from "@/lib/notifications/push-dispatcher";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

function buildVars(payload: BookingCreatedPayload, timeZone: string): Record<string, string> {
  const d    = new Date(payload.startsAt);
  const tz   = (() => { try { new Intl.DateTimeFormat("pt-BR", { timeZone }); return timeZone; } catch { return "America/Sao_Paulo"; } })();
  const date = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: tz });
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });

  return {
    calendar_name:    payload.calendarName,
    lead_name:        payload.visitorName,
    lead_email:       payload.visitorEmail,
    lead_phone:       payload.visitorPhone ?? "",
    appointment_date: date,
    appointment_time: time,
    created_at:       new Date().toLocaleDateString("pt-BR", { timeZone: tz }),
  };
}

const TITULO_PADRAO = "Novo agendamento • {{calendar_name}}";
const TEXTO_PADRAO  = "{{lead_name}} marcou para {{appointment_date}} às {{appointment_time}}.";

export function createPushNotificationConsumer(db: Db): EventConsumer {
  return {
    name:     "appointments.push-notification",
    priority: ConsumerPriority.NORMAL,
    events:   ["booking.created"],

    async handle(event: BusEvent): Promise<void> {
      const payload = event.payload as BookingCreatedPayload;
      if (!payload?.calendarId || !payload?.userId) return;

      // 1. Configuração da agenda: avisos, responsável e fuso
      const { data: cal } = await db
        .from("appointment_calendars")
        .select("settings, timezone")
        .eq("id", payload.calendarId)
        .single();

      const settings      = (cal?.settings ?? {}) as AppointmentCalendarSettings;
      const notifSettings = settings.notifications as AppointmentNotificationSettings | undefined;
      const responsavelId = settings.responsavel?.profile_id ?? null;

      // 2. Quem recebe: o responsável sempre; o dono quando os avisos estão ligados (e, com responsável, se "dono_tambem" não foi desligado).
      const destinos = new Set<string>();
      if (responsavelId) {
        const { data: perfil } = await db.from("user_profiles").select("auth_user_id").eq("id", responsavelId).maybeSingle();
        if (perfil?.auth_user_id) destinos.add(perfil.auth_user_id as string);
      }
      const avisosLigados = !!notifSettings?.enabled && (notifSettings.channels ?? ["pwa"]).includes("pwa");
      if (avisosLigados && (!responsavelId || notifSettings?.dono_tambem !== false)) destinos.add(payload.userId);
      if (!destinos.size) return;

      // 3. Texto
      const vars  = buildVars(payload, (cal?.timezone as string | undefined) ?? "America/Sao_Paulo");
      const title = renderTemplate(notifSettings?.title?.trim() || TITULO_PADRAO, vars);
      const body  = renderTemplate(notifSettings?.body?.trim()  || TEXTO_PADRAO,  vars);

      // 4. Envia para cada pessoa (uma falha não impede as outras)
      await Promise.allSettled(Array.from(destinos).map((userId) => dispatchPushToUser(db, userId, title, body)));
    },
  };
}
