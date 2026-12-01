"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { useMembrosHref } from "./MembrosBase";

export interface FaixaCurso {
  id: string;
  titulo: string;
  capa_url: string | null;
  locked: boolean;
  rascunho: boolean;
}

/** Faixa fina com as formações do aluno; a selecionada controla a página. */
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
    <nav aria-label="Suas formações" className="mt-12">
      <p className="mb-eyebrow mb-3.5 flex items-center gap-3 !text-[10px]">
        <span className="h-px w-5 bg-[var(--mb-steel)]" /> Suas formações
      </p>
      <div className="mb-scroll-x -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
        {cursos.map((curso) => {
          const ativo = curso.id === selecionado;
          const conteudo = (
            <>
              <span className="relative h-6 w-6 shrink-0 overflow-hidden rounded-full border border-white/15 bg-[radial-gradient(circle_at_30%_30%,#3a434a,#0b0d0f)]">
                {curso.capa_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={curso.capa_url} alt="" className={`h-full w-full object-cover ${curso.locked ? "mb-locked" : ""}`} />
                )}
              </span>
              <span className="whitespace-nowrap">{curso.titulo}</span>
              {curso.locked && <Lock size={11} className="text-[var(--mb-muted)]" />}
              {curso.rascunho && !curso.locked && <span className="h-1.5 w-1.5 rounded-full bg-amber-300/80" title="Rascunho" />}
            </>
          );
          const className = "flex h-9 shrink-0 items-center gap-2.5 rounded-full border pl-1.5 pr-4 text-[12.5px] font-medium transition-[color,border-color,background] duration-300";
          const style: React.CSSProperties = {
            borderColor: ativo ? "rgba(255,255,255,0.32)" : "rgba(255,255,255,0.08)",
            background: ativo ? "linear-gradient(180deg, rgba(255,255,255,0.10), rgba(255,255,255,0.03))" : "rgba(255,255,255,0.02)",
            color: ativo ? "#ffffff" : curso.locked ? "var(--mb-muted)" : "var(--mb-soft)",
            boxShadow: ativo ? "inset 0 1px 0 rgba(255,255,255,0.14)" : "none",
            backdropFilter: "blur(12px)",
          };
          return curso.locked ? (
            <button key={curso.id} type="button" onClick={() => bloqueado(curso)} className={`${className} hover:text-white`} style={style}>
              {conteudo}
            </button>
          ) : (
            <Link
              key={curso.id}
              href={href(`/?formacao=${curso.id}`)}
              scroll={false}
              aria-current={ativo ? "page" : undefined}
              className={`${className} hover:border-white/20 hover:text-white`}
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
