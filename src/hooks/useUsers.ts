"use client";

import { useState, useEffect, useCallback } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import type { PausaDeAcesso } from "@/lib/acesso-pausado";
import { useCurrentMember } from "@/context/CurrentMemberContext";

// Importa e re-exporta as constantes do módulo neutro (sem "use client")
import type { UserRole } from "@/lib/roles";
export type { UserRole };
export {
  ROLE_LABELS,
  ROLE_COLORS,
  ROLE_DEFAULT_PERMISSIONS,
  ALL_MODULES,
} from "@/lib/roles";

export interface UserProfile {
  id: string;
  owner_id: string;
  auth_user_id: string | null;
  full_name: string;
  email: string;
  role: UserRole;
  job_title: string | null;
  is_active: boolean;
  avatar_url: string | null;
  last_seen_at: string | null;
  permissions: string[];
  crm_pipeline_id: string | null;
  pausado_em: string | null;
  pausa_motivo: string | null;
  pausa_titulo: string | null;
  pausa_mensagem: string | null;
  avisos_ativos: boolean;
  avisos_desligados: string[];
  created_at: string;
  updated_at: string;
}

export interface UserInvite {
  id: string;
  owner_id: string;
  email: string;
  role: UserRole;
  status: "pending" | "accepted" | "revoked";
  invited_by: string;
  expires_at: string;
  created_at: string;
  token?: string | null;
}

/** Link público para aceitar o convite (mesma página aberta pelo e-mail). */
export function inviteLinkFor(token: string | null | undefined) {
  if (!token || typeof window === "undefined") return null;
  return `${window.location.origin}/convite/${token}`;
}

export interface CreateUserPayload {
  full_name: string;
  email: string;
  role: UserRole;
  job_title: string;
  is_active: boolean;
  send_invite: boolean;
  /** Gera um link de convite para copiar e enviar por onde preferir. */
  invite_link?: boolean;
  permissions: string[];
  crm_pipeline_id: string | null;
}

export interface UpdateUserPayload {
  full_name: string;
  role: UserRole;
  job_title: string;
  is_active: boolean;
  permissions: string[];
  crm_pipeline_id: string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────

export function useUsers() {
  const { member, isLoading: memberLoading } = useCurrentMember();
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [invites, setInvites]   = useState<UserInvite[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const supabase = getSupabaseClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setIsLoading(false); return; }

      // owner_id efetivo: para o dono é o próprio uid, para um admin
      // convidado é o owner_id herdado do próprio perfil (member) —
      // sem isso, um admin que não é o dono original nunca via a equipe.
      const ownerId = member?.owner_id ?? user.id;

      const [profilesRes, invitesRes] = await Promise.all([
        supabase
          .from("user_profiles")
          .select("*")
          .eq("owner_id", ownerId)
          .order("created_at", { ascending: false }),
        supabase
          .from("user_invites")
          .select("*")
          .eq("owner_id", ownerId)
          .eq("status", "pending")
          .order("created_at", { ascending: false }),
      ]);

      if (profilesRes.error) throw profilesRes.error;
      if (invitesRes.error)  throw invitesRes.error;

      setProfiles(
        (profilesRes.data ?? []).map((p) => ({
          ...p,
          permissions: Array.isArray(p.permissions) ? p.permissions : [],
        }))
      );
      setInvites(invitesRes.data ?? []);
    } catch (e: unknown) {
      setError((e as { message?: string })?.message ?? "Erro ao carregar usuários");
    } finally {
      setIsLoading(false);
    }
  }, [member?.owner_id]);

  useEffect(() => {
    if (memberLoading) return; // espera resolver member.owner_id antes do primeiro fetch
    fetchAll();
  }, [fetchAll, memberLoading]);

  const createUser = useCallback(async (payload: CreateUserPayload): Promise<{ error: string | null; inviteLink?: string | null }> => {
    try {
      const supabase = getSupabaseClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { error: "Não autenticado" };
      const ownerId = member?.owner_id ?? user.id;

      const { data, error: err } = await supabase
        .from("user_profiles")
        .insert({
          owner_id:    ownerId,
          full_name:   payload.full_name,
          email:       payload.email,
          role:        payload.role,
          job_title:   payload.job_title || null,
          is_active:   payload.is_active,
          permissions: payload.permissions,
          crm_pipeline_id: payload.crm_pipeline_id,
        })
        .select()
        .single();

      if (err) return { error: err.message };
      setProfiles(prev => [{ ...data, permissions: Array.isArray(data.permissions) ? data.permissions : [] }, ...prev]);

      if (payload.send_invite || payload.invite_link) {
        const { data: inviteData, error: invErr } = await supabase
          .from("user_invites")
          .insert({
            owner_id:   ownerId,
            email:      payload.email,
            role:       payload.role,
            invited_by: user.id,
          })
          .select()
          .single();

        if (invErr) {
          return { error: `Convite não registrado: ${invErr.message}` };
        }

        const inviteLink = payload.invite_link ? inviteLinkFor(inviteData.token) : null;
        if (payload.invite_link && !inviteLink) {
          await fetchAll();
          return { error: "Usuário criado, mas o convite veio sem link. Atualize a página e copie o link em Convites pendentes." };
        }

        if (payload.send_invite) {
          const res = await fetch("/api/invite/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ invite_id: inviteData.id }),
          });

          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            await fetchAll();
            // Usuário foi criado com sucesso mas o e-mail falhou — o link continua valendo.
            return {
              error: `Usuário criado, mas o e-mail de convite falhou: ${body.error ?? "erro desconhecido"}${inviteLink ? "" : ". Use \"Copiar link\" em Convites pendentes."}`,
              inviteLink,
            };
          }
        }

        await fetchAll();
        return { error: null, inviteLink };
      }

      return { error: null };
    } catch (e: unknown) {
      return { error: (e as { message?: string })?.message ?? "Erro ao criar usuário" };
    }
  }, [fetchAll, member?.owner_id]);

  const updateUser = useCallback(async (id: string, payload: UpdateUserPayload | { pausa: PausaDeAcesso } | { avisos: { ativos: boolean; desligados: string[] } }): Promise<{ error: string | null }> => {
    try {
      const response = await fetch(`/api/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { profile?: UserProfile; error?: string };
      if (!response.ok || !result.profile) throw new Error(result.error ?? "Erro ao atualizar usuário");
      const data = result.profile;
      setProfiles(prev => prev.map(p => (p.id === id
        ? { ...data, permissions: Array.isArray(data.permissions) ? data.permissions : [] }
        : p
      )));
      return { error: null };
    } catch (e: unknown) {
      return { error: (e as { message?: string })?.message ?? "Erro ao atualizar usuário" };
    }
  }, []);

  const toggleActive = useCallback(async (id: string, current: boolean): Promise<{ error: string | null }> => {
    try {
      const response = await fetch(`/api/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !current }),
      });
      const result = await response.json() as { profile?: UserProfile; error?: string };
      if (!response.ok || !result.profile) throw new Error(result.error ?? "Erro ao alterar status");
      const data = result.profile;
      setProfiles(prev => prev.map(p => (p.id === id
        ? { ...data, permissions: Array.isArray(data.permissions) ? data.permissions : [] }
        : p
      )));
      return { error: null };
    } catch (e: unknown) {
      return { error: (e as { message?: string })?.message ?? "Erro ao alterar status" };
    }
  }, []);

  const deleteUser = useCallback(async (id: string): Promise<{ error: string | null }> => {
    try {
      const response = await fetch(`/api/users/${id}`, { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Erro ao remover usuário");
      setProfiles(prev => prev.filter(p => p.id !== id));
      return { error: null };
    } catch (e: unknown) {
      return { error: (e as { message?: string })?.message ?? "Erro ao remover usuário" };
    }
  }, []);

  const resendInvite = useCallback(async (id: string): Promise<{ error: string | null }> => {
    try {
      const res = await fetch("/api/invite/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invite_id: id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        return { error: body.error ?? "Não foi possível reenviar o convite" };
      }
      return { error: null };
    } catch (e: unknown) {
      return { error: (e as { message?: string })?.message ?? "Não foi possível reenviar o convite" };
    }
  }, []);

  const revokeInvite = useCallback(async (id: string): Promise<{ error: string | null }> => {
    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from("user_invites")
        .delete()
        .eq("id", id);
      if (err) throw err;
      setInvites(prev => prev.filter(i => i.id !== id));
      return { error: null };
    } catch (e: unknown) {
      return { error: (e as { message?: string })?.message ?? "Erro ao excluir convite" };
    }
  }, []);

  const resetPassword = useCallback(async (email: string): Promise<{ error: string | null }> => {
    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase.auth.resetPasswordForEmail(email);
      if (err) throw err;
      return { error: null };
    } catch (e: unknown) {
      return { error: (e as { message?: string })?.message ?? "Erro ao enviar reset" };
    }
  }, []);

  const uploadUserAvatar = useCallback(async (id: string, file: File): Promise<{ error: string | null }> => {
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(`/api/users/${id}/avatar`, { method: "POST", body });
      const json = await res.json() as { avatar_url?: string; error?: string };
      if (!res.ok || !json.avatar_url) return { error: json.error ?? "Erro ao atualizar foto" };
      setProfiles((prev) => prev.map((profile) => profile.id === id ? { ...profile, avatar_url: json.avatar_url! } : profile));
      return { error: null };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : "Erro ao atualizar foto" };
    }
  }, []);

  const removeUserAvatar = useCallback(async (id: string): Promise<{ error: string | null }> => {
    try {
      const res = await fetch(`/api/users/${id}/avatar`, { method: "DELETE" });
      const json = await res.json() as { error?: string };
      if (!res.ok) return { error: json.error ?? "Erro ao remover foto" };
      setProfiles((prev) => prev.map((profile) => profile.id === id ? { ...profile, avatar_url: null } : profile));
      return { error: null };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : "Erro ao remover foto" };
    }
  }, []);

  const confirmedProfiles = profiles.filter(p => p.auth_user_id != null);
  const stats = {
    total:   confirmedProfiles.length,
    active:  confirmedProfiles.filter(p => p.is_active).length,
    pending: invites.length,
    admins:  confirmedProfiles.filter(p => p.role === "admin").length,
  };

  return {
    profiles,
    invites,
    isLoading,
    error,
    stats,
    createUser,
    updateUser,
    toggleActive,
    deleteUser,
    revokeInvite,
    resendInvite,
    resetPassword,
    uploadUserAvatar,
    removeUserAvatar,
    refetch: fetchAll,
  };
}
