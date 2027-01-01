import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Agendamentos ligados ao lead (para mostrar a reunião no fuso do Brasil e no da pessoa). */
export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  // Só quem enxerga o lead (pelas regras do CRM) vê os agendamentos dele.
  const { data: lead } = await supabase.from("leads").select("id, user_id").eq("id", id).maybeSingle();
  if (!lead) return NextResponse.json({ agendamentos: [] });

  const db = createAdminSupabaseClientSemCache();
  const { data } = await db.from("appointment_bookings")
    .select("id, starts_at, ends_at, status, visitor_timezone, custom_form_responses, appointment_calendars(name, timezone)")
    .eq("lead_id", id).eq("user_id", lead.user_id).order("starts_at", { ascending: false }).limit(10);

  const agendamentos = (data ?? []).map((b) => {
    const cal = (b.appointment_calendars ?? null) as { name?: string; timezone?: string } | null;
    const r = (b.custom_form_responses ?? {}) as Record<string, unknown>;
    return {
      id: b.id, starts_at: b.starts_at, ends_at: b.ends_at, status: b.status,
      agenda: cal?.name ?? "Agenda", fuso_agenda: cal?.timezone ?? "America/Sao_Paulo",
      fuso_pessoa: b.visitor_timezone ?? null,
      pais: typeof r._country === "string" ? r._country : null,
      pais_codigo: typeof r._country_code === "string" ? r._country_code : null,
    };
  });
  return NextResponse.json({ agendamentos });
}
