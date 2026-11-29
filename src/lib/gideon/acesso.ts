import { createServerSupabaseClient } from "@/lib/supabase-server";

type ServerDb = Awaited<ReturnType<typeof createServerSupabaseClient>>;

export type GideonAcesso =
  | { ok: true; supabase: ServerDb; ownerId: string; authUserId: string }
  | { ok: false; status: number; error: string };

/** O Gideon é só para administradores: o dono da conta ou perfis com role "admin". */
export async function exigirAdminGideon(): Promise<GideonAcesso> {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, status: 401, error: "Não autenticado" };

  const { data: profiles, error } = await supabase
    .from("user_profiles")
    .select("owner_id, role, is_active")
    .eq("auth_user_id", user.id);
  if (error) return { ok: false, status: 500, error: error.message };

  const admin = (profiles ?? []).find(p => p.is_active && (p.role === "admin" || p.owner_id === user.id));
  if (!admin?.owner_id) return { ok: false, status: 403, error: "Somente administradores" };
  return { ok: true, supabase, ownerId: admin.owner_id as string, authUserId: user.id };
}
