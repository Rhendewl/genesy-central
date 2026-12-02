"use client";

import { useSelectedLayoutSegments } from "next/navigation";

/**
 * Superfícies com layout próprio (sem Dock, sem providers da equipe):
 * área de membros e página pública do Ao Vivo. Usa o segmento da rota e não o
 * pathname, porque nos subdomínios a URL não tem o prefixo (rewrite do middleware).
 */
export function useIsStandaloneSurface(): boolean {
  const segments = useSelectedLayoutSegments();
  return segments[0] === "membros" || segments[0] === "assista";
}
