"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Eye,
  FileText,
  GraduationCap,
  ImageIcon,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/Switch";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { resolveVideoEmbed, VIDEO_PROVIDER_LABELS } from "@/lib/membros/video";
import { flattenAulas, formatarDuracao } from "@/lib/membros/progress";
import type { MembroAluno, MembroAula, MembroCurso, MembroModulo } from "@/lib/membros/types";
import type { MembroRecurso } from "@/lib/membros/admin-resources";
import { adminApi, Field, ImageUpload, inputClass, StatusChip, textareaClass } from "./shared";
import { AulaModal } from "./AulaModal";
import { ModuloModal } from "./ModuloModal";
import { useConteudoAdmin } from "./useConteudo";

const pad = (n: number) => String(n).padStart(2, "0");

type Aba = "conteudo" | "info" | "alunos";
type Excluir = { recurso: MembroRecurso; id: string; titulo: string; aviso: string } | null;

function IconButton({ label, onClick, children, disabled, danger }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`grid h-8 w-8 place-items-center rounded-lg text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] disabled:pointer-events-none disabled:opacity-30 ${danger ? "hover:text-rose-400" : "hover:text-[var(--text-title)]"}`}
    >
      {children}
    </button>
  );
}

async function reordenar(recurso: MembroRecurso, ids: string[], index: number, direcao: -1 | 1) {
  const alvo = index + direcao;
  if (alvo < 0 || alvo >= ids.length) return false;
  const nova = [...ids];
  [nova[index], nova[alvo]] = [nova[alvo], nova[index]];
  await adminApi("/ordem", "POST", { recurso, ids: nova });
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// Módulos e aulas
// ─────────────────────────────────────────────────────────────────────────────
function ModulosAulas({ curso, onChanged, onExcluir }: { curso: MembroCurso; onChanged: () => void; onExcluir: (item: Excluir) => void }) {
  const [moduloModal, setModuloModal] = useState<{ open: boolean; modulo: MembroModulo | null }>({ open: false, modulo: null });
  const [aulaModal, setAulaModal] = useState<{ open: boolean; moduloId: string | null; aulaId: string | null }>({ open: false, moduloId: null, aulaId: null });
  const aulaAtual: MembroAula | null = aulaModal.aulaId ? flattenAulas(curso).find((aula) => aula.id === aulaModal.aulaId) ?? null : null;

  async function mover(recurso: MembroRecurso, ids: string[], index: number, direcao: -1 | 1) {
    try {
      if (await reordenar(recurso, ids, index, direcao)) onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível reordenar");
    }
  }

  async function alternarPublicacao(recurso: MembroRecurso, id: string, valor: boolean) {
    try {
      await adminApi(`/${recurso}/${id}`, "PATCH", { publicado: valor });
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar");
    }
  }

  const moduloIds = curso.modulos.map((item) => item.id);

  return (
    <div className="grid gap-4">
      {curso.modulos.length === 0 && (
        <div className="lc-card flex flex-col items-center gap-2 p-12 text-center">
          <Layers size={24} className="text-[var(--muted-foreground)]" />
          <p className="text-sm font-medium text-[var(--text-title)]">Comece pelo primeiro módulo</p>
          <p className="max-w-sm text-xs text-[var(--muted-foreground)]">Módulos agrupam as aulas (ex.: “Configurando seu motor”). Depois de criar, adicione as aulas dentro dele.</p>
          <Button size="sm" className="mt-3" icon={<Plus />} onClick={() => setModuloModal({ open: true, modulo: null })}>Criar módulo</Button>
        </div>
      )}

      {curso.modulos.map((modulo, mi) => {
        const aulaIds = modulo.aulas.map((item) => item.id);
        return (
          <article key={modulo.id} className="lc-card overflow-hidden !p-0">
            <header className="flex items-center gap-4 border-b border-[var(--border)] px-5 py-4">
              <div className="h-[60px] w-10 shrink-0 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--hover)]">
                {modulo.capa_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={modulo.capa_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full place-items-center text-[var(--muted-foreground)]"><ImageIcon size={13} /></div>
                )}
              </div>
              <button type="button" onClick={() => setModuloModal({ open: true, modulo })} className="min-w-0 flex-1 text-left">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">Módulo {pad(mi + 1)}</p>
                <p className="truncate text-[15px] font-semibold text-[var(--text-title)] hover:underline">{modulo.titulo}</p>
                <p className="text-[11px] text-[var(--muted-foreground)]">{modulo.aulas.length} {modulo.aulas.length === 1 ? "aula" : "aulas"}</p>
              </button>
              <div className="hidden items-center gap-2 text-xs text-[var(--muted-foreground)] sm:flex">
                <Switch checked={modulo.publicado} onChange={(valor) => void alternarPublicacao("modulos", modulo.id, valor)} label="Módulo publicado" />
                <span className="w-16">{modulo.publicado ? "Publicado" : "Rascunho"}</span>
              </div>
              <div className="flex items-center border-l border-[var(--border)] pl-2">
                <IconButton label="Subir módulo" disabled={mi === 0} onClick={() => void mover("modulos", moduloIds, mi, -1)}><ArrowUp size={15} /></IconButton>
                <IconButton label="Descer módulo" disabled={mi === curso.modulos.length - 1} onClick={() => void mover("modulos", moduloIds, mi, 1)}><ArrowDown size={15} /></IconButton>
                <IconButton label="Editar módulo" onClick={() => setModuloModal({ open: true, modulo })}><Pencil size={15} /></IconButton>
                <IconButton danger label="Excluir módulo" onClick={() => onExcluir({ recurso: "modulos", id: modulo.id, titulo: modulo.titulo, aviso: "As aulas e materiais deste módulo serão apagados." })}>
                  <Trash2 size={15} />
                </IconButton>
              </div>
            </header>

            <ol>
              {modulo.aulas.map((aula, ai) => {
                const embed = resolveVideoEmbed(aula.video_url);
                return (
                  <li
                    key={aula.id}
                    onClick={() => setAulaModal({ open: true, moduloId: modulo.id, aulaId: aula.id })}
                    className="group grid cursor-pointer grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-4 border-b border-[var(--border)] px-5 py-3 transition last:border-b-0 hover:bg-[var(--hover)]"
                  >
                    <span className="text-xs tabular-nums text-[var(--muted-foreground)]">{pad(ai + 1)}</span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm text-[var(--text-title)]">{aula.titulo}</span>
                        {!aula.publicado && <span className="shrink-0 rounded-full border border-amber-500/30 px-1.5 text-[9px] font-semibold uppercase tracking-wider text-amber-500">Rascunho</span>}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--muted-foreground)]">
                        <span className="flex items-center gap-1">
                          {embed ? <Video size={11} /> : <VideoOff size={11} className="text-amber-500" />}
                          {embed ? VIDEO_PROVIDER_LABELS[embed.provider] : "Sem vídeo"}
                        </span>
                        {formatarDuracao(aula.duracao_min) && <span>{formatarDuracao(aula.duracao_min)}</span>}
                        <span className="flex items-center gap-1"><FileText size={11} /> {aula.materiais.length} {aula.materiais.length === 1 ? "material" : "materiais"}</span>
                      </span>
                    </span>
                    <span className="flex items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                      <IconButton label="Subir aula" disabled={ai === 0} onClick={() => void mover("aulas", aulaIds, ai, -1)}><ArrowUp size={14} /></IconButton>
                      <IconButton label="Descer aula" disabled={ai === modulo.aulas.length - 1} onClick={() => void mover("aulas", aulaIds, ai, 1)}><ArrowDown size={14} /></IconButton>
                      <IconButton danger label="Excluir aula" onClick={() => onExcluir({ recurso: "aulas", id: aula.id, titulo: aula.titulo, aviso: "Os materiais e o progresso desta aula serão apagados." })}>
                        <Trash2 size={14} />
                      </IconButton>
                    </span>
                  </li>
                );
              })}
            </ol>
            <button
              type="button"
              onClick={() => setAulaModal({ open: true, moduloId: modulo.id, aulaId: null })}
              className="flex w-full items-center gap-2 border-t border-[var(--border)] px-5 py-3.5 text-xs font-semibold text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)]"
            >
              <Plus size={14} /> Adicionar aula em “{modulo.titulo}”
            </button>
          </article>
        );
      })}

      {curso.modulos.length > 0 && (
        <button
          type="button"
          onClick={() => setModuloModal({ open: true, modulo: null })}
          className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border)] px-5 py-5 text-sm text-[var(--muted-foreground)] transition hover:border-[var(--text-title)] hover:text-[var(--text-title)]"
        >
          <Plus size={16} /> Novo módulo
        </button>
      )}

      <ModuloModal
        open={moduloModal.open}
        cursoId={curso.id}
        modulo={moduloModal.modulo}
        numero={moduloModal.modulo ? curso.modulos.findIndex((m) => m.id === moduloModal.modulo!.id) + 1 : curso.modulos.length + 1} onClose={() => setModuloModal({ open: false, modulo: null })} onChanged={onChanged} />
      <AulaModal
        open={aulaModal.open}
        moduloId={aulaModal.moduloId}
        aula={aulaAtual}
        onClose={() => setAulaModal({ open: false, moduloId: null, aulaId: null })}
        onChanged={onChanged}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Informações (dados + imagens)
// ─────────────────────────────────────────────────────────────────────────────
function Informacoes({ curso, onChanged, onExcluir }: { curso: MembroCurso; onChanged: () => void; onExcluir: (item: Excluir) => void }) {
  const [titulo, setTitulo] = useState(curso.titulo);
  const [descricao, setDescricao] = useState(curso.descricao ?? "");
  const [capa, setCapa] = useState(curso.capa_url);
  const [banner, setBanner] = useState(curso.banner_url);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setTitulo(curso.titulo);
    setDescricao(curso.descricao ?? "");
    setCapa(curso.capa_url);
    setBanner(curso.banner_url);
  }, [curso.id, curso.titulo, curso.descricao, curso.capa_url, curso.banner_url]);

  const alterado = titulo !== curso.titulo || descricao !== (curso.descricao ?? "") || capa !== curso.capa_url || banner !== curso.banner_url;

  async function salvar() {
    if (!titulo.trim()) {
      toast.error("Dê um nome para a formação.");
      return;
    }
    setSalvando(true);
    try {
      await adminApi(`/cursos/${curso.id}`, "PATCH", { titulo, descricao, capa_url: capa, banner_url: banner });
      toast.success("Formação salva");
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="lc-card grid content-start gap-4 p-6">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-title)]">Dados</h3>
            <p className="text-xs text-[var(--muted-foreground)]">Nome e resumo que o aluno vê.</p>
          </div>
          <Field label="Nome da formação">
            <input className={inputClass} value={titulo} onChange={(event) => setTitulo(event.target.value)} />
          </Field>
          <Field label="Descrição">
            <textarea className={textareaClass} value={descricao} onChange={(event) => setDescricao(event.target.value)} rows={7} placeholder="Para quem é, o que a pessoa vai conseguir fazer ao final…" />
          </Field>
        </section>

        <section className="lc-card grid content-start gap-4 p-6">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-title)]">Imagens</h3>
            <p className="text-xs text-[var(--muted-foreground)]">A capa aparece na faixa de formações; o banner, no topo do início quando o aluno está nesta formação.</p>
          </div>
          <div className="grid grid-cols-[140px_minmax(0,1fr)] items-start gap-4">
            <ImageUpload label="Capa" value={capa} onChange={setCapa} hint="2:3 · 1000×1500" />
            <ImageUpload label="Banner do início" value={banner} onChange={setBanner} aspect="16 / 9" hint="16:9 · 1920×1080, assunto à direita" />
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="danger"
          size="sm"
          icon={<Trash2 />}
          onClick={() => onExcluir({ recurso: "cursos", id: curso.id, titulo: curso.titulo, aviso: "Todos os módulos, aulas, materiais e o progresso dos alunos nesta formação serão apagados." })}
        >
          Excluir formação
        </Button>
        <span className="ml-auto text-xs text-[var(--muted-foreground)]">{alterado ? "Alterações não salvas" : "Tudo salvo"}</span>
        <Button size="sm" loading={salvando} disabled={!alterado} onClick={() => void salvar()}>
          Salvar alterações
        </Button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Alunos da formação
// ─────────────────────────────────────────────────────────────────────────────
type AlunoLinha = MembroAluno & { cursos: string[]; progresso_por_curso?: Record<string, number> };

function AlunosDaFormacao({ curso, onChanged }: { curso: MembroCurso; onChanged: () => void }) {
  const [alunos, setAlunos] = useState<AlunoLinha[] | null>(null);
  const [liberar, setLiberar] = useState("");
  const [salvando, setSalvando] = useState(false);
  const total = flattenAulas(curso).length;

  async function carregar() {
    try {
      const { alunos: lista } = await adminApi<{ alunos: AlunoLinha[] }>("/alunos");
      setAlunos(lista);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível carregar os alunos");
      setAlunos([]);
    }
  }

  useEffect(() => {
    void carregar();
  }, []);

  const matriculados = (alunos ?? []).filter((aluno) => aluno.cursos.includes(curso.id));
  const disponiveis = (alunos ?? []).filter((aluno) => !aluno.cursos.includes(curso.id));

  async function alterarAcesso(aluno: AlunoLinha, liberarAcesso: boolean) {
    setSalvando(true);
    try {
      const cursos = liberarAcesso ? [...aluno.cursos, curso.id] : aluno.cursos.filter((id) => id !== curso.id);
      await adminApi(`/alunos/${aluno.id}`, "PATCH", { cursos });
      toast.success(liberarAcesso ? `${aluno.nome} agora tem acesso` : `Acesso de ${aluno.nome} removido`);
      setLiberar("");
      await carregar();
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar o acesso");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="grid gap-5">
      <section className="lc-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-[var(--text-title)]">Liberar acesso</h3>
          <p className="text-xs text-[var(--muted-foreground)]">Escolha um aluno já cadastrado. Para criar um novo acesso, use a aba Alunos da área de membros.</p>
        </div>
        <select className={`${inputClass} sm:w-72`} value={liberar} onChange={(event) => setLiberar(event.target.value)} disabled={!disponiveis.length}>
          <option value="">{disponiveis.length ? "Selecionar aluno…" : "Todos os alunos já têm acesso"}</option>
          {disponiveis.map((aluno) => (
            <option key={aluno.id} value={aluno.id}>{aluno.nome} · {aluno.email}</option>
          ))}
        </select>
        <Button
          size="sm"
          icon={<UserPlus />}
          disabled={!liberar}
          loading={salvando}
          onClick={() => {
            const aluno = disponiveis.find((item) => item.id === liberar);
            if (aluno) void alterarAcesso(aluno, true);
          }}
        >
          Liberar
        </Button>
      </section>

      <section className="lc-card overflow-hidden !p-0">
        {alunos === null ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-[var(--muted-foreground)]"><Loader2 size={16} className="animate-spin" /> Carregando</div>
        ) : matriculados.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-12 text-center">
            <Users size={22} className="text-[var(--muted-foreground)]" />
            <p className="text-sm text-[var(--text-title)]">Nenhum aluno nesta formação</p>
          </div>
        ) : (
          <ul>
            {matriculados.map((aluno) => {
              const feitas = aluno.progresso_por_curso?.[curso.id] ?? 0;
              const pct = total ? Math.round((Math.min(feitas, total) / total) * 100) : 0;
              return (
                <li key={aluno.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-[var(--border)] px-5 py-3.5 last:border-b-0 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-title)]">{aluno.nome}</p>
                    <p className="truncate text-xs text-[var(--muted-foreground)]">{aluno.email}{!aluno.ativo ? " · bloqueado" : ""}</p>
                  </div>
                  <div className="hidden items-center gap-3 sm:flex">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--hover)]">
                      <div className="h-full rounded-full bg-[linear-gradient(90deg,#7c878e,#e8ecef)]" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-20 text-right text-xs tabular-nums text-[var(--muted-foreground)]">{feitas}/{total} · {pct}%</span>
                  </div>
                  <Button size="sm" variant="ghost" disabled={salvando} onClick={() => void alterarAcesso(aluno, false)}>
                    Remover acesso
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Página da formação
// ─────────────────────────────────────────────────────────────────────────────
export function FormacaoEditor({ cursoId }: { cursoId: string }) {
  const router = useRouter();
  const { dados, erro, carregar } = useConteudoAdmin();
  const [aba, setAba] = useState<Aba>("conteudo");
  const [excluir, setExcluir] = useState<Excluir>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [publicando, setPublicando] = useState(false);

  const curso = useMemo(() => dados?.cursos.find((item) => item.id === cursoId) ?? null, [dados, cursoId]);
  const totalAulas = curso ? flattenAulas(curso).length : 0;
  const alunos = curso ? dados?.alunosPorCurso[curso.id] ?? 0 : 0;

  async function alternarPublicacao() {
    if (!curso) return;
    setPublicando(true);
    try {
      await adminApi(`/cursos/${curso.id}`, "PATCH", { publicado: !curso.publicado });
      toast.success(curso.publicado ? "Formação voltou para rascunho" : "Formação publicada para os alunos com acesso");
      await carregar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar");
    } finally {
      setPublicando(false);
    }
  }

  async function confirmarExclusao() {
    if (!excluir) return;
    setExcluindo(true);
    try {
      await adminApi(`/${excluir.recurso}/${excluir.id}`, "DELETE");
      toast.success("Excluído");
      const eraCurso = excluir.recurso === "cursos";
      setExcluir(null);
      if (eraCurso) router.push("/area-de-membros");
      else await carregar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir");
    } finally {
      setExcluindo(false);
    }
  }

  const abas: { key: Aba; label: string; icon: typeof BookOpen; badge?: number }[] = [
    { key: "conteudo", label: "Módulos e aulas", icon: Layers, badge: curso?.modulos.length },
    { key: "info", label: "Informações e imagens", icon: ImageIcon },
    { key: "alunos", label: "Alunos", icon: Users, badge: alunos },
  ];

  return (
    <div className="dashboard-geral-bg">
      <div className="mx-auto max-w-6xl space-y-6 px-4 pb-28 pt-6 sm:px-6">
        <Link href="/area-de-membros" className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] transition hover:text-[var(--text-title)]">
          <ArrowLeft size={14} /> Área de membros · Formações
        </Link>

        {!dados ? (
          erro ? (
            <div className="lc-card p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</div>
          ) : (
            <div className="lc-card h-40 animate-pulse" />
          )
        ) : !curso ? (
          <div className="lc-card flex flex-col items-center gap-2 p-12 text-center">
            <GraduationCap size={24} className="text-[var(--muted-foreground)]" />
            <p className="text-sm text-[var(--text-title)]">Formação não encontrada</p>
            <Link href="/area-de-membros" className="text-xs underline">Voltar para as formações</Link>
          </div>
        ) : (
          <>
            {/* Cabeçalho da formação */}
            <section className="lc-card flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
              <div className="h-[108px] w-[72px] shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--hover)]">
                {curso.capa_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={curso.capa_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full place-items-center text-[var(--muted-foreground)]"><GraduationCap size={18} /></div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="truncate text-xl font-semibold text-[var(--text-title)]">{curso.titulo}</h1>
                  <StatusChip publicado={curso.publicado} />
                </div>
                <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                  {curso.modulos.length} {curso.modulos.length === 1 ? "módulo" : "módulos"} · {totalAulas} {totalAulas === 1 ? "aula" : "aulas"} · {alunos} {alunos === 1 ? "aluno" : "alunos"}
                </p>
                {!curso.publicado && <p className="mt-2 text-xs text-amber-500">Rascunho: os alunos ainda não veem esta formação. Publique quando estiver pronta.</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a href={`/membros/curso/${curso.id}`} target="_blank" rel="noreferrer">
                  <Button variant="outline" size="sm" icon={<Eye />}>Ver como aluno</Button>
                </a>
                <Button size="sm" variant={curso.publicado ? "outline" : "primary"} loading={publicando} onClick={() => void alternarPublicacao()}>
                  {curso.publicado ? "Voltar para rascunho" : "Publicar formação"}
                </Button>
              </div>
            </section>

            {/* Abas */}
            <div className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
              {abas.map(({ key, label, icon: Icon, badge }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAba(key)}
                  className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm transition ${aba === key ? "lc-aba-linha" : ""}`}
                  style={{
                    borderColor: "transparent",
                    color: aba === key ? "var(--text-title)" : "var(--muted-foreground)",
                  }}
                >
                  {aba === key && <motion.span layoutId="formacao-aba" aria-hidden="true" className="lc-linha-luz" transition={{ type: "spring", stiffness: 420, damping: 36, mass: 0.9 }} />}
                  <Icon size={15} />
                  {label}
                  {badge !== undefined && <span className="rounded-full bg-[var(--hover)] px-1.5 text-[11px] tabular-nums">{badge}</span>}
                </button>
              ))}
            </div>

            {aba === "conteudo" && <ModulosAulas curso={curso} onChanged={() => void carregar()} onExcluir={setExcluir} />}
            {aba === "info" && <Informacoes curso={curso} onChanged={() => void carregar()} onExcluir={setExcluir} />}
            {aba === "alunos" && <AlunosDaFormacao curso={curso} onChanged={() => void carregar()} />}
          </>
        )}
      </div>

      <ConfirmActionModal
        open={!!excluir}
        title={`Excluir “${excluir?.titulo ?? ""}”?`}
        description={`${excluir?.aviso ?? ""} Essa ação não pode ser desfeita.`}
        loading={excluindo}
        onCancel={() => setExcluir(null)}
        onConfirm={confirmarExclusao}
      />
    </div>
  );
}
