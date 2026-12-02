"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Texto em uma única linha que diminui a fonte até caber na largura
 * disponível (nunca quebra linha). `max` e `min` em px.
 */
export function MembrosFitLine({
  text,
  className,
  style,
  max,
  min = 9,
}: {
  text: string;
  className?: string;
  style?: React.CSSProperties;
  max: number;
  min?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ajustar = () => {
      const pai = el.parentElement;
      if (!pai) return;
      const estilo = getComputedStyle(pai);
      const largura = pai.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
      if (!largura) return;
      let tamanho = max;
      el.style.fontSize = `${tamanho}px`;
      // Duas passadas proporcionais + ajuste fino garantem que caiba.
      for (let i = 0; i < 6 && el.scrollWidth > largura && tamanho > min; i++) {
        tamanho = Math.max(min, Math.floor(tamanho * (largura / el.scrollWidth) * 10) / 10 - (i > 1 ? 0.3 : 0));
        el.style.fontSize = `${tamanho}px`;
      }
    };
    ajustar();
    const observer = new ResizeObserver(ajustar);
    if (el.parentElement) observer.observe(el.parentElement);
    void document.fonts?.ready.then(ajustar);
    return () => observer.disconnect();
  }, [text, max, min]);

  return (
    <span ref={ref} className={className} style={{ ...style, whiteSpace: "nowrap" }}>
      {text}
    </span>
  );
}
