import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Download, Link2, PlayCircle } from "lucide-react";
import { getMembroSession, getMembrosBase, loadMembroCatalogo } from "@/lib/membros/server";
import { membrosHref } from "@/lib/membros/host";
import { cursoProgress, flattenAulas, formatarDuracao, formatarTamanho, localizarAula, moduloProgress } from "@/lib/membros/progress";
import { resolveVideoEmbed } from "@/lib/membros/video";
import type { MembroMaterial } from "@/lib/membros/types";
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

/** Anel pequeno de progresso do módulo (trilha lateral). */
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
        />
      )}
    </svg>
  );
}

function descricaoMaterial(material: MembroMaterial) {
  if (material.tipo === "link") {
    try {
      return new URL(material.url ?? "").hostname.replace(/^www\./, "");
    } catch {
      return "Link externo";
    }
  }
  return [material.nome_arquivo, formatarTamanho(material.tamanho_bytes)].filter(Boolean).join(" · ") || "Arquivo";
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
    <div className="relative grid gap-8 pt-7 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10 lg:pt-9 xl:grid-cols-[minmax(0,1fr)_390px]">
      {/* Brilho cinza desfocado atrás do vídeo (a grade do fundo continua visível) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[38%] top-[-60px] -z-[1] h-[620px] w-[min(1100px,100vw)] -translate-x-1/2 rounded-full opacity-90 blur-[90px]"
        style={{ background: "radial-gradient(closest-side, rgba(176,184,193,0.20), rgba(124,135,142,0.10) 55%, transparent 100%)" }}
      />

      <div className="min-w-0">
        <nav className="mb-7 flex flex-wrap items-center gap-2 text-[13px] text-[var(--mb-steel)]">
          <Link href={href("/formacoes")} className="flex items-center gap-1 transition hover:text-white">
            <ChevronLeft size={15} /> Formações
          </Link>
          <span className="text-white/20">/</span>
          <Link href={href(`/?formacao=${curso.id}`)} className="truncate transition hover:text-white">
            {curso.titulo}
          </Link>
        </nav>

        <div className="mb-6 px-1">
          <p className="mb-eyebrow">
            Aula {posicao + 1} de {sequencia.length}
            {duracao ? ` · ${duracao}` : ""}
            {!aula.publicado ? " · Rascunho" : ""}
          </p>
          <h1 className="mb-display mt-2.5 text-[1.6rem] leading-[1.1] text-white sm:text-[2.05rem]">{aula.titulo}</h1>
        </div>

        <div className="mb-frame">
          <div className="relative overflow-hidden rounded-[24px]" style={{ aspectRatio: "16 / 9" }}>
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
        </div>

        <div className="px-1 sm:px-2">
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <MembrosConcluirAula aulaId={aula.id} concluida={concluidas.has(aula.id)} proximaAulaId={proxima?.id ?? null} preview={session.preview} compacto />
            <div className="ml-auto flex items-center gap-2.5">
              {anterior ? (
                <Link href={href(`/aula/${anterior.id}`)} className="mb-btn-ghost !px-3.5 !py-2.5">
                  <ChevronLeft size={15} /> Anterior
                </Link>
              ) : (
                <span className="mb-btn-ghost pointer-events-none !px-3.5 !py-2.5 opacity-40">
                  <ChevronLeft size={15} /> Anterior
                </span>
              )}
              {proxima ? (
                <Link href={href(`/aula/${proxima.id}`)} className="mb-btn-ghost !px-3.5 !py-2.5">
                  Próxima <ChevronRight size={15} />
                </Link>
              ) : (
                <span className="mb-btn-ghost pointer-events-none !px-3.5 !py-2.5 opacity-40">
                  Próxima <ChevronRight size={15} />
                </span>
              )}
            </div>
          </div>

          {aula.materiais.length > 0 && (
            <section className="mt-7 grid gap-3" aria-label="Materiais da aula">
              {aula.materiais.map((material) => (
                <a key={material.id} href={`/api/membros/aluno/material/${material.id}`} target="_blank" rel="noreferrer" className="mb-material group">
                  <span className="mb-material-halo" aria-hidden="true">
                    <span />
                  </span>
                  <span className="relative z-[2] flex w-full items-center gap-4 rounded-[18px] px-5 py-4 sm:px-6">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/[0.04] text-white">
                      {material.tipo === "link" ? <Link2 size={18} /> : <Download size={18} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-white">{material.titulo}</span>
                      <span className="mt-0.5 block truncate text-xs text-[var(--mb-steel)]">{descricaoMaterial(material)}</span>
                    </span>
                    <span className="hidden shrink-0 items-center gap-1.5 text-xs font-semibold text-[var(--mb-soft)] transition group-hover:text-white sm:flex">
                      {material.tipo === "link" ? (
                        <>
                          Abrir <ArrowUpRight size={14} />
                        </>
                      ) : (
                        <>
                          Baixar <Download size={14} />
                        </>
                      )}
                    </span>
                  </span>
                </a>
              ))}
            </section>
          )}

          {aula.descricao && (
            <section className="mt-10">
              <h2 className="mb-eyebrow mb-4">Sobre a aula</h2>
              <Descricao texto={aula.descricao} />
            </section>
          )}
        </div>
      </div>

      {/* ── Sua trilha ─────────────────────────────────────────── */}
      <aside className="lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-110px)] lg:self-start">
        <div className="mb-card flex max-h-full flex-col overflow-hidden" style={{ background: "rgba(14,16,18,0.72)" }}>
          <div className="px-6 pb-5 pt-6">
            <p className="mb-eyebrow !text-[10px]">Sua trilha</p>
            <p className="mt-2 text-[17px] font-semibold leading-snug text-white">{curso.titulo}</p>
            <p className="mt-3 text-xs text-[var(--mb-steel)]">
              {progresso.feitas} de {progresso.total} aulas concluídas ({progresso.pct}%)
            </p>
            <MembrosProgress pct={progresso.pct} className="mt-3" />
          </div>
          <div className="overflow-y-auto border-t border-white/[0.06]" style={{ scrollbarWidth: "thin" }}>
            {curso.modulos.map((item, mi) => {
              const p = moduloProgress(item, concluidas);
              return (
                <details key={item.id} open={item.id === modulo.id} className="group/mod border-b border-white/[0.06] last:border-b-0">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-6 py-4 transition hover:bg-white/[0.025] [&::-webkit-details-marker]:hidden">
                    <ModuloRing pct={p.pct} />
                    <span className="min-w-0 flex-1 text-[13.5px] font-semibold leading-snug text-white/90">
                      {pad(mi + 1)}. {item.titulo}
                    </span>
                    <span className="text-[11px] tabular-nums text-[var(--mb-steel)]">
                      {p.feitas}/{p.total}
                    </span>
                    <ChevronDown size={15} className="text-[var(--mb-steel)] transition group-open/mod:rotate-180" />
                  </summary>
                  <ol className="relative pb-3">
                    {/* linha vertical ligando as aulas */}
                    {item.aulas.length > 1 && <span aria-hidden="true" className="absolute bottom-7 left-[35px] top-5 w-px bg-white/10" />}
                    {item.aulas.map((a, ai) => {
                      const atual = a.id === aula.id;
                      const feita = concluidas.has(a.id);
                      return (
                        <li key={a.id}>
                          <Link
                            href={href(`/aula/${a.id}`)}
                            aria-current={atual ? "page" : undefined}
                            className="relative flex items-start gap-3.5 py-2.5 pl-[25px] pr-6 transition hover:bg-white/[0.025]"
                            style={{ background: atual ? "linear-gradient(90deg, rgba(255,255,255,0.06), transparent)" : undefined }}
                          >
                            <span
                              className="relative z-[1] mt-0.5 grid h-[21px] w-[21px] shrink-0 place-items-center rounded-full border"
                              style={{
                                borderColor: feita ? "rgba(110,231,183,0.55)" : atual ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.18)",
                                background: feita ? "linear-gradient(150deg,#4ade80,#10b981)" : "#0b0d0f",
                                color: "#ffffff",
                                boxShadow: feita ? "0 0 14px rgba(52,211,153,0.55), 0 0 4px rgba(52,211,153,0.6)" : atual ? "0 0 0 3px rgba(255,255,255,0.08)" : "none",
                              }}
                            >
                              {feita ? <Check size={12} strokeWidth={3} /> : atual ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className={`block text-[13px] leading-snug ${atual ? "font-medium text-white" : "text-[var(--mb-soft)]"}`}>
                                {pad(ai + 1)}. {a.titulo}
                              </span>
                              {formatarDuracao(a.duracao_min) && <span className="mt-0.5 block text-[11px] text-[var(--mb-muted)]">{formatarDuracao(a.duracao_min)}</span>}
                            </span>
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
