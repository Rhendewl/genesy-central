"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { useMembrosHref } from "./MembrosBase";

export interface FaixaCurso {
  id: string;
  titulo: string;
  capa_url: string | null;
  pct: number;
  feitas: number;
  total: number;
  locked: boolean;
  rascunho: boolean;
}

/** Faixa do topo com as formações do aluno; a selecionada controla a página. */
export function MembrosFormacoesFaixa({
  cursos,
  selecionado,
  linkSuporte,
}: {
  cursos: FaixaCurso[];
  selecionado: string | null;
  linkSuporte: string | null;
}) {
  const href = useMembrosHref();
  if (cursos.length === 0) return null;

  function bloqueado(curso: FaixaCurso) {
    toast(`“${curso.titulo}” ainda não faz parte do seu acesso.`, {
      description: "Fale com a equipe Genesy para liberar esta formação.",
      action: linkSuporte ? { label: "Falar agora", onClick: () => window.open(linkSuporte, "_blank", "noopener") } : undefined,
    });
  }

  return (
    <nav aria-label="Suas formações" className="flex items-center gap-5 border-b border-white/[0.06] py-4">
      <span className="mb-eyebrow hidden shrink-0 !text-[10px] md:block">Suas formações</span>
      <div className="mb-scroll-x -my-1 flex min-w-0 flex-1 gap-2.5 overflow-x-auto py-1">
        {cursos.map((curso) => {
          const ativo = curso.id === selecionado;
          const conteudo = (
            <>
              <span className="relative h-[42px] w-[28px] shrink-0 overflow-hidden rounded-md border border-white/10 bg-[linear-gradient(160deg,#1a1f23,#08090a)]">
                {curso.capa_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={curso.capa_url} alt="" className={`h-full w-full object-cover ${curso.locked ? "mb-locked" : ""}`} />
                )}
              </span>
              <span className="min-w-0 text-left">
                <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-white">
                  {curso.locked && <Lock size={11} className="text-[var(--mb-steel)]" />}
                  {curso.titulo}
                  {curso.rascunho && <span className="text-[9px] font-semibold uppercase tracking-wider text-amber-300/80">Rascunho</span>}
                </span>
                <span className="mt-0.5 block whitespace-nowrap text-[11px] text-[var(--mb-steel)]">
                  {curso.locked ? "Toque para liberar" : `${curso.pct}% · ${curso.feitas}/${curso.total} aulas`}
                </span>
              </span>
            </>
          );
          const className = "flex shrink-0 items-center gap-3 rounded-2xl border py-2 pl-2 pr-4 transition";
          const style = {
            borderColor: ativo ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.07)",
            background: ativo ? "linear-gradient(160deg, rgba(255,255,255,0.09), rgba(255,255,255,0.03))" : "rgba(255,255,255,0.015)",
            boxShadow: ativo ? "inset 0 1px 0 rgba(255,255,255,0.12), 0 10px 30px rgba(0,0,0,0.35)" : "none",
            opacity: curso.locked ? 0.6 : 1,
          };
          return curso.locked ? (
            <button key={curso.id} type="button" onClick={() => bloqueado(curso)} className={`${className} hover:!opacity-90`} style={style}>
              {conteudo}
            </button>
          ) : (
            <Link
              key={curso.id}
              href={href(`/?formacao=${curso.id}`)}
              scroll={false}
              aria-current={ativo ? "page" : undefined}
              className={`${className} hover:border-white/20`}
              style={style}
            >
              {conteudo}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
