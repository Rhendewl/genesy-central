"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { lpImg } from "@/lib/lp/imagem";
import type { LpImagem } from "@/lib/lp/types";

/**
 * Carrossel em perspectiva: a foto do centro fica de frente e as vizinhas
 * recuam inclinadas, como fotos numa mesa. Só usa transform e opacity (leve
 * para o celular); arrasta com o dedo, setas no computador e no teclado.
 */
export function LpCarrossel({ imagens, rotulo, previa = false }: { imagens: LpImagem[]; rotulo: string; previa?: boolean }) {
  const [indice, setIndice] = useState(0);
  const toque = useRef<{ x: number; y: number } | null>(null);
  const total = imagens.length;
  if (!total) return null;
  const atual = Math.min(indice, total - 1);
  const ir = (i: number) => setIndice(Math.max(0, Math.min(total - 1, i)));

  return (
    <div
      className="lp-cf"
      role="group"
      aria-roledescription="carrossel"
      aria-label={rotulo}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") ir(atual + 1);
        if (e.key === "ArrowLeft") ir(atual - 1);
      }}
      onPointerDown={(e) => {
        toque.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const inicio = toque.current;
        toque.current = null;
        if (!inicio) return;
        const dx = e.clientX - inicio.x;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - inicio.y)) ir(atual + (dx < 0 ? 1 : -1));
      }}
      onPointerCancel={() => {
        toque.current = null;
      }}
    >
      <div className="lp-cf-palco">
        {imagens.map((img, i) => {
          const d = i - atual;
          const longe = Math.abs(d) > 2;
          const img2 = lpImg(img.url, "(min-width: 900px) 760px, 80vw", previa);
          return (
            <button
              key={`${img.url}-${i}`}
              type="button"
              className="lp-cf-foto"
              data-pos={d === 0 ? "centro" : d < 0 ? "antes" : "depois"}
              style={{ ["--d" as string]: d, ["--a" as string]: Math.abs(d), zIndex: 20 - Math.abs(d), opacity: longe ? 0 : undefined, pointerEvents: longe ? "none" : undefined }}
              tabIndex={-1}
              aria-hidden={d !== 0}
              onClick={() => ir(i)}
            >
              {/* Só carrega a foto do centro e as vizinhas. */}
              {Math.abs(d) <= 2 && (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...img2} alt={d === 0 ? img.legenda || `${rotulo}, foto ${i + 1}` : ""} loading="lazy" decoding="async" draggable={false} />
              )}
            </button>
          );
        })}
      </div>
      <div className="lp-cf-pe">
        <p className="lp-cf-legenda" aria-live="polite">
          {imagens[atual].legenda || " "}
        </p>
        {total > 1 && (
          <div className="lp-cf-controle">
            <button type="button" className="lp-seta" onClick={() => ir(atual - 1)} disabled={atual === 0} aria-label="Foto anterior">
              <ChevronLeft size={20} strokeWidth={1.5} />
            </button>
            <span className="lp-cf-conta">
              {String(atual + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
            <button type="button" className="lp-seta" onClick={() => ir(atual + 1)} disabled={atual === total - 1} aria-label="Próxima foto">
              <ChevronRight size={20} strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
