"use client";

import { create } from "zustand";

/** Ponte entre o Gideon e o dock do celular: o orbe do dock mostra e abre o mesmo painel. */
export interface GideonNoDock {
  avisos: number;
  urgente: boolean;
  /** Tem algo para você: o orbe pulsa. */
  aceso: boolean;
  pensando: boolean;
  alternar: () => void;
}

export const useGideonDockStore = create<{ gideon: GideonNoDock | null; definir: (g: GideonNoDock | null) => void }>(set => ({
  gideon: null,
  definir: gideon => set({ gideon }),
}));
