import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowUpRight, ChevronLeft, ChevronRight, Download, Link2 } from "lucide-react";
import { getMembroSession, getMembrosBase, loadMembroCatalogo } from "@/lib/membros/server";
import { membrosHref } from "@/lib/membros/host";
import { cursoProgress, flattenAulas, formatarDuracao, formatarTamanho, localizarAula, moduloProgress } from "@/lib/membros/progress";
import { resolveVideoEmbed } from "@/lib/membros/video";
import type { MembroMaterial } from "@/lib/membros/types";
import { MembrosAulaPlayer } from "@/components/membros/MembrosAulaPlayer";
import { MembrosTrilha, type TrilhaModulo } from "@/components/membros/MembrosTrilha";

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
  const embed = resolveVideoEmbed(aula.video_url);
  const progresso = cursoProgress(curso, concluidas);
  const duracao = formatarDuracao(aula.duracao_min);

  const trilha: TrilhaModulo[] = curso.modulos.map((item) => {
    const p = moduloProgress(item, concluidas);
    return {
      id: item.id,
      titulo: item.titulo,
      pct: p.pct,
      feitas: p.feitas,
      total: p.total,
      aulas: item.aulas.map((a) => ({ id: a.id, titulo: a.titulo, duracao: formatarDuracao(a.duracao_min), feita: concluidas.has(a.id) })),
    };
  });

  const navegacao = (
    <>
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
    </>
  );

  return (
    <div key={aula.id} className="relative grid gap-8 pt-7 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10 lg:pt-9 xl:grid-cols-[minmax(0,1fr)_390px]">
      {/* Brilho cinza desfocado atrás do vídeo (a grade do fundo continua visível) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[38%] top-[-60px] -z-[1] h-[620px] w-[min(1100px,100vw)] -translate-x-1/2 rounded-full opacity-90 blur-[90px]"
        style={{ background: "radial-gradient(closest-side, rgba(176,184,193,0.20), rgba(124,135,142,0.10) 55%, transparent 100%)" }}
      />

      <div className="min-w-0">
        <nav className="mb-enter mb-enter-1 mb-7 flex flex-wrap items-center gap-2 text-[13px] text-[var(--mb-steel)]">
          <Link href={href("/formacoes")} className="flex items-center gap-1 transition hover:text-white">
            <ChevronLeft size={15} /> Formações
          </Link>
          <span className="text-white/20">/</span>
          <Link href={href(`/?formacao=${curso.id}`)} className="truncate transition hover:text-white">
            {curso.titulo}
          </Link>
        </nav>

        <div className="mb-enter mb-enter-1 mb-6 px-1">
          <p className="mb-eyebrow">
            Módulo {pad(moduloIndex + 1)} · Aula {posicao + 1} de {sequencia.length}
            {duracao ? ` · ${duracao}` : ""}
            {!aula.publicado ? " · Rascunho" : ""}
          </p>
          <h1 className="mb-display mt-2.5 text-[1.6rem] leading-[1.1] text-white sm:text-[2.05rem]">{aula.titulo}</h1>
        </div>

        <MembrosAulaPlayer
          aulaId={aula.id}
          titulo={aula.titulo}
          embedUrl={embed?.embedUrl ?? null}
          provider={embed?.provider ?? null}
          duracaoMin={aula.duracao_min}
          concluida={concluidas.has(aula.id)}
          preview={session.preview}
          proximaAulaId={proxima?.id ?? null}
          navegacao={navegacao}
        />

        <div className="px-1 sm:px-2">
          {aula.materiais.length > 0 && (
            <section className="mb-enter mb-enter-4 mt-7 grid gap-3" aria-label="Materiais da aula">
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
            <section className="mb-enter mb-enter-5 mt-10">
              <h2 className="mb-eyebrow mb-4">Sobre a aula</h2>
              <Descricao texto={aula.descricao} />
            </section>
          )}
        </div>
      </div>

      {/* ── Sua trilha ─────────────────────────────────────────── */}
      <aside className="mb-enter-side lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-110px)] lg:self-start">
        <MembrosTrilha cursoTitulo={curso.titulo} progresso={progresso} modulos={trilha} aulaAtualId={aula.id} moduloAtualId={modulo.id} />
      </aside>
    </div>
  );
}
