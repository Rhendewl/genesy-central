// POST /api/agendar/[slug]/book
// Public — no auth required. Creates a booking on the calendar.
// Input validation → slot availability check → DB insert (GIST exclusion handles races).

import { organizadorDaAgenda } from "@/lib/appointments/responsavel";
import { paisPorCodigo } from "@/lib/paises";
import { NextRequest, NextResponse }        from "next/server";
import { createAdminSupabaseClientSemCache as createAdminSupabaseClient }        from "@/lib/supabase-admin";
import { CalendarRepository }               from "@/lib/appointments/repositories/calendar-repository";
import { BookingService }                   from "@/lib/appointments/booking-service";
import { GoogleCalendarSyncService }        from "@/lib/google-calendar";
import { BookingCrmSyncService }            from "@/lib/appointments/booking-crm-sync-service";
import type { CreatePublicBookingPayload }  from "@/types/appointments";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  const { slug } = await params;

  const body = await req.json().catch(() => null) as CreatePublicBookingPayload | null;
  if (!body) {
    return NextResponse.json({ error: "Corpo da requisição inválido" }, { status: 400 });
  }

  // Collect attribution signals from the request
  const ip        = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? undefined;
  const userAgent = req.headers.get("user-agent") ?? undefined;
  const referer   = req.headers.get("referer") ?? undefined;

  const payload: CreatePublicBookingPayload = {
    ...body,
    attribution: {
      ...body.attribution,
      ip,
      user_agent: userAgent,
      page_url:   referer,
    },
  };

  try {
    const db       = createAdminSupabaseClient();
    const calRepo  = new CalendarRepository(db);
    const calendar = await calRepo.findBySlugPublic(slug);

    if (!calendar) {
      return NextResponse.json({ error: "Calendário não encontrado" }, { status: 404 });
    }

    // Quando o widget pertence a um formulário, resolve a identidade pelo
    // token opaco da sessão. Isso é mais forte que comparar e-mail/telefone e
    // impede que o agendamento gere um segundo lead sem as respostas.
    let formContext: { sessionId: string; submissionId: string; leadId: string | null } | null = null;
    if (payload.form_session_token) {
      const { data: formSession } = await db
        .from("form_sessions")
        .select("id")
        .eq("token", payload.form_session_token)
        .eq("user_id", calendar.user_id)
        .maybeSingle();

      if (!formSession) {
        return NextResponse.json({ error: "Sessão do formulário inválida" }, { status: 422 });
      }

      const { data: submission } = await db
        .from("form_submissions")
        .select("id, lead_id")
        .eq("session_id", formSession.id)
        .maybeSingle();

      if (!submission) {
        return NextResponse.json({ error: "Salve os dados do formulário antes de agendar" }, { status: 409 });
      }

      formContext = {
        sessionId:    formSession.id,
        submissionId: submission.id,
        leadId:       submission.lead_id ?? null,
      };
    }

    const svc    = new BookingService(db);
    const result = await svc.createPublicBooking(calendar, payload);

    if (!result.ok) {
      const status =
        result.errorCode === "CONFLICT"   ? 409 :
        result.errorCode === "VALIDATION" ? 422 : 500;
      return NextResponse.json({ error: result.error }, { status });
    }

    // Sync to Google Calendar — awaited so Vercel doesn't kill the process before it completes.
    // syncBooking() is non-throwing; failure is logged internally and never blocks the response.
    const bookingId    = result.data!.booking_id;
    const visitorName  = payload.visitor_name.trim();
    const visitorEmail = payload.visitor_email.trim().toLowerCase();
    const visitorPhone = payload.visitor_phone?.trim()  ?? null;
    const startsAt     = new Date(payload.starts_at).toISOString();
    const attribution  = (payload.attribution ?? {}) as Record<string, unknown>;

    // IQ calculado no bloco Calendário do formulário (LeadScoreEngine),
    // repassado aqui pra também aparecer no lead criado pelo lado da Agenda
    // — ver CalendarStepField.tsx / BookingCrmSyncService.
    const sourceIqScoreRaw = payload.custom_form_responses?._source_iq_score;
    const sourceIqScore    = typeof sourceIqScoreRaw === "number" ? sourceIqScoreRaw : null;

    if (formContext) {
      await db
        .from("appointment_bookings")
        .update({
          session_id:    formContext.sessionId,
          submission_id: formContext.submissionId,
          lead_id:       formContext.leadId,
        })
        .eq("id", bookingId)
        .eq("user_id", calendar.user_id);
    }

    // 1. Google Calendar — no calendário do responsável da agenda, se houver.
    const organizerUserId = await organizadorDaAgenda(db, calendar.settings);
    await new GoogleCalendarSyncService(db).syncBooking({
      organizerUserId,
      bookingId,
      calendarId:          calendar.id,
      calendarName:        calendar.name,
      userId:              calendar.user_id,
      visitorName,
      visitorEmail,
      visitorPhone,
      visitorNotes:        payload.visitor_notes?.trim()  ?? null,
      startsAt,
      endsAt:              new Date(new Date(payload.starts_at).getTime() + calendar.duration_minutes * 60000).toISOString(),
      timezone:            calendar.timezone,
      meetingUrl:          calendar.custom_meeting_url    ?? null,
      location:            calendar.location              ?? null,
      customFormResponses: payload.custom_form_responses  ?? {},
      correlationId:       null,
    });

    // 2. CRM — non-throwing; failure logged in history, never blocks booking.
    await new BookingCrmSyncService(db).syncBooking({
      bookingId,
      calendarId:   calendar.id,
      calendarName: calendar.name,
      calendarTimezone: calendar.timezone,
      userId:       calendar.user_id,
      crmSettings:  calendar.settings?.crm ?? null,
      visitorName,
      visitorEmail,
      visitorPhone,
      visitorNotes: payload.visitor_notes?.trim() ?? null,
      startsAt,
      attribution,
      correlationId: null,
      iqScore: sourceIqScore,
      preferredLeadId: formContext?.leadId ?? null,
      visitorCountry: paisPorCodigo(payload.visitor_country)?.nome ?? null,
      assigneeProfileId: calendar.settings?.responsavel?.lead !== false ? calendar.settings?.responsavel?.profile_id ?? null : null,
    });

    // booking.created já é publicado dentro de BookingService.createPublicBooking()
    // (chamado acima, na criação de result.data) — publicar de novo aqui
    // disparava o evento duas vezes por agendamento (Conversion Engine e o
    // consumer de fluxos de Conversas processavam cada booking em dobro).

    return NextResponse.json({ booking: result.data }, { status: 201 });
  } catch (err) {
    console.error("[agendar/book] POST error:", err);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
