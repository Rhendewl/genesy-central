"use client";

import Link from "next/link";
import { useRef } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { MembrosPoster, MembrosProgress } from "./MembrosPoster";
import { useMembrosHref } from "./MembrosBase";

export interface CarouselModulo {
  id: string;
  titulo: string;
  capa_url: string | null;
  pct: number;
  total: number;
  rascunho: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Esteira com os módulos da formação selecionada (pôster vertical 2:3). */
export function MembrosModulosCarousel({ cursoId, cursoTitulo, modulos }: { cursoId: string; cursoTitulo: string; modulos: CarouselModulo[] }) {
  const href = useMembrosHref();
  const scroller = useRef<HTMLDivElement>(null);

  function scroll(direction: 1 | -1) {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(260, el.clientWidth * 0.8), behavior: "smooth" });
  }

  return (
    <section className="mb-card p-7 sm:p-8">
      <div className="mb-6 flex items-end gap-4">
        <div className="min-w-0">
          <p className="mb-eyebrow !text-[10px]">Módulos da formação</p>
          <h2 className="mt-1.5 truncate text-[17px] font-semibold text-white">{cursoTitulo}</h2>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => scroll(-1)} className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-[var(--mb-soft)] transition hover:border-white/20 hover:text-white" aria-label="Anterior">
            <ChevronLeft size={16} />
          </button>
          <button type="button" onClick={() => scroll(1)} className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-[var(--mb-soft)] transition hover:border-white/20 hover:text-white" aria-label="Próximo">
            <ChevronRight size={16} />
          </button>
          <Link href={href(`/formacoes#${cursoId}`)} className="ml-2 hidden items-center gap-1 text-xs text-[var(--mb-soft)] transition hover:text-white sm:flex">
            Ver todas <ChevronRight size={13} />
          </Link>
        </div>
      </div>

      {modulos.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-[var(--mb-steel)]">Os módulos desta formação estão a caminho.</p>
      ) : (
        <div ref={scroller} className="mb-scroll-x -mx-1 flex gap-5 overflow-x-auto px-1 pb-2 pt-1.5">
          {modulos.map((modulo, index) => (
            <Link key={modulo.id} href={href(`/modulo/${modulo.id}`)} className="mb-poster-link w-[188px] shrink-0 sm:w-[208px]">
              <MembrosPoster imageUrl={modulo.capa_url} titulo={modulo.titulo} eyebrow={`Módulo ${pad(index + 1)}`} rascunho={modulo.rascunho} sizes="208px" />
              <div className="mt-4 px-0.5">
                <p className="mb-eyebrow !text-[9px]">Módulo {pad(index + 1)}</p>
                <p className="mt-1 line-clamp-1 text-sm font-medium text-white/90">{modulo.titulo}</p>
                <div className="mt-3 flex items-center gap-3">
                  <MembrosProgress pct={modulo.pct} className="flex-1" />
                  {modulo.total > 0 && modulo.pct === 100 ? (
                    <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-white text-black">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  ) : (
                    <span className="w-8 text-right text-[11px] tabular-nums text-[var(--mb-steel)]">{modulo.pct}%</span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
