"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { LpImagem } from "@/lib/lp/types";

/** Carrossel de imagens: arrasta no celular, setas no computador. */
export function LpCarrossel({ imagens, rotulo }: { imagens: LpImagem[]; rotulo: string }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(0);

  const medir = useCallback(() => {
    const el = trilho.current;
    if (!el) return;
    const slides = Array.from(el.children) as HTMLElement[];
    if (!slides.length) return;
    const noFim = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    if (noFim) return setIndice(slides.length - 1);
    const inicio = el.scrollLeft + slides[0].offsetLeft;
    let perto = 0;
    slides.forEach((s, i) => {
      if (Math.abs(s.offsetLeft - inicio) < Math.abs(slides[perto].offsetLeft - inicio)) perto = i;
    });
    setIndice(perto);
  }, []);

  useEffect(() => {
    medir();
  }, [medir, imagens.length]);

  function ir(passo: number) {
    const el = trilho.current;
    const slide = el?.children[0] as HTMLElement | undefined;
    if (!el || !slide) return;
    el.scrollBy({ left: passo * (slide.offsetWidth + 16), behavior: "smooth" });
  }

  if (!imagens.length) return null;
  return (
    <div className="lp-carrossel" role="group" aria-roledescription="carrossel" aria-label={rotulo}>
      <div className="lp-trilho" ref={trilho} onScroll={medir} tabIndex={0}>
        {imagens.map((img, i) => (
          <figure className="lp-slide" key={`${img.url}-${i}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={img.legenda || `${rotulo}, imagem ${i + 1}`} loading="lazy" decoding="async" />
            {img.legenda && <figcaption>{img.legenda}</figcaption>}
          </figure>
        ))}
      </div>
      {imagens.length > 1 && (
        <div className="lp-miolo lp-carrossel-pe">
          <span className="lp-carrossel-conta">
            {indice + 1} / {imagens.length}
          </span>
          <div className="lp-setas">
            <button type="button" className="lp-seta" onClick={() => ir(-1)} disabled={indice === 0} aria-label="Imagem anterior">
              <ChevronLeft size={20} />
            </button>
            <button type="button" className="lp-seta" onClick={() => ir(1)} disabled={indice === imagens.length - 1} aria-label="Próxima imagem">
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
