"use client";

import { useSegmentIndicator } from "@/components/ui/useSegmentIndicator";

/** Cápsula de opções, com a luz que desliza até a escolhida. */
export function Opcoes<T extends string>({ rotulo, valor, opcoes, onMudar, className = "" }: { rotulo: string; valor: T; opcoes: Array<[T, string]>; onMudar: (v: T) => void; className?: string }) {
  const seg = useSegmentIndicator({ background: "var(--segment-active-bg)" }, { activeSelector: '[aria-pressed="true"]' });
  return (
    <div className={`lc-capsula cc-opcoes ${className}`}>
      <div ref={seg.trackRef} role="group" aria-label={rotulo}>
        {seg.indicator}
        {opcoes.map(([k, nome]) => <button key={k} type="button" aria-pressed={valor === k} onClick={() => onMudar(k)}>{nome}</button>)}
      </div>
    </div>
  );
}
