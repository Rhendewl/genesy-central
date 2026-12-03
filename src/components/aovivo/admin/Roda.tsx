"use client";

import { useCallback, useEffect, useRef } from "react";

const ITEM = 40;
const VISIVEIS = 5;

/**
 * Seletor de rolagem vertical (como o despertador do iPhone): a opção que
 * para no meio é a escolhida. Rola com o mouse, o dedo ou as setas.
 */
export function Roda<T extends string | number>({
  itens,
  valor,
  onChange,
  rotulo,
  formatar = (v) => String(v),
  largura = 64,
}: {
  itens: T[];
  valor: T;
  onChange: (v: T) => void;
  rotulo: string;
  formatar?: (v: T) => string;
  largura?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rolandoPorCodigo = useRef(false);
  const timer = useRef<number | null>(null);
  const indice = Math.max(0, itens.indexOf(valor));

  const irPara = useCallback((i: number, suave: boolean) => {
    const el = ref.current;
    if (!el) return;
    rolandoPorCodigo.current = true;
    el.scrollTo({ top: i * ITEM, behavior: suave ? "smooth" : "auto" });
    window.setTimeout(() => (rolandoPorCodigo.current = false), suave ? 350 : 50);
  }, []);

  // Posição inicial e quando o valor muda por fora.
  useEffect(() => {
    const el = ref.current;
    if (el && Math.round(el.scrollTop / ITEM) !== indice) irPara(indice, false);
  }, [indice, irPara]);

  function aoRolar() {
    if (rolandoPorCodigo.current) return;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.min(itens.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM)));
      if (itens[i] !== valor) onChange(itens[i]);
    }, 90);
  }

  return (
    <div className="relative select-none" style={{ width: largura, height: ITEM * VISIVEIS }}>
      <div className="pointer-events-none absolute inset-x-0 rounded-xl bg-[var(--hover)]" style={{ top: ITEM * 2, height: ITEM }} />
      <div
        ref={ref}
        role="listbox"
        aria-label={rotulo}
        tabIndex={0}
        onScroll={aoRolar}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && indice < itens.length - 1) {
            e.preventDefault();
            onChange(itens[indice + 1]);
          } else if (e.key === "ArrowUp" && indice > 0) {
            e.preventDefault();
            onChange(itens[indice - 1]);
          }
        }}
        className="relative h-full snap-y snap-mandatory overflow-y-scroll rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-title)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          paddingTop: ITEM * 2,
          paddingBottom: ITEM * 2,
          maskImage: "linear-gradient(to bottom, transparent, black 30%, black 70%, transparent)",
          WebkitMaskImage: "linear-gradient(to bottom, transparent, black 30%, black 70%, transparent)",
        }}
      >
        {itens.map((v, i) => {
          const ativo = i === indice;
          return (
            <button
              key={String(v)}
              type="button"
              role="option"
              aria-selected={ativo}
              tabIndex={-1}
              onClick={() => {
                onChange(v);
                irPara(i, true);
              }}
              className="flex w-full snap-center items-center justify-center tabular-nums transition-all"
              style={{
                height: ITEM,
                fontSize: ativo ? 20 : 16,
                fontWeight: ativo ? 600 : 400,
                color: ativo ? "var(--text-title)" : "var(--muted-foreground)",
              }}
            >
              {formatar(v)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
