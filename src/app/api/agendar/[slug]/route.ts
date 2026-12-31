// GET /api/agendar/[slug]
// Public — no auth required. Uses admin client to bypass RLS.
// Returns calendar public info + weekdays that have availability rules.

import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClientSemCache as createAdminSupabaseClient } from "@/lib/supabase-admin";
import { CalendarRepository }       from "@/lib/appointments/repositories/calendar-repository";
import { AvailabilityRepository }   from "@/lib/appointments/repositories/availability-repository";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { slug } = await params;

  try {
    const db       = createAdminSupabaseClient();
    const calRepo  = new CalendarRepository(db);
    const calendar = await calRepo.findBySlugPublic(slug);

    if (!calendar) {
      return NextResponse.json({ error: "Calendário não encontrado" }, { status: 404 });
    }

    // Fetch rules to determine which weekdays have availability
    const availRepo = new AvailabilityRepository(db);
    const rules     = await availRepo.getRules(calendar.id, calendar.user_id);

    const availableWeekdays = Array.from(
      new Set(rules.filter(r => r.is_available).map(r => r.day_of_week)),
    ).sort();

    // Responsável da agenda aparece na página ("com Fulano"): só nome e foto.
    let host: { name: string; avatar_url: string | null } | null = null;
    const responsavelId = calendar.settings?.responsavel?.profile_id;
    if (responsavelId) {
      const { data: perfil } = await db.from("user_profiles").select("full_name, avatar_url, is_active").eq("id", responsavelId).maybeSingle();
      if (perfil?.full_name && perfil.is_active !== false) host = { name: perfil.full_name as string, avatar_url: (perfil.avatar_url as string | null) ?? null };
    }

    // Strip user_id before sending to client
    const { user_id: _, ...publicCalendar } = calendar;

    return NextResponse.json(
      { calendar: publicCalendar, available_weekdays: availableWeekdays, host },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
    );
  } catch (err) {
    console.error("[agendar/route] GET error:", err);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
