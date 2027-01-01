// Responsável da agenda: quem recebe o evento no Google e o aviso de agendamento.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppointmentCalendarSettings } from "@/types/appointments";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

/** auth user id do responsável (user_profiles.auth_user_id), ou null sem responsável ativo. */
export async function organizadorDaAgenda(db: Db, settings: AppointmentCalendarSettings | null | undefined): Promise<string | null> {
  const perfilId = settings?.responsavel?.profile_id;
  if (!perfilId) return null;
  const { data } = await db.from("user_profiles").select("auth_user_id, is_active").eq("id", perfilId).maybeSingle();
  return data?.auth_user_id && data.is_active !== false ? (data.auth_user_id as string) : null;
}
