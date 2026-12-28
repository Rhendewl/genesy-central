"use client";

import { useCurrentMember } from "@/context/CurrentMemberContext";
import { canAccess } from "@/lib/module-permissions";

// Confere se o usuário logado tem um módulo habilitado em suas permissões
// (user_profiles.permissions) — mesma fonte já usada pra filtrar o menu
// (Dock.tsx/DockCelular.tsx) e os cards do Dashboard Geral.
export function useModuleAccess(moduleKey: string) {
  const { member, isOwner, isLoading } = useCurrentMember();
  const hasAccess = !isLoading && canAccess(member?.permissions, moduleKey, isOwner === true || member?.role === "admin");
  return { hasAccess, isLoading };
}
