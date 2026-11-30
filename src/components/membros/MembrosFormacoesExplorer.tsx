"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, CirclePlay, Lock, Search } from "lucide-react";
import { toast } from "sonner";
import { MembrosPoster, MembrosProgress } from "./MembrosPoster";
import { useMembrosHref } from "./MembrosBase";

export interface ExplorerCurso {
  id: string;
  titulo: string;
  descricao: string | null;
  locked: boolean;
  rascunho: boolean;
  aulasTotal: number;
  aulasFeitas: number;
  modulos: {
    id: string;
    titulo: string;
    capa_url: string | null;
    pct: number;
    total: number;
    rascunho: boolean;
    aulas: { id: string; titulo: string; concluida: boolean }[];
  }[];
}

const pad = (n: number) => String(n).padStart(2, "0");
const normalizar = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function MembrosFormacoesExplorer({ cursos, linkSuporte }: { cursos: ExplorerCurso[]; linkSuporte: string | null }) {
  const href = useMembrosHref();
  const [aba, setAba] = useState<"todas" | "meu">("todas");
  const [busca, setBusca] = useState("");

  const visiveis = aba === "meu" ? cursos.filter((curso) => !curso.locked) : cursos;
  const termo = normalizar(busca.trim());

  const resultados = useMemo(() => {
    if (!termo) return [];
    return cursos
      .filter((curso) => !curso.locked)
      .flatMap((curso) =>
        curso.modulos.flatMap((modulo, mi) =>
          modulo.aulas
            .map((aula, ai) => ({ curso, modulo, aula, mi, ai }))
            .filter(({ aula }) => normalizar(`${aula.titulo} ${modulo.titulo} ${curso.titulo}`).includes(termo)),
        ),
      )
      .slice(0, 30);
  }, [cursos, termo]);

  function bloqueado(titulo: string) {
    toast(`“${titulo}” ainda não faz parte do seu acesso.`, {
      description: "Fale com a equipe Genesy para liberar esta formação.",
      action: linkSuporte ? { label: "Falar agora", onClick: () => window.open(linkSuporte, "_blank", "noopener") } : undefined,
    });
  }

  return (
    <>
      <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex rounded-2xl border border-white/10 bg-white/[0.025] p-1">
          {([
            ["todas", "Todas as formações"],
            ["meu", "Meu acesso"],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setAba(key)}
              className="rounded-xl px-4 py-2 text-sm transition"
              style={{
                color: aba === key ? "#fff" : "var(--mb-soft)",
                background: aba === key ? "rgba(255,255,255,0.08)" : "transparent",
                boxShadow: aba === key ? "inset 0 0 0 1px rgba(255,255,255,0.12)" : "none",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="relative sm:ml-auto sm:w-[340px]">
          <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--mb-steel)]" />
          <input
            type="search"
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="Encontre sua próxima aula"
            className="mb-input !pl-11"
          />
        </label>
      </div>

      {termo ? (
        <section className="mt-10">
          <p className="mb-4 text-sm text-[var(--mb-steel)]">
            {resultados.length ? `${resultados.length} aula${resultados.length > 1 ? "s" : ""} encontrada${resultados.length > 1 ? "s" : ""}` : "Nenhuma aula encontrada"}
          </p>
          <div className="grid gap-2">
            {resultados.map(({ curso, modulo, aula, mi, ai }) => (
              <Link key={aula.id} href={href(`/aula/${aula.id}`)} className="mb-card flex items-center gap-4 !rounded-2xl px-4 py-3.5 transition hover:bg-white/[0.05]">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04]">
                  {aula.concluida ? <Check size={15} className="text-[var(--mb-accent)]" /> : <CirclePlay size={15} className="text-[var(--mb-soft)]" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-white">{aula.titulo}</span>
                  <span className="block truncate text-xs text-[var(--mb-steel)]">
                    {curso.titulo} · Módulo {pad(mi + 1)} · Aula {pad(ai + 1)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : (
        <div className="mt-10 space-y-14">
          {visiveis.length === 0 && (
            <div className="mb-card p-10 text-center text-sm text-[var(--mb-steel)]">Nenhuma formação liberada para você ainda.</div>
          )}
          {visiveis.map((curso) => (
            <section key={curso.id} id={curso.id} className="scroll-mt-24">
              <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-1">
                <h2 className="flex items-center gap-2 text-[17px] font-semibold text-white">
                  {curso.locked && <Lock size={15} className="text-[var(--mb-steel)]" />}
                  {curso.titulo}
                  {curso.rascunho && <span className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--mb-soft)]">Rascunho</span>}
                </h2>
                <p className="ml-auto text-xs text-[var(--mb-steel)]">
                  {curso.modulos.length} {curso.modulos.length === 1 ? "módulo" : "módulos"} ·{" "}
                  {curso.locked ? `${curso.aulasTotal} aulas` : (<><span className="text-white">{curso.aulasFeitas}</span>/{curso.aulasTotal} aulas</>)}
                </p>
              </div>
              {curso.modulos.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-white/10 p-6 text-sm text-[var(--mb-steel)]">Os módulos desta formação estão a caminho.</p>
              ) : (
                <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                  {curso.modulos.map((modulo, index) => {
                    const conteudo = (
                      <>
                        <MembrosPoster
                          imageUrl={modulo.capa_url}
                          titulo={modulo.titulo}
                          eyebrow={`Módulo ${pad(index + 1)}`}
                          locked={curso.locked}
                          rascunho={!curso.locked && modulo.rascunho}
                          sizes="(min-width: 1280px) 16vw, (min-width: 640px) 30vw, 45vw"
                        />
                        <p className="mb-eyebrow mt-4 !text-[10px]">Módulo {pad(index + 1)}</p>
                        <p className="mt-1 line-clamp-2 text-sm font-medium text-white/90">{modulo.titulo}</p>
                        {!curso.locked && (
                          <div className="mt-3 flex items-center gap-3">
                            <MembrosProgress pct={modulo.pct} className="flex-1" />
                            {modulo.total > 0 && modulo.pct === 100 ? (
                              <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-black">
                                <Check size={12} strokeWidth={3} />
                              </span>
                            ) : (
                              <span className="w-9 text-right text-[11px] tabular-nums text-[var(--mb-steel)]">{modulo.pct}%</span>
                            )}
                          </div>
                        )}
                      </>
                    );
                    return curso.locked ? (
                      <button key={modulo.id} type="button" onClick={() => bloqueado(curso.titulo)} className="mb-poster-link text-left">
                        {conteudo}
                      </button>
                    ) : (
                      <Link key={modulo.id} href={href(`/modulo/${modulo.id}`)} className="mb-poster-link">
                        {conteudo}
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
