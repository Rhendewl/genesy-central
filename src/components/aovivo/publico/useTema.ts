"use client";

import { useCallback, useEffect, useState } from "react";

export type Tema = "claro" | "escuro";
const CHAVE = "aovivo-tema";

/** Tema da página pública: começa no padrão do evento; a escolha da pessoa fica salva. */
export function useTema(padrao: Tema) {
  const [tema, setTema] = useState<Tema>(padrao);
  useEffect(() => {
    try {
      const salvo = window.localStorage.getItem(CHAVE);
      if (salvo === "claro" || salvo === "escuro") setTema(salvo);
    } catch {
      // navegador sem storage: fica no padrão
    }
  }, []);
  const alternar = useCallback(() => {
    setTema((atual) => {
      const novo = atual === "claro" ? "escuro" : "claro";
      try {
        window.localStorage.setItem(CHAVE, novo);
      } catch {
        // sem storage: vale só nesta visita
      }
      return novo;
    });
  }, []);
  return { tema, alternar };
}
