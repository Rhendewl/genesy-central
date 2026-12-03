"use client";

import { useCallback, useEffect, useRef } from "react";

const ITEM = 40;
const VISIVEIS = 5;
/** Quantas vezes a lista se repete para a rolagem parecer sem fim. */
const COPIAS = 9;
const MEIO = Math.floor(COPIAS / 2);

/**
 * Seletor de rolagem vertical infinita (como o despertador do iPhone): a opção
 * que para no meio é a escolhida. Depois de 23 vem 00; depois de 1h30 vem 10 min.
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
  const timer = useRef<number | null>(null);
  const ignorar = useRef(false);
  const n = itens.length;
  const indice = Math.max(0, itens.indexOf(valor));

  const posicionar = useCallback(
    (absoluto: number, suave = false) => {
      const el = ref.current;
      if (!el) return;
      ignorar.current = true;
      el.scrollTo({ top: absoluto * ITEM, behavior: suave ? "smooth" : "auto" });
      window.setTimeout(() => (ignorar.current = false), suave ? 380 : 60);
    },
    [],
  );

  // Começa na cópia do meio; reposiciona quando o valor muda por fora.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const atual = Math.round(el.scrollTop / ITEM);
    if (el.scrollTop === 0 || ((atual % n) + n) % n !== indice) posicionar(MEIO * n + indice);
  }, [indice, n, posicionar]);

  function aoRolar() {
    if (ignorar.current) return;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const absoluto = Math.round(el.scrollTop / ITEM);
      const i = ((absoluto % n) + n) % n;
      // Longe do meio: volta para a cópia do meio sem o usuário perceber.
      const copia = Math.floor(absoluto / n);
      if (copia <= 1 || copia >= COPIAS - 2) posicionar(MEIO * n + i);
      if (itens[i] !== valor) onChange(itens[i]);
    }, 110);
  }

  const lista: { v: T; k: number }[] = [];
  for (let c = 0; c < COPIAS; c++) for (let i = 0; i < n; i++) lista.push({ v: itens[i], k: c * n + i });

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
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          const proximo = (indice + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
          onChange(itens[proximo]);
        }}
        className="relative h-full snap-y snap-mandatory overflow-y-scroll rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-title)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          paddingTop: ITEM * 2,
          paddingBottom: ITEM * 2,
          maskImage: "linear-gradient(to bottom, transparent, black 30%, black 70%, transparent)",
          WebkitMaskImage: "linear-gradient(to bottom, transparent, black 30%, black 70%, transparent)",
        }}
      >
        {lista.map(({ v, k }) => {
          const ativo = v === valor;
          return (
            <button
              key={k}
              type="button"
              role="option"
              aria-selected={ativo && Math.floor(k / n) === MEIO}
              tabIndex={-1}
              onClick={() => {
                onChange(v);
                posicionar(k, true);
              }}
              className="flex w-full snap-center items-center justify-center tabular-nums transition-colors"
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
