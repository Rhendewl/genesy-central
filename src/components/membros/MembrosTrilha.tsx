"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useMembrosHref } from "./MembrosBase";
import { MembrosCheck } from "./MembrosCheck";
import { MembrosProgress } from "./MembrosPoster";

export interface TrilhaModulo {
  id: string;
  titulo: string;
  pct: number;
  feitas: number;
  total: number;
  aulas: { id: string; titulo: string; duracao: string | null; feita: boolean }[];
}

const pad = (n: number) => String(n).padStart(2, "0");

function ModuloRing({ pct }: { pct: number }) {
  const r = 8;
  const c = 2 * Math.PI * r;
  const completo = pct >= 100;
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="10" cy="10" r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
      {pct > 0 && (
        <circle
          cx="10"
          cy="10"
          r={r}
          fill="none"
          stroke={completo ? "#34d399" : "#b0c4d1"}
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(0.2,0.8,0.2,1), stroke 0.4s ease" }}
        />
      )}
    </svg>
  );
}

/** Lista lateral da formação: módulos que abrem com animação e aulas com check. */
export function MembrosTrilha({
  cursoTitulo,
  progresso,
  modulos,
  aulaAtualId,
  moduloAtualId,
}: {
  cursoTitulo: string;
  progresso: { feitas: number; total: number; pct: number };
  modulos: TrilhaModulo[];
  aulaAtualId: string;
  moduloAtualId: string;
}) {
  const href = useMembrosHref();
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set([moduloAtualId]));
  const [recentes, setRecentes] = useState<Set<string>>(new Set());
  const anteriores = useRef<Set<string> | null>(null);

  // Ao trocar de aula, garante o módulo atual aberto.
  useEffect(() => {
    setAbertos((atual) => (atual.has(moduloAtualId) ? atual : new Set(atual).add(moduloAtualId)));
  }, [moduloAtualId]);

  // Detecta aulas que acabaram de ser concluídas para animar o check.
  useEffect(() => {
    const feitas = new Set(modulos.flatMap((m) => m.aulas.filter((a) => a.feita).map((a) => a.id)));
    if (anteriores.current) {
      const novas = Array.from(feitas).filter((id) => !anteriores.current!.has(id));
      if (novas.length) {
        setRecentes(new Set(novas));
        const timer = window.setTimeout(() => setRecentes(new Set()), 1400);
        anteriores.current = feitas;
        return () => window.clearTimeout(timer);
      }
    }
    anteriores.current = feitas;
  }, [modulos]);

  function alternar(id: string) {
    setAbertos((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  return (
    <div className="mb-card flex max-h-full flex-col overflow-hidden" style={{ background: "rgba(14,16,18,0.72)" }}>
      <div className="px-6 pb-5 pt-6">
        <p className="mb-eyebrow !text-[10px]">Sua trilha</p>
        <p className="mt-2 text-[17px] font-semibold leading-snug text-white">{cursoTitulo}</p>
        <p className="mt-3 text-xs text-[var(--mb-steel)]">
          {progresso.feitas} de {progresso.total} aulas concluídas ({progresso.pct}%)
        </p>
        <MembrosProgress pct={progresso.pct} className="mt-3" />
      </div>
      <div className="overflow-y-auto border-t border-white/[0.06]" style={{ scrollbarWidth: "thin" }}>
        {modulos.map((modulo, mi) => {
          const aberto = abertos.has(modulo.id);
          return (
            <section key={modulo.id} className="border-b border-white/[0.06] last:border-b-0">
              <button
                type="button"
                onClick={() => alternar(modulo.id)}
                aria-expanded={aberto}
                className="flex w-full items-center gap-3 px-6 py-4 text-left transition hover:bg-white/[0.025]"
              >
                <ModuloRing pct={modulo.pct} />
                <span className="min-w-0 flex-1 text-[13.5px] font-semibold leading-snug text-white/90">
                  {pad(mi + 1)}. {modulo.titulo}
                </span>
                <span className="text-[11px] tabular-nums text-[var(--mb-steel)]">
                  {modulo.feitas}/{modulo.total}
                </span>
                <ChevronDown size={15} className="text-[var(--mb-steel)] transition-transform duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)]" style={{ transform: aberto ? "rotate(180deg)" : "none" }} />
              </button>

              {/* Altura animada: grid de 0fr para 1fr */}
              <div
                className="grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
                style={{ gridTemplateRows: aberto ? "1fr" : "0fr" }}
              >
                <div className="min-h-0 overflow-hidden">
                  <ol className="relative pb-3">
                    {modulo.aulas.length > 1 && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-7 left-[35px] top-5 w-px origin-top bg-white/10 transition-transform duration-700 ease-out"
                        style={{ transform: aberto ? "scaleY(1)" : "scaleY(0)" }}
                      />
                    )}
                    {modulo.aulas.map((aula, ai) => {
                      const atual = aula.id === aulaAtualId;
                      return (
                        <li
                          key={aula.id}
                          className="transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
                          style={{
                            opacity: aberto ? 1 : 0,
                            transform: aberto ? "translateY(0)" : "translateY(-6px)",
                            transitionDelay: aberto ? `${80 + ai * 45}ms` : "0ms",
                          }}
                        >
                          <Link
                            href={href(`/aula/${aula.id}`)}
                            aria-current={atual ? "page" : undefined}
                            tabIndex={aberto ? 0 : -1}
                            className="relative flex items-start gap-3.5 py-2.5 pl-[25px] pr-6 transition hover:bg-white/[0.025]"
                            style={{ background: atual ? "linear-gradient(90deg, rgba(255,255,255,0.06), transparent)" : undefined }}
                          >
                            {aula.feita ? (
                              <MembrosCheck size={21} animar={recentes.has(aula.id)} className="relative z-[1] mt-0.5" />
                            ) : (
                              <span
                                className="relative z-[1] mt-0.5 grid h-[21px] w-[21px] shrink-0 place-items-center rounded-full border bg-[#0b0d0f]"
                                style={{
                                  borderColor: atual ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.18)",
                                  boxShadow: atual ? "0 0 0 3px rgba(255,255,255,0.08)" : "none",
                                }}
                              >
                                {atual && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                              </span>
                            )}
                            <span className="min-w-0 flex-1">
                              <span className={`block text-[13px] leading-snug ${atual ? "font-medium text-white" : "text-[var(--mb-soft)]"}`}>
                                {pad(ai + 1)}. {aula.titulo}
                              </span>
                              {aula.duracao && <span className="mt-0.5 block text-[11px] text-[var(--mb-muted)]">{aula.duracao}</span>}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
