import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Download, FileText, Link2, PlayCircle } from "lucide-react";
import { getMembroSession, getMembrosBase, loadMembroCatalogo } from "@/lib/membros/server";
import { membrosHref } from "@/lib/membros/host";
import { cursoProgress, flattenAulas, formatarDuracao, formatarTamanho, localizarAula } from "@/lib/membros/progress";
import { resolveVideoEmbed } from "@/lib/membros/video";
import { MembrosConcluirAula } from "@/components/membros/MembrosConcluirAula";
import { MembrosProgress } from "@/components/membros/MembrosPoster";

const pad = (n: number) => String(n).padStart(2, "0");
const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;

/** Texto simples com quebras de linha e links clicáveis. */
function Descricao({ texto }: { texto: string }) {
  return (
    <div className="mb-prose whitespace-pre-wrap break-words text-[15px] leading-7 text-[var(--mb-soft)]">
      {texto.split(URL_RE).map((parte, index) =>
        index % 2 === 1 ? (
          <a key={index} href={parte} target="_blank" rel="noreferrer">
            {parte}
          </a>
        ) : (
          <span key={index}>{parte}</span>
        ),
      )}
    </div>
  );
}

export default async function MembrosAulaPage({ params }: { params: { id: string } }) {
  const session = (await getMembroSession())!;
  const base = getMembrosBase();
  const href = (path: string) => membrosHref(base, path);
  const { cursos, matriculados, concluidas } = await loadMembroCatalogo(session);

  const local = localizarAula(cursos, params.id);
  if (!local) notFound();
  const { curso, modulo, aula } = local;
  if (!matriculados.has(curso.id)) redirect(href("/formacoes"));

  if (session.aluno) {
    await session.db
      .from("membros_ultima_aula")
      .upsert({ aluno_id: session.aluno.id, aula_id: aula.id, aberta_em: new Date().toISOString() }, { onConflict: "aluno_id" });
  }

  const sequencia = flattenAulas(curso);
  const posicao = sequencia.findIndex((item) => item.id === aula.id);
  const anterior = posicao > 0 ? sequencia[posicao - 1] : null;
  const proxima = posicao >= 0 && posicao < sequencia.length - 1 ? sequencia[posicao + 1] : null;
  const moduloIndex = curso.modulos.findIndex((item) => item.id === modulo.id);
  const aulaIndex = modulo.aulas.findIndex((item) => item.id === aula.id);
  const embed = resolveVideoEmbed(aula.video_url);
  const progresso = cursoProgress(curso, concluidas);
  const duracao = formatarDuracao(aula.duracao_min);

  return (
    <div className="grid gap-8 pt-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:pt-8 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="min-w-0">
        <nav className="mb-5 flex flex-wrap items-center gap-2 text-xs text-[var(--mb-steel)]">
          <Link href={href("/formacoes")} className="transition hover:text-white">Formações</Link>
          <span>/</span>
          <Link href={href(`/formacoes#${curso.id}`)} className="transition hover:text-white">{curso.titulo}</Link>
          <span>/</span>
          <span className="text-[var(--mb-soft)]">Módulo {pad(moduloIndex + 1)}</span>
        </nav>

        <div className="relative overflow-hidden rounded-[22px] border border-white/10 bg-black shadow-[0_40px_90px_rgba(0,0,0,0.6)]" style={{ aspectRatio: "16 / 9" }}>
          {embed ? (
            <iframe
              key={aula.id}
              src={embed.embedUrl}
              title={aula.titulo}
              className="absolute inset-0 h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <div className="mb-poster-fallback !items-center !justify-center text-center">
              <PlayCircle size={40} className="relative text-white/40" strokeWidth={1.2} />
              <p className="relative mt-3 text-sm text-[var(--mb-steel)]">O vídeo desta aula estará disponível em breve.</p>
            </div>
          )}
        </div>

        <div className="mt-7 flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <p className="mb-eyebrow">
              Módulo {pad(moduloIndex + 1)} · Aula {pad(aulaIndex + 1)}
              {duracao ? ` · ${duracao}` : ""}
              {!aula.publicado ? " · Rascunho" : ""}
            </p>
            <h1 className="mb-display mt-3 text-[2rem] leading-[1.05] text-white sm:text-[2.5rem]">{aula.titulo}</h1>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <MembrosConcluirAula aulaId={aula.id} concluida={concluidas.has(aula.id)} proximaAulaId={proxima?.id ?? null} preview={session.preview} />
          </div>
        </div>

        <div className="mt-6 flex items-center gap-2.5 border-y border-white/[0.07] py-4">
          {anterior ? (
            <Link href={href(`/aula/${anterior.id}`)} className="mb-btn-ghost">
              <ArrowLeft size={15} /> Anterior
            </Link>
          ) : (
            <span className="mb-btn-ghost pointer-events-none opacity-40"><ArrowLeft size={15} /> Anterior</span>
          )}
          {proxima ? (
            <Link href={href(`/aula/${proxima.id}`)} className="mb-btn-ghost ml-auto">
              Próxima aula <ArrowRight size={15} />
            </Link>
          ) : (
            <span className="ml-auto text-xs text-[var(--mb-steel)]">Última aula da formação</span>
          )}
        </div>

        {aula.descricao && (
          <section className="mt-8">
            <h2 className="mb-eyebrow mb-4">Sobre a aula</h2>
            <Descricao texto={aula.descricao} />
          </section>
        )}

        {aula.materiais.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-eyebrow mb-4">Materiais da aula</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {aula.materiais.map((material) => (
                <a
                  key={material.id}
                  href={`/api/membros/aluno/material/${material.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mb-card group flex items-center gap-4 !rounded-2xl p-4 transition hover:bg-white/[0.05]"
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-[linear-gradient(150deg,rgba(255,255,255,0.08),rgba(255,255,255,0.01))]">
                    {material.tipo === "link" ? <Link2 size={18} className="text-[var(--mb-accent)]" /> : <FileText size={18} className="text-[var(--mb-accent)]" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-white">{material.titulo}</span>
                    <span className="block truncate text-xs text-[var(--mb-steel)]">
                      {material.tipo === "link" ? "Link externo" : [material.nome_arquivo?.split(".").pop()?.toUpperCase(), formatarTamanho(material.tamanho_bytes)].filter(Boolean).join(" · ") || "Arquivo"}
                    </span>
                  </span>
                  {material.tipo === "link" ? (
                    <ArrowRight size={16} className="text-[var(--mb-steel)] transition group-hover:translate-x-0.5 group-hover:text-white" />
                  ) : (
                    <Download size={16} className="text-[var(--mb-steel)] transition group-hover:text-white" />
                  )}
                </a>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* ── Conteúdo da formação ─────────────────────────────── */}
      <aside className="lg:sticky lg:top-[84px] lg:max-h-[calc(100dvh-100px)] lg:self-start">
        <div className="mb-card flex max-h-full flex-col overflow-hidden">
          <div className="border-b border-white/[0.07] p-5">
            <p className="mb-eyebrow !text-[10px]">Formação</p>
            <p className="mt-1.5 text-[15px] font-semibold text-white">{curso.titulo}</p>
            <MembrosProgress pct={progresso.pct} className="mt-4" />
            <p className="mt-2 text-xs text-[var(--mb-steel)]">
              <span className="text-white">{progresso.feitas}</span> de {progresso.total} aulas · {progresso.pct}%
            </p>
          </div>
          <div className="overflow-y-auto p-2" style={{ scrollbarWidth: "thin" }}>
            {curso.modulos.map((item, mi) => {
              const feitasModulo = item.aulas.filter((a) => concluidas.has(a.id)).length;
              return (
                <details key={item.id} open={item.id === modulo.id} className="group/mod rounded-2xl">
                  <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-3 transition hover:bg-white/[0.04] [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="mb-eyebrow block !text-[9px]">Módulo {pad(mi + 1)}</span>
                      <span className="mt-0.5 block truncate text-sm font-medium text-white/90">{item.titulo}</span>
                    </span>
                    <span className="text-[11px] tabular-nums text-[var(--mb-steel)]">{feitasModulo}/{item.aulas.length}</span>
                    <ChevronDown size={15} className="text-[var(--mb-steel)] transition group-open/mod:rotate-180" />
                  </summary>
                  <ol className="mb-2 mt-0.5 space-y-0.5 pl-1">
                    {item.aulas.map((a, ai) => {
                      const atual = a.id === aula.id;
                      const feita = concluidas.has(a.id);
                      return (
                        <li key={a.id}>
                          <Link
                            href={href(`/aula/${a.id}`)}
                            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition"
                            style={{
                              background: atual ? "rgba(255,255,255,0.07)" : undefined,
                              boxShadow: atual ? "inset 2px 0 0 #d5e3ec" : undefined,
                              color: atual ? "#fff" : "var(--mb-soft)",
                            }}
                            aria-current={atual ? "page" : undefined}
                          >
                            <span
                              className="grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[10px] font-semibold tabular-nums"
                              style={{
                                borderColor: feita ? "transparent" : "rgba(255,255,255,0.15)",
                                background: feita ? "linear-gradient(150deg,#ffffff,#9fb5c3)" : "transparent",
                                color: feita ? "#08090a" : "var(--mb-steel)",
                              }}
                            >
                              {feita ? <Check size={12} strokeWidth={3} /> : pad(ai + 1)}
                            </span>
                            <span className="min-w-0 flex-1 truncate">{a.titulo}</span>
                            {formatarDuracao(a.duracao_min) && <span className="shrink-0 text-[11px] text-[var(--mb-muted)]">{formatarDuracao(a.duracao_min)}</span>}
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </details>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
}
