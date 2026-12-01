import Link from "next/link";
import { ArrowUpRight, ChevronRight, Play, Sparkles } from "lucide-react";
import { getMembroSession, getMembrosBase, loadMembroCatalogo } from "@/lib/membros/server";
import { membrosHref } from "@/lib/membros/host";
import { cursoProgress, flattenAulas, formatarDuracao, localizarAula, moduloProgress, proximaAula, semanaAtiva } from "@/lib/membros/progress";
import type { MembroAula, MembroCurso } from "@/lib/membros/types";
import { MembrosFormacoesFaixa, type FaixaCurso } from "@/components/membros/MembrosFormacoesFaixa";
import { MembrosModulosCarousel } from "@/components/membros/MembrosModulosCarousel";
import { MembrosProgress } from "@/components/membros/MembrosPoster";
import { MembrosSpotlight } from "@/components/membros/MembrosSpotlight";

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

export default async function MembrosInicioPage({ searchParams }: { searchParams: { formacao?: string } }) {
  const session = (await getMembroSession())!;
  const base = getMembrosBase();
  const href = (path: string) => membrosHref(base, path);
  const catalogo = await loadMembroCatalogo(session);
  const { cursos, matriculados, concluidas, config } = catalogo;
  const linkSuporte = config.link_suporte ?? config.link_comunidade;

  const liberados = cursos.filter((curso) => matriculados.has(curso.id));
  const primeiroNome = (session.aluno?.nome ?? "Administrador").split(/\s+/)[0];
  const ultima = catalogo.ultimaAulaId ? localizarAula(liberados, catalogo.ultimaAulaId) : null;

  // Formação em foco: a escolhida na faixa, a da última aula aberta ou a
  // primeira ainda em andamento.
  const selecionada: MembroCurso | null =
    liberados.find((curso) => curso.id === searchParams.formacao) ??
    ultima?.curso ??
    liberados.find((curso) => flattenAulas(curso).length && cursoProgress(curso, concluidas).pct < 100) ??
    liberados[0] ??
    null;

  // Continue de onde parou (dentro da formação em foco)
  let aulaAtual: MembroAula | null = null;
  if (selecionada) {
    aulaAtual =
      ultima && ultima.curso.id === selecionada.id && !concluidas.has(ultima.aula.id)
        ? ultima.aula
        : proximaAula(flattenAulas(selecionada), concluidas);
  }
  const local = selecionada && aulaAtual ? localizarAula([selecionada], aulaAtual.id) : null;
  const moduloIndex = local ? selecionada!.modulos.findIndex((modulo) => modulo.id === local.modulo.id) : -1;
  const aulaIndex = local ? local.modulo.aulas.findIndex((aula) => aula.id === local.aula.id) : -1;
  const progressoCurso = selecionada ? cursoProgress(selecionada, concluidas) : null;

  // Próximas aulas da formação em foco
  const proximas =
    selecionada && aulaAtual
      ? (() => {
          const lista = flattenAulas(selecionada);
          const inicio = lista.findIndex((aula) => aula.id === aulaAtual!.id);
          return lista
            .slice(inicio + 1)
            .filter((aula) => !concluidas.has(aula.id))
            .slice(0, 4)
            .map((aula) => {
              const pos = localizarAula([selecionada], aula.id)!;
              return {
                aula,
                modulo: selecionada.modulos.findIndex((m) => m.id === pos.modulo.id) + 1,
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

  const faixa: FaixaCurso[] = cursos.map((curso) => {
    const p = cursoProgress(curso, concluidas);
    return {
      id: curso.id,
      titulo: curso.titulo,
      capa_url: curso.capa_url,
      pct: p.pct,
      feitas: p.feitas,
      total: p.total,
      locked: !matriculados.has(curso.id),
      rascunho: !curso.publicado,
    };
  });

  return (
    <div>
      <MembrosFormacoesFaixa cursos={faixa} selecionado={selecionada?.id ?? null} linkSuporte={linkSuporte} />

      {/* ── Hero ───────────────────────────────────────────────────── */}
      <section className="relative -mx-5 overflow-hidden sm:-mx-10 lg:-mx-16">
        {selecionada?.banner_url ? (
          <div className="mb-hero-media pointer-events-none absolute inset-y-0 right-0 hidden w-[60%] md:block" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={selecionada.banner_url} alt="" className="h-full w-full object-cover object-center opacity-90" />
          </div>
        ) : (
          <div className="pointer-events-none absolute right-[4%] top-1/2 hidden -translate-y-1/2 md:block" aria-hidden="true">
            <img src="/g-cinza.svg" alt="" className="h-[380px] w-[380px] opacity-[0.06]" />
          </div>
        )}
        <div className="relative px-5 pb-16 pt-14 sm:px-10 sm:pt-20 lg:px-16 lg:pb-24 lg:pt-24">
          <div className="mb-rise max-w-[600px]">
            <p className="text-[1.35rem] text-[var(--mb-steel)]">
              Bom te ver, <span className="text-white">{primeiroNome}.</span>
            </p>

            {selecionada && aulaAtual ? (
              <>
                <p className="mb-eyebrow mt-9 flex items-center gap-3">
                  <span className="h-px w-7 bg-[var(--mb-steel)]" /> Continue de onde parou
                </p>
                <h1 className="mb-display mt-5 text-[2.9rem] leading-[0.98] text-white sm:text-[4.1rem]">{selecionada.titulo}</h1>
                <p className="mt-9 text-xs font-medium text-[var(--mb-steel)]">
                  Módulo {pad(moduloIndex + 1)} · Aula {pad(aulaIndex + 1)}
                </p>
                <p className="mt-1.5 text-[1.3rem] font-medium leading-snug text-white">{aulaAtual.titulo}</p>
                <MembrosProgress pct={progressoCurso?.pct ?? 0} className="mt-6 max-w-[420px]" />
                <div className="mt-2.5 flex max-w-[420px] justify-between text-xs text-[var(--mb-steel)]">
                  <span>{progressoCurso?.feitas ? "Em andamento" : "Do início"}</span>
                  <span>{formatarDuracao(aulaAtual.duracao_min) ?? ""}</span>
                </div>
                <div className="mt-10 flex flex-wrap items-center gap-7">
                  <Link href={href(`/aula/${aulaAtual.id}`)} className="mb-btn-primary mb-btn-shine">
                    <Play size={16} fill="currentColor" /> Continuar aprendendo
                  </Link>
                  <div className="border-l border-white/12 pl-7 text-sm leading-6">
                    <p className="text-white">
                      {progressoCurso?.feitas ?? 0} de {progressoCurso?.total ?? 0} aulas
                    </p>
                    <p className="text-[var(--mb-steel)]">{progressoCurso?.pct ?? 0}% da formação</p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <h1 className="mb-display mt-6 text-[2.9rem] leading-[0.98] text-white sm:text-[4rem]">Sua jornada começa aqui.</h1>
                <p className="mt-5 max-w-md text-[var(--mb-soft)]">
                  {liberados.length
                    ? "As aulas desta formação vão aparecer aqui assim que forem publicadas."
                    : "Assim que uma formação for liberada para você, ela aparece aqui."}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ── Módulos + painel lateral ───────────────────────────────── */}
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-7">
          {selecionada && (
            <MembrosModulosCarousel
              cursoId={selecionada.id}
              cursoTitulo={selecionada.titulo}
              modulos={selecionada.modulos.map((modulo) => {
                const p = moduloProgress(modulo, concluidas);
                return { id: modulo.id, titulo: modulo.titulo, capa_url: modulo.capa_url, pct: p.pct, total: p.total, rascunho: !modulo.publicado };
              })}
            />
          )}

          {proximas.length > 0 && (
            <section className="mb-card p-7 sm:p-8">
              <p className="mb-eyebrow !text-[10px]">Próximas aulas</p>
              <h2 className="mt-1.5 text-[17px] font-semibold text-white">Na sequência</h2>
              <ol className="mt-5 grid gap-1">
                {proximas.map(({ aula, modulo, numero }) => (
                  <li key={aula.id}>
                    <Link href={href(`/aula/${aula.id}`)} className="group -mx-3 flex items-center gap-4 rounded-2xl px-3 py-3 transition hover:bg-white/[0.04]">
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

        <aside className="space-y-7">
          <MembrosSpotlight className="mb-card mb-card-glow p-7">
            <div className="flex items-center justify-between">
              <img src="/genesy-logo.svg" alt="Genesy" className="h-[15px] w-auto opacity-90" />
              <span className="mb-eyebrow flex items-center gap-1.5 !text-[10px]">
                <Sparkles size={11} /> Progresso
              </span>
            </div>
            <div className="mt-7 flex items-center gap-6">
              <div className="relative grid place-items-center">
                <Ring pct={pctGeral} />
                <p className="mb-display absolute text-[1.9rem] leading-none text-white">{pctGeral}%</p>
              </div>
              <div>
                <p className="mb-display text-[2.6rem] leading-none text-white">
                  {feitas}
                  <span className="ml-1 text-base text-[var(--mb-steel)]">/ {todasAulas.length} aulas</span>
                </p>
                <p className="mt-2 text-xs leading-5 text-[var(--mb-soft)]">
                  {todasAulas.length === 0
                    ? "Nenhuma aula liberada ainda"
                    : feitas === todasAulas.length
                      ? "Tudo concluído. Excelente!"
                      : `Faltam ${todasAulas.length - feitas} aulas nas suas formações`}
                </p>
              </div>
            </div>
            <div className="mt-8 grid grid-cols-[1fr_auto_auto] items-end gap-5 border-t border-white/10 pt-6">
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
          </MembrosSpotlight>

          <section className="mb-card p-7">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-white">Sua semana</h2>
              <span className="text-xs text-[var(--mb-steel)]">
                <span className="text-white">{diasAtivos}</span> de {META_DIAS} dias
              </span>
            </div>
            <div className="mt-6 grid grid-cols-7 gap-2">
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
            <p className="mt-5 text-xs text-[var(--mb-muted)]">Meta: concluir aulas em {META_DIAS} dias da semana.</p>
          </section>

          {config.link_comunidade && (
            <section className="mb-card p-7">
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
