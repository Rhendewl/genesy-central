"use client";

import { useEffect } from "react";
import { create } from "zustand";

// ─────────────────────────────────────────────────────────────────────────────
// Contexto de tela do Gideon: cada tela de dados diz onde a pessoa está (o quê,
// qual item, qual período). O orbe usa isso para oferecer "Posso ler esses dados
// para você" e o botão "Ler dados", que pede a leitura pronta ao Gideon.
// ─────────────────────────────────────────────────────────────────────────────

export type ContextoLeitura =
  | { tela: "site"; site: string; nome: string; dias: number }
  | { tela: "trafego"; conta: string; campanha?: string; nome: string; dias: number }
  | { tela: "crm"; pipelines: string[]; nome: string; dias: number }
  | { tela: "obra"; nome: string; dias: number };

interface Estado {
  contexto: ContextoLeitura | null;
  definir: (c: ContextoLeitura | null) => void;
}

export const useGideonContextoStore = create<Estado>(set => ({
  contexto: null,
  definir: contexto => set({ contexto }),
}));

/** Chave estável de um contexto (para o convite aparecer uma vez por dia e para a leitura guardada). */
export function chaveContexto(c: ContextoLeitura): string {
  if (c.tela === "site") return `site:${c.site}:${c.dias}`;
  if (c.tela === "crm") return `crm:${[...c.pipelines].sort().join(",") || "todas"}:${c.dias}`;
  if (c.tela === "obra") return `obra:${c.dias}`;
  return `trafego:${c.conta}:${c.campanha ?? "-"}:${c.dias}`;
}

/** Chave da tela sem o período: o convite reaparece ao entrar na tela ou trocar de item, não ao mudar o período. */
export function chaveConvite(c: ContextoLeitura): string {
  if (c.tela === "site") return `site:${c.site}`;
  if (c.tela === "crm") return `crm:${[...c.pipelines].sort().join(",") || "todas"}`;
  if (c.tela === "obra") return "obra";
  return `trafego:${c.conta}:${c.campanha ?? "-"}`;
}

/** A tela informa o contexto enquanto estiver aberta. Passe null quando ainda não houver dados. */
export function useGideonContexto(c: ContextoLeitura | null) {
  const definir = useGideonContextoStore(s => s.definir);
  const chave = c ? `${chaveContexto(c)}|${c.nome}` : "";
  useEffect(() => {
    definir(c);
    return () => definir(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, definir]);
}
