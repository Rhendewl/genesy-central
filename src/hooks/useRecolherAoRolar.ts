"use client";

import { useEffect, useState } from "react";

/** Quanto rolar na mesma direção antes de reagir, para o dock não piscar. */
const PARA_BAIXO = 28;
const PARA_CIMA = 18;
const TOPO = 40;

interface Rolagem { y: number; soma: number }

/** Junta o movimento na mesma direção e diz se é para recolher (true), abrir (false) ou nada (null). */
export function lerRolagem(antes: Rolagem, y: number): { depois: Rolagem; recolher: boolean | null } {
  const dy = y - antes.y;
  if (!dy) return { depois: antes, recolher: null };
  const soma = Math.sign(dy) === Math.sign(antes.soma) ? antes.soma + dy : dy;
  const depois = { y, soma };
  if (y < TOPO && dy < 0) return { depois, recolher: false };
  if (y >= TOPO && soma > PARA_BAIXO) return { depois, recolher: true };
  return { depois, recolher: soma < -PARA_CIMA ? false : null };
}

/**
 * Diz se o dock deve ficar recolhido: rolar a página para baixo recolhe, para cima abre.
 * Só a página conta. Lista, coluna ou cartão que rola por dentro não mexe no dock.
 */
export function useRecolherAoRolar(ligado: boolean, tela: string): [boolean, (v: boolean) => void] {
  const [recolhido, setRecolhido] = useState(false);
  useEffect(() => { setRecolhido(false); }, [tela, ligado]);
  useEffect(() => {
    if (!ligado) return;
    let estado: Rolagem = { y: window.scrollY, soma: 0 };
    const rolou = () => {
      const alcance = document.documentElement.scrollHeight - window.innerHeight;
      if (alcance < 160) return;
      // Limita ao conteúdo: o elástico do iPhone passa das pontas e volta sozinho.
      const { depois, recolher } = lerRolagem(estado, Math.max(0, Math.min(alcance, window.scrollY)));
      estado = depois;
      if (recolher !== null) setRecolhido(recolher);
    };
    // Sem captura: a rolagem de áreas internas não chega aqui.
    window.addEventListener("scroll", rolou, { passive: true });
    return () => window.removeEventListener("scroll", rolou);
  }, [ligado, tela]);
  return [recolhido, setRecolhido];
}
