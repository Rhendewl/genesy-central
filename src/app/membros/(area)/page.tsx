import Link from "next/link";
import { ArrowUpRight, ChevronRight, Play, Sparkles } from "lucide-react";
import { getMembroSession, getMembrosBase, loadMembroCatalogo } from "@/lib/membros/server";
import { membrosHref } from "@/lib/membros/host";
import { cursoProgress, flattenAulas, formatarDuracao, localizarAula, proximaAula, semanaAtiva } from "@/lib/membros/progress";
import type { MembroAula, MembroCurso } from "@/lib/membros/types";
import { MembrosCursosCarousel, type CarouselCurso } from "@/components/membros/MembrosCursosCarousel";
import { MembrosProgress } from "@/components/membros/MembrosPoster";

const DIAS = ["S", "T", "Q", "Q", "S", "S", "D"];
const META_DIAS = 3;
const pad = (n: number) => String(n).padStart(2, "0");

function Ring({ pct }: { pct: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 108 108" className="h-[104px] w-[104px] -rotate-90">
      <defs>
        <linearGradient id="mb-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#b0c4d1" />
          <stop offset="100%" stopColor="#5f7d90" />
        </linearGradient>
      </defs>
      <circle cx="54" cy="54" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
      <circle cx="54" cy="54" r={r} fill="none" stroke="url(#mb-ring)" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
    </svg>
  );
}

export default async function MembrosInicioPage() {
  const session = (await getMembroSession())!;
  const base = getMembrosBase();
  const href = (path: string) => membrosHref(base, path);
  const catalogo = await loadMembroCatalogo(session);
  const { cursos, matriculados, concluidas, config } = catalogo;

  const liberados = cursos.filter((curso) => matriculados.has(curso.id));
  const primeiroNome = (session.aluno?.nome ?? "Administrador").split(/\s+/)[0];

  // Continue de onde parou
  let continuar: { curso: MembroCurso; aula: MembroAula } | null = null;
  const ultima = catalogo.ultimaAulaId ? localizarAula(liberados, catalogo.ultimaAulaId) : null;
  if (ultima) {
    const aula = concluidas.has(ultima.aula.id) ? proximaAula(flattenAulas(ultima.curso), concluidas) : ultima.aula;
    if (aula) continuar = { curso: ultima.curso, aula };
  }
  if (!continuar) {
    const curso = liberados.find((item) => flattenAulas(item).length && cursoProgress(item, concluidas).pct < 100) ?? liberados.find((item) => flattenAulas(item).length);
    const aula = curso ? proximaAula(flattenAulas(curso), concluidas) : null;
    if (curso && aula) continuar = { curso, aula };
  }
  const local = continuar ? localizarAula([continuar.curso], continuar.aula.id) : null;
  const moduloIndex = local ? continuar!.curso.modulos.findIndex((modulo) => modulo.id === local.modulo.id) : -1;
  const aulaIndex = local ? local.modulo.aulas.findIndex((aula) => aula.id === local.aula.id) : -1;
  const progressoCurso = continuar ? cursoProgress(continuar.curso, concluidas) : null;

  // Próximas aulas da formação em andamento (depois da atual, ainda não vistas)
  const proximas = continuar
    ? (() => {
        const lista = flattenAulas(continuar.curso);
        const inicio = lista.findIndex((aula) => aula.id === continuar!.aula.id);
        return lista.slice(inicio + 1).filter((aula) => !concluidas.has(aula.id)).slice(0, 4).map((aula) => {
          const pos = localizarAula([continuar!.curso], aula.id)!;
          return {
            aula,
            modulo: continuar!.curso.modulos.findIndex((m) => m.id === pos.modulo.id) + 1,
            numero: pos.modulo.aulas.findIndex((a) => a.id === aula.id) + 1,
          };
        });
      })()
    : [];

  // Números gerais
  const todasAulas = liberados.flatMap(flattenAulas);
  const feitas = todasAulas.filter((aula) => concluidas.has(aula.id)).length;
  const pctGeral = todasAulas.length ? Math.round((feitas / todasAulas.length) * 100) : 0;
  const semana = semanaAtiva(catalogo.datasConclusao);
  const diasAtivos = semana.filter(Boolean).length;
  const membroDesde = session.aluno?.created_at
    ? new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Fortaleza" }).format(new Date(session.aluno.created_at))
    : "—";

  const carousel: CarouselCurso[] = cursos.map((curso) => ({
    id: curso.id,
    titulo: curso.titulo,
    capa_url: curso.capa_url,
    pct: cursoProgress(curso, concluidas).pct,
    aulas: flattenAulas(curso).length,
    locked: !matriculados.has(curso.id),
    rascunho: !curso.publicado,
  }));

  return (
    <div className="space-y-6">
      {/* ── Hero ───────────────────────────────────────────────────── */}
      <section className="relative -mx-4 overflow-hidden sm:-mx-8 lg:-mx-12">
        {continuar?.curso.banner_url && (
          <div className="mb-hero-media pointer-events-none absolute inset-y-0 right-0 hidden w-[62%] md:block" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={continuar.curso.banner_url} alt="" className="h-full w-full object-cover object-center opacity-90" />
          </div>
        )}
        {!continuar?.curso.banner_url && (
          <div className="pointer-events-none absolute -right-24 top-1/2 hidden -translate-y-1/2 md:block" aria-hidden="true">
            <img src="/g-cinza.svg" alt="" className="h-[420px] w-[420px] opacity-[0.06]" />
          </div>
        )}
        <div className="relative px-4 pb-14 pt-14 sm:px-8 sm:pt-20 lg:px-12 lg:pb-20 lg:pt-24">
          <div className="mb-rise max-w-[560px]">
            <p className="text-[1.35rem] text-[var(--mb-steel)]">
              Bom te ver, <span className="text-white">{primeiroNome}.</span>
            </p>

            {continuar ? (
              <>
                <p className="mb-eyebrow mt-8 flex items-center gap-3">
                  <span className="h-px w-7 bg-[var(--mb-steel)]" /> Continue de onde parou
                </p>
                <h1 className="mb-display mt-5 text-[2.9rem] leading-[0.98] text-white sm:text-[4.1rem]">{continuar.curso.titulo}</h1>
                <p className="mt-8 text-xs font-medium text-[var(--mb-steel)]">
                  Módulo {pad(moduloIndex + 1)} · Aula {pad(aulaIndex + 1)}
                </p>
                <p className="mt-1.5 text-[1.3rem] font-medium leading-snug text-white">{continuar.aula.titulo}</p>
                <MembrosProgress pct={progressoCurso?.pct ?? 0} className="mt-6 max-w-[400px]" />
                <div className="mt-2.5 flex max-w-[400px] justify-between text-xs text-[var(--mb-steel)]">
                  <span>{progressoCurso?.feitas ? "Em andamento" : "Do início"}</span>
                  <span>{formatarDuracao(continuar.aula.duracao_min) ?? ""}</span>
                </div>
                <div className="mt-9 flex flex-wrap items-center gap-6">
                  <Link href={href(`/aula/${continuar.aula.id}`)} className="mb-btn-primary">
                    <Play size={16} fill="currentColor" /> Continuar aprendendo
                  </Link>
                  <div className="border-l border-white/12 pl-6 text-sm leading-6">
                    <p className="text-white">{progressoCurso?.feitas ?? 0} de {progressoCurso?.total ?? 0} aulas</p>
                    <p className="text-[var(--mb-steel)]">{progressoCurso?.pct ?? 0}% da formação</p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <h1 className="mb-display mt-6 text-[2.9rem] leading-[0.98] text-white sm:text-[4rem]">Sua jornada começa aqui.</h1>
                <p className="mt-5 max-w-md text-[var(--mb-soft)]">
                  {liberados.length
                    ? "As aulas das suas formações vão aparecer aqui assim que forem publicadas."
                    : "Assim que uma formação for liberada para você, ela aparece aqui."}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ── Formações + painel lateral ─────────────────────────────── */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-6">
          <MembrosCursosCarousel cursos={carousel} linkSuporte={config.link_suporte ?? config.link_comunidade} />

          {proximas.length > 0 && continuar && (
            <section className="mb-card p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-3">
                <h2 className="text-[15px] font-semibold text-white">Próximas aulas</h2>
                <span className="truncate text-xs text-[var(--mb-steel)]">{continuar.curso.titulo}</span>
              </div>
              <ol className="grid gap-1">
                {proximas.map(({ aula, modulo, numero }) => (
                  <li key={aula.id}>
                    <Link href={href(`/aula/${aula.id}`)} className="group flex items-center gap-4 rounded-2xl px-3 py-3 transition hover:bg-white/[0.04]">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-[11px] font-semibold tabular-nums text-[var(--mb-soft)]">
                        {pad(numero)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-white">{aula.titulo}</span>
                        <span className="block text-xs text-[var(--mb-steel)]">
                          Módulo {pad(modulo)}
                          {formatarDuracao(aula.duracao_min) ? ` · ${formatarDuracao(aula.duracao_min)}` : ""}
                        </span>
                      </span>
                      <ChevronRight size={16} className="text-[var(--mb-steel)] transition group-hover:translate-x-0.5 group-hover:text-white" />
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="mb-card mb-card-glow p-6">
            <div className="flex items-center justify-between">
              <img src="/genesy-logo.svg" alt="Genesy" className="h-[15px] w-auto opacity-90" />
              <span className="mb-eyebrow flex items-center gap-1.5 !text-[10px]"><Sparkles size={11} /> Progresso</span>
            </div>
            <div className="mt-6 flex items-center gap-6">
              <div className="relative grid place-items-center">
                <Ring pct={pctGeral} />
                <div className="absolute text-center">
                  <p className="mb-display text-[1.9rem] leading-none text-white">{pctGeral}%</p>
                </div>
              </div>
              <div>
                <p className="mb-display text-[2.6rem] leading-none text-white">
                  {feitas}
                  <span className="ml-1 text-base text-[var(--mb-steel)]">/ {todasAulas.length} aulas</span>
                </p>
                <p className="mt-2 text-xs text-[var(--mb-soft)]">
                  {todasAulas.length === 0
                    ? "Nenhuma aula liberada ainda"
                    : feitas === todasAulas.length
                      ? "Tudo concluído. Excelente!"
                      : `Faltam ${todasAulas.length - feitas} aulas nas suas formações`}
                </p>
              </div>
            </div>
            <div className="mt-7 grid grid-cols-[1fr_auto_auto] items-end gap-5 border-t border-white/10 pt-5">
              <p className="truncate text-sm font-medium uppercase tracking-[0.16em] text-white sm:tracking-[0.28em]">{primeiroNome}</p>
              <div>
                <p className="mb-eyebrow !text-[9px]">Membro desde</p>
                <p className="mt-1 text-xs text-white">{membroDesde}</p>
              </div>
              <div>
                <p className="mb-eyebrow !text-[9px]">Formações</p>
                <p className="mt-1 text-xs text-white">{liberados.length}</p>
              </div>
            </div>
          </section>

          <section className="mb-card p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-white">Sua semana</h2>
              <span className="text-xs text-[var(--mb-steel)]">
                <span className="text-white">{Math.min(diasAtivos, 7)}</span> de {META_DIAS} dias
              </span>
            </div>
            <div className="mt-5 grid grid-cols-7 gap-2">
              {semana.map((ativo, index) => (
                <div key={index} className="flex flex-col items-center gap-2">
                  <span
                    className="h-9 w-full rounded-lg border transition"
                    style={{
                      borderColor: ativo ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.08)",
                      background: ativo ? "linear-gradient(160deg,#f2f4f5,#8fa6b4)" : "rgba(255,255,255,0.025)",
                      boxShadow: ativo ? "0 0 18px rgba(176,196,209,0.35)" : "none",
                    }}
                  />
                  <span className="text-[10px] font-semibold text-[var(--mb-steel)]">{DIAS[index]}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-[var(--mb-muted)]">Meta: concluir aulas em {META_DIAS} dias da semana.</p>
          </section>

          {config.link_comunidade && (
            <section className="mb-card p-6">
              <h2 className="text-[15px] font-semibold text-white">Comunidade</h2>
              <p className="mb-display mt-5 text-[1.6rem] leading-tight text-white">Grupo dos alunos</p>
              <p className="mt-2 text-sm text-[var(--mb-soft)]">Tire dúvidas e mostre o que você está criando.</p>
              <a href={config.link_comunidade} target="_blank" rel="noreferrer" className="mb-btn-ghost mt-6 w-full !py-3">
                Abrir grupo <ArrowUpRight size={15} />
              </a>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
