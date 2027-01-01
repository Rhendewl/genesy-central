import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { CalendarService } from "@/lib/appointments/calendar-service";
import { GoogleCalendarSyncService } from "@/lib/google-calendar";
import { BookingCrmSyncService } from "@/lib/appointments/booking-crm-sync-service";
import { organizadorDaAgenda } from "@/lib/appointments/responsavel";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Params = { params: Promise<{ id: string }> };

/**
 * Refaz o que ficou para trás nos agendamentos futuros desta agenda:
 * cria no Google (do responsável) os que ainda não têm evento e leva ao CRM os que não têm lead ligado.
 */
export async function POST(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const cal = await new CalendarService(supabase).getCalendar(id, user.id);
  if (!cal.ok || !cal.data) return NextResponse.json({ error: cal.error ?? "Agenda não encontrada" }, { status: 404 });
  const calendar = cal.data;

  const db = createAdminSupabaseClientSemCache();
  const { data: agendamentos, error } = await db.from("appointment_bookings")
    .select("id, visitor_name, visitor_email, visitor_phone, visitor_notes, starts_at, ends_at, custom_form_responses, attribution, lead_id, google_event_id")
    .eq("calendar_id", calendar.id).eq("user_id", calendar.user_id)
    .in("status", ["pending", "confirmed"]).gte("starts_at", new Date().toISOString())
    .order("starts_at");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const organizerUserId = await organizadorDaAgenda(db, calendar.settings);
  const google = new GoogleCalendarSyncService(db);
  const crm = new BookingCrmSyncService(db);
  const resultado = { total: agendamentos?.length ?? 0, google_criados: 0, google_falhas: 0, crm_ligados: 0, crm_falhas: 0 };

  for (const b of agendamentos ?? []) {
    if (!b.google_event_id) {
      await google.syncBooking({
        bookingId: b.id, calendarId: calendar.id, calendarName: calendar.name, userId: calendar.user_id,
        visitorName: b.visitor_name, visitorEmail: b.visitor_email, visitorPhone: b.visitor_phone, visitorNotes: b.visitor_notes,
        startsAt: b.starts_at, endsAt: b.ends_at, timezone: calendar.timezone,
        meetingUrl: calendar.custom_meeting_url ?? null, location: calendar.location ?? null,
        customFormResponses: (b.custom_form_responses ?? {}) as Record<string, unknown>, correlationId: null, organizerUserId,
      });
      const { data: depois } = await db.from("appointment_bookings").select("google_event_id").eq("id", b.id).maybeSingle();
      if (depois?.google_event_id) resultado.google_criados++; else resultado.google_falhas++;
    }
    if (!b.lead_id && calendar.settings?.crm?.enabled) {
      await crm.syncBooking({
        bookingId: b.id, calendarId: calendar.id, calendarName: calendar.name, calendarTimezone: calendar.timezone, userId: calendar.user_id,
        crmSettings: calendar.settings.crm, visitorName: b.visitor_name, visitorEmail: b.visitor_email, visitorPhone: b.visitor_phone,
        visitorNotes: b.visitor_notes, startsAt: b.starts_at, attribution: (b.attribution ?? {}) as Record<string, unknown>,
        correlationId: null, iqScore: null, preferredLeadId: null,
        visitorCountry: ((b.custom_form_responses ?? {}) as Record<string, unknown>)._country as string | undefined ?? null,
        assigneeProfileId: calendar.settings.responsavel?.lead !== false ? calendar.settings.responsavel?.profile_id ?? null : null,
      });
      const { data: depois } = await db.from("appointment_bookings").select("lead_id").eq("id", b.id).maybeSingle();
      if (depois?.lead_id) resultado.crm_ligados++; else resultado.crm_falhas++;
    }
  }

  // Motivo da última falha do Google, para mostrar na tela.
  let motivo: string | null = null;
  if (resultado.google_falhas) {
    const { data: h } = await db.from("appointment_booking_history").select("payload").eq("event_type", "google_sync_failed")
      .in("booking_id", (agendamentos ?? []).map((b) => b.id)).order("created_at", { ascending: false }).limit(1).maybeSingle();
    motivo = ((h?.payload ?? {}) as { error?: string }).error ?? null;
  }
  return NextResponse.json({ ...resultado, motivo, organizador: organizerUserId ? "responsavel" : "dono" });
}
