"use client";

import { useEffect, useRef, useState } from "react";

/** Conta de 0 até o valor (ou do valor anterior até o novo) em ~0,9 s. Respeita "reduzir movimento". */
export function useContagem(alvo: number, duracao = 900) {
  const [valor, setValor] = useState(0);
  const atual = useRef(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { atual.current = alvo; setValor(alvo); return; }
    const inicio = atual.current, t0 = performance.now();
    let frame = 0;
    const passo = (t: number) => {
      const k = Math.min(1, (t - t0) / duracao), eased = 1 - Math.pow(1 - k, 3);
      atual.current = inicio + (alvo - inicio) * eased;
      setValor(atual.current);
      if (k < 1) frame = requestAnimationFrame(passo);
    };
    frame = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(frame);
  }, [alvo, duracao]);
  return valor;
}
