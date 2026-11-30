"use client";

import { useSelectedLayoutSegments } from "next/navigation";

/**
 * A área de membros tem layout próprio (sem Dock, sem providers da equipe).
 * Usa o segmento da rota e não o pathname: no subdomínio
 * membros.genesycompany.com a URL não tem o prefixo /membros (rewrite do
 * middleware), mas a árvore de rotas sempre começa em "membros".
 */
export function useIsMembrosSurface(): boolean {
  const segments = useSelectedLayoutSegments();
  return segments[0] === "membros";
}
