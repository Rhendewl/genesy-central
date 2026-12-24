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
 * Diz se o dock deve ficar recolhido: rolar para baixo recolhe, para cima abre.
 * Vale para a página e para áreas grandes que rolam dentro de um módulo (colunas do CRM, conversas).
 */
export function useRecolherAoRolar(ligado: boolean, tela: string): [boolean, (v: boolean) => void] {
  const [recolhido, setRecolhido] = useState(false);
  useEffect(() => { setRecolhido(false); }, [tela, ligado]);
  useEffect(() => {
    if (!ligado) return;
    const estados = new WeakMap<Element, Rolagem>();
    const rolou = (e: Event) => {
      const pagina = document.scrollingElement;
      const el = e.target === document ? pagina : (e.target as Element);
      if (!el) return;
      // Listas pequenas, janelas e o próprio dock não contam.
      if (el !== pagina && (!el.closest("main") || el.clientHeight < window.innerHeight * 0.45)) return;
      const alcance = el.scrollHeight - el.clientHeight;
      if (alcance < 160) return;
      // Limita ao conteúdo: o elástico do iPhone passa das pontas e volta sozinho.
      const y = Math.max(0, Math.min(alcance, el.scrollTop));
      const antes = estados.get(el);
      if (!antes) { estados.set(el, { y, soma: 0 }); return; }
      const { depois, recolher } = lerRolagem(antes, y);
      estados.set(el, depois);
      if (recolher !== null) setRecolhido(recolher);
    };
    if (document.scrollingElement) estados.set(document.scrollingElement, { y: window.scrollY, soma: 0 });
    document.addEventListener("scroll", rolou, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", rolou, { capture: true });
  }, [ligado, tela]);
  return [recolhido, setRecolhido];
}
