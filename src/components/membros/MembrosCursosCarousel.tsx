"use client";

import Link from "next/link";
import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { MembrosPoster, MembrosProgress } from "./MembrosPoster";
import { useMembrosHref } from "./MembrosBase";

export interface CarouselCurso {
  id: string;
  titulo: string;
  capa_url: string | null;
  pct: number;
  aulas: number;
  locked: boolean;
  rascunho: boolean;
}

export function MembrosCursosCarousel({ cursos, linkSuporte }: { cursos: CarouselCurso[]; linkSuporte: string | null }) {
  const href = useMembrosHref();
  const scroller = useRef<HTMLDivElement>(null);
  const meus = cursos.filter((curso) => !curso.locked);
  const outros = cursos.filter((curso) => curso.locked);

  function scroll(direction: 1 | -1) {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(240, el.clientWidth * 0.8), behavior: "smooth" });
  }

  function bloqueado(curso: CarouselCurso) {
    toast(`“${curso.titulo}” ainda não faz parte do seu acesso.`, {
      description: "Fale com a equipe Genesy para liberar esta formação.",
      action: linkSuporte ? { label: "Falar agora", onClick: () => window.open(linkSuporte, "_blank", "noopener") } : undefined,
    });
  }

  const card = (curso: CarouselCurso) => {
    const inner = (
      <>
        <MembrosPoster imageUrl={curso.capa_url} titulo={curso.titulo} locked={curso.locked} rascunho={curso.rascunho} sizes="220px" />
        <div className="mt-3 px-0.5">
          <p className="line-clamp-1 text-sm font-medium text-white/90">{curso.titulo}</p>
          {!curso.locked && (
            <div className="mt-2.5 flex items-center gap-3">
              <MembrosProgress pct={curso.pct} className="flex-1" />
              <span className="text-[11px] tabular-nums text-[var(--mb-steel)]">{curso.pct}%</span>
            </div>
          )}
          {curso.locked && <p className="mt-1.5 text-[11px] text-[var(--mb-steel)]">{curso.aulas} aulas · toque para liberar</p>}
        </div>
      </>
    );
    return curso.locked ? (
      <button key={curso.id} type="button" onClick={() => bloqueado(curso)} className="mb-poster-link w-[190px] shrink-0 text-left sm:w-[210px]">
        {inner}
      </button>
    ) : (
      <Link key={curso.id} href={href(`/curso/${curso.id}`)} className="mb-poster-link w-[190px] shrink-0 sm:w-[210px]">
        {inner}
      </Link>
    );
  };

  return (
    <section className="mb-card p-5 sm:p-6">
      <div className="mb-5 flex items-center gap-3">
        <h2 className="text-[15px] font-semibold text-white">Suas formações</h2>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => scroll(-1)} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-[var(--mb-soft)] transition hover:text-white" aria-label="Anterior">
            <ChevronLeft size={16} />
          </button>
          <button type="button" onClick={() => scroll(1)} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-[var(--mb-soft)] transition hover:text-white" aria-label="Próximo">
            <ChevronRight size={16} />
          </button>
          <Link href={href("/formacoes")} className="ml-2 flex items-center gap-1 text-xs text-[var(--mb-soft)] transition hover:text-white">
            Ver todas <ChevronRight size={13} />
          </Link>
        </div>
      </div>

      <div ref={scroller} className="mb-scroll-x -mx-1 flex gap-4 overflow-x-auto px-1 pb-2">
        {meus.length === 0 && (
          <div className="flex w-[210px] shrink-0 items-center justify-center rounded-[18px] border border-dashed border-white/10 p-6 text-center text-xs text-[var(--mb-steel)]" style={{ aspectRatio: "3 / 4" }}>
            Nenhuma formação liberada ainda.
          </div>
        )}
        {meus.map(card)}
        {outros.length > 0 && (
          <div className="flex shrink-0 items-stretch gap-4 border-l border-white/10 pl-4" style={{ scrollSnapAlign: "start" }}>
            <span className="mb-eyebrow self-start pt-1 [writing-mode:vertical-rl] rotate-180">Outras formações</span>
            {outros.map(card)}
          </div>
        )}
      </div>
    </section>
  );
}
