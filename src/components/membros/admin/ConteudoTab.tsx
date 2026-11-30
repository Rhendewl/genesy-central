"use client";

import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ExternalLink,
  FileText,
  GraduationCap,
  Pencil,
  Plus,
  Trash2,
  Video,
  VideoOff,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/Switch";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { resolveVideoEmbed, VIDEO_PROVIDER_LABELS } from "@/lib/membros/video";
import { flattenAulas, formatarDuracao } from "@/lib/membros/progress";
import type { MembroAula, MembroCurso, MembroModulo } from "@/lib/membros/types";
import type { MembroRecurso } from "@/lib/membros/admin-resources";
import { AdminModal, adminApi, Field, ImageUpload, inputClass, StatusChip, textareaClass } from "./shared";
import { AulaModal } from "./AulaModal";
import { ModuloModal } from "./ModuloModal";

const pad = (n: number) => String(n).padStart(2, "0");

type Excluir = { recurso: MembroRecurso; id: string; titulo: string; aviso: string } | null;

function IconButton({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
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
      className="grid h-7 w-7 place-items-center rounded-lg text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)] disabled:pointer-events-none disabled:opacity-30"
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

function CursoEditor({ curso, alunos, onChanged, onExcluir }: { curso: MembroCurso; alunos: number; onChanged: () => void; onExcluir: (item: Excluir) => void }) {
  const [titulo, setTitulo] = useState(curso.titulo);
  const [descricao, setDescricao] = useState(curso.descricao ?? "");
  const [capa, setCapa] = useState(curso.capa_url);
  const [banner, setBanner] = useState(curso.banner_url);
  const [publicado, setPublicado] = useState(curso.publicado);
  const [salvando, setSalvando] = useState(false);
  const [moduloModal, setModuloModal] = useState<{ open: boolean; modulo: MembroModulo | null }>({ open: false, modulo: null });
  const [aulaModal, setAulaModal] = useState<{ open: boolean; moduloId: string | null; aula: MembroAula | null }>({ open: false, moduloId: null, aula: null });

  useEffect(() => {
    setTitulo(curso.titulo);
    setDescricao(curso.descricao ?? "");
    setCapa(curso.capa_url);
    setBanner(curso.banner_url);
    setPublicado(curso.publicado);
  }, [curso.id, curso.titulo, curso.descricao, curso.capa_url, curso.banner_url, curso.publicado]);

  // Mantém a aula aberta no modal em sincronia depois de um reload.
  const aulaAtual = aulaModal.aula ? flattenAulas(curso).find((aula) => aula.id === aulaModal.aula!.id) ?? aulaModal.aula : null;

  const alterado =
    titulo !== curso.titulo || descricao !== (curso.descricao ?? "") || capa !== curso.capa_url || banner !== curso.banner_url || publicado !== curso.publicado;

  async function salvar() {
    setSalvando(true);
    try {
      await adminApi(`/cursos/${curso.id}`, "PATCH", { titulo, descricao, capa_url: capa, banner_url: banner, publicado });
      toast.success("Formação salva");
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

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

  const totalAulas = flattenAulas(curso).length;

  return (
    <div className="grid gap-5">
      <section className="lc-card p-5">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold text-[var(--text-title)]">Formação</h2>
          <StatusChip publicado={curso.publicado} />
          <span className="text-xs text-[var(--muted-foreground)]">
            {curso.modulos.length} módulos · {totalAulas} aulas · {alunos} {alunos === 1 ? "aluno" : "alunos"}
          </span>
          <a href={`/membros/curso/${curso.id}`} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] transition hover:text-[var(--text-title)]">
            Ver como aluno <ExternalLink size={12} />
          </a>
        </div>
        <div className="grid gap-5 lg:grid-cols-[150px_minmax(0,1fr)]">
          <ImageUpload label="Capa (vertical)" value={capa} onChange={setCapa} hint="3:4, aparece na vitrine" />
          <div className="grid content-start gap-4">
            <Field label="Nome da formação">
              <input className={inputClass} value={titulo} onChange={(event) => setTitulo(event.target.value)} />
            </Field>
            <Field label="Descrição">
              <textarea className={textareaClass} value={descricao} onChange={(event) => setDescricao(event.target.value)} rows={3} placeholder="Resumo da formação" />
            </Field>
            <div className="max-w-md">
              <ImageUpload label="Banner do início (horizontal)" value={banner} onChange={setBanner} aspect="16 / 9" hint="Aparece no topo da página inicial do aluno quando ele está nesta formação. Ideal 1920×1080 com o assunto à direita." />
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-4">
          <div className="flex items-center gap-2.5 text-xs text-[var(--muted-foreground)]">
            <Switch checked={publicado} onChange={setPublicado} label="Publicada" />
            {publicado ? "Publicada para os alunos matriculados" : "Rascunho (alunos não veem)"}
          </div>
          <Button
            variant="danger"
            size="sm"
            className="ml-auto"
            icon={<Trash2 />}
            onClick={() => onExcluir({ recurso: "cursos", id: curso.id, titulo: curso.titulo, aviso: "Todos os módulos, aulas, materiais e o progresso dos alunos nesta formação serão apagados." })}
          >
            Excluir
          </Button>
          <Button size="sm" loading={salvando} disabled={!alterado} onClick={() => void salvar()}>
            Salvar formação
          </Button>
        </div>
      </section>

      <section className="grid gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-semibold text-[var(--text-title)]">Módulos e aulas</h2>
          <Button size="sm" variant="outline" className="ml-auto" icon={<Plus />} onClick={() => setModuloModal({ open: true, modulo: null })}>
            Novo módulo
          </Button>
        </div>

        {curso.modulos.length === 0 && (
          <div className="lc-card flex flex-col items-center gap-2 p-10 text-center">
            <BookOpen size={22} className="text-[var(--muted-foreground)]" />
            <p className="text-sm text-[var(--text-title)]">Nenhum módulo ainda</p>
            <p className="text-xs text-[var(--muted-foreground)]">Crie o primeiro módulo e depois adicione as aulas dentro dele.</p>
          </div>
        )}

        {curso.modulos.map((modulo, mi) => {
          const moduloIds = curso.modulos.map((item) => item.id);
          const aulaIds = modulo.aulas.map((item) => item.id);
          return (
            <article key={modulo.id} className="lc-card overflow-hidden !p-0">
              <header className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
                <div className="h-14 w-[42px] shrink-0 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--hover)]">
                  {modulo.capa_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={modulo.capa_url} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">Módulo {pad(mi + 1)}</p>
                  <p className="truncate text-sm font-semibold text-[var(--text-title)]">{modulo.titulo}</p>
                </div>
                <div className="hidden items-center gap-2 sm:flex">
                  <Switch checked={modulo.publicado} onChange={(valor) => void alternarPublicacao("modulos", modulo.id, valor)} label="Módulo publicado" />
                </div>
                <div className="flex items-center">
                  <IconButton label="Subir" disabled={mi === 0} onClick={() => void mover("modulos", moduloIds, mi, -1)}><ArrowUp size={14} /></IconButton>
                  <IconButton label="Descer" disabled={mi === curso.modulos.length - 1} onClick={() => void mover("modulos", moduloIds, mi, 1)}><ArrowDown size={14} /></IconButton>
                  <IconButton label="Editar módulo" onClick={() => setModuloModal({ open: true, modulo })}><Pencil size={14} /></IconButton>
                  <IconButton
                    label="Excluir módulo"
                    onClick={() => onExcluir({ recurso: "modulos", id: modulo.id, titulo: modulo.titulo, aviso: "As aulas e materiais deste módulo serão apagados." })}
                  >
                    <Trash2 size={14} />
                  </IconButton>
                </div>
              </header>

              <ol>
                {modulo.aulas.map((aula, ai) => {
                  const embed = resolveVideoEmbed(aula.video_url);
                  return (
                    <li
                      key={aula.id}
                      onClick={() => setAulaModal({ open: true, moduloId: modulo.id, aula })}
                      className="group flex cursor-pointer items-center gap-3 border-b border-[var(--border)] px-4 py-2.5 transition last:border-b-0 hover:bg-[var(--hover)]"
                    >
                      <span className="w-6 shrink-0 text-xs tabular-nums text-[var(--muted-foreground)]">{pad(ai + 1)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-[var(--text-title)]">{aula.titulo}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--muted-foreground)]">
                          <span className="flex items-center gap-1">
                            {embed ? <Video size={11} /> : <VideoOff size={11} className="text-amber-500" />}
                            {embed ? VIDEO_PROVIDER_LABELS[embed.provider] : "Sem vídeo"}
                          </span>
                          {formatarDuracao(aula.duracao_min) && <span>{formatarDuracao(aula.duracao_min)}</span>}
                          {aula.materiais.length > 0 && (
                            <span className="flex items-center gap-1"><FileText size={11} /> {aula.materiais.length}</span>
                          )}
                          {!aula.publicado && <span className="text-amber-500">Rascunho</span>}
                        </span>
                      </span>
                      <div className="flex items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                        <IconButton label="Subir" disabled={ai === 0} onClick={() => void mover("aulas", aulaIds, ai, -1)}><ArrowUp size={14} /></IconButton>
                        <IconButton label="Descer" disabled={ai === modulo.aulas.length - 1} onClick={() => void mover("aulas", aulaIds, ai, 1)}><ArrowDown size={14} /></IconButton>
                        <IconButton label="Excluir aula" onClick={() => onExcluir({ recurso: "aulas", id: aula.id, titulo: aula.titulo, aviso: "Os materiais e o progresso desta aula serão apagados." })}>
                          <Trash2 size={14} />
                        </IconButton>
                      </div>
                    </li>
                  );
                })}
              </ol>
              <button
                type="button"
                onClick={() => setAulaModal({ open: true, moduloId: modulo.id, aula: null })}
                className="flex w-full items-center gap-2 px-4 py-3 text-xs font-semibold text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)]"
              >
                <Plus size={14} /> Adicionar aula
              </button>
            </article>
          );
        })}
      </section>

      <ModuloModal open={moduloModal.open} cursoId={curso.id} modulo={moduloModal.modulo} onClose={() => setModuloModal({ open: false, modulo: null })} onChanged={onChanged} />
      <AulaModal open={aulaModal.open} moduloId={aulaModal.moduloId} aula={aulaAtual} onClose={() => setAulaModal({ open: false, moduloId: null, aula: null })} onChanged={onChanged} />
    </div>
  );
}

export function ConteudoTab({
  cursos,
  alunosPorCurso,
  onChanged,
}: {
  cursos: MembroCurso[];
  alunosPorCurso: Record<string, number>;
  onChanged: () => void;
}) {
  const [selecionado, setSelecionado] = useState<string | null>(cursos[0]?.id ?? null);
  const [novaAberta, setNovaAberta] = useState(false);
  const [novoTitulo, setNovoTitulo] = useState("");
  const [criando, setCriando] = useState(false);
  const [excluir, setExcluir] = useState<Excluir>(null);
  const [excluindo, setExcluindo] = useState(false);

  useEffect(() => {
    if (!selecionado || !cursos.some((curso) => curso.id === selecionado)) setSelecionado(cursos[0]?.id ?? null);
  }, [cursos, selecionado]);

  const curso = cursos.find((item) => item.id === selecionado) ?? null;

  async function criarFormacao() {
    if (!novoTitulo.trim()) return;
    setCriando(true);
    try {
      const { item } = await adminApi<{ item: { id: string } }>("/cursos", "POST", { titulo: novoTitulo, publicado: false });
      setSelecionado(item.id);
      setNovoTitulo("");
      setNovaAberta(false);
      toast.success("Formação criada como rascunho");
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível criar");
    } finally {
      setCriando(false);
    }
  }

  async function confirmarExclusao() {
    if (!excluir) return;
    setExcluindo(true);
    try {
      await adminApi(`/${excluir.recurso}/${excluir.id}`, "DELETE");
      toast.success("Excluído");
      setExcluir(null);
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir");
    } finally {
      setExcluindo(false);
    }
  }

  async function moverCurso(index: number, direcao: -1 | 1) {
    try {
      if (await reordenar("cursos", cursos.map((item) => item.id), index, direcao)) onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível reordenar");
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="grid content-start gap-3">
        <Button icon={<Plus />} onClick={() => setNovaAberta(true)} fullWidth>
          Nova formação
        </Button>
        {cursos.length === 0 && (
          <div className="lc-card p-6 text-center text-xs text-[var(--muted-foreground)]">
            <GraduationCap size={22} className="mx-auto mb-2" />
            Crie a primeira formação para começar.
          </div>
        )}
        {cursos.map((item, index) => {
          const ativo = item.id === selecionado;
          const aulas = flattenAulas(item).length;
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelecionado(item.id)}
              onKeyDown={(event) => { if (event.key === "Enter") setSelecionado(item.id); }}
              className="lc-card group flex cursor-pointer items-center gap-3 !p-3 text-left"
              style={{ borderColor: ativo ? "rgba(255,255,255,0.28)" : undefined, background: ativo ? "rgba(255,255,255,0.06)" : undefined }}
            >
              <div className="h-[72px] w-[54px] shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--hover)]">
                {item.capa_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.capa_url} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[var(--text-title)]">{item.titulo}</p>
                <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
                  {item.modulos.length} módulos · {aulas} aulas · {alunosPorCurso[item.id] ?? 0} alunos
                </p>
                <div className="mt-1.5"><StatusChip publicado={item.publicado} /></div>
              </div>
              <div className="flex flex-col opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                <IconButton label="Subir" disabled={index === 0} onClick={() => void moverCurso(index, -1)}><ArrowUp size={13} /></IconButton>
                <IconButton label="Descer" disabled={index === cursos.length - 1} onClick={() => void moverCurso(index, 1)}><ArrowDown size={13} /></IconButton>
              </div>
            </div>
          );
        })}
      </aside>

      <div className="min-w-0">
        {curso ? (
          <CursoEditor key={curso.id} curso={curso} alunos={alunosPorCurso[curso.id] ?? 0} onChanged={onChanged} onExcluir={setExcluir} />
        ) : (
          <div className="lc-card flex min-h-[320px] flex-col items-center justify-center gap-2 p-10 text-center">
            <GraduationCap size={26} className="text-[var(--muted-foreground)]" />
            <p className="text-sm text-[var(--text-title)]">Selecione ou crie uma formação</p>
          </div>
        )}
      </div>

      <AdminModal
        open={novaAberta}
        onClose={() => setNovaAberta(false)}
        title="Nova formação"
        subtitle="Ela começa como rascunho; publique quando estiver pronta."
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setNovaAberta(false)}>Cancelar</Button>
            <Button size="sm" loading={criando} disabled={!novoTitulo.trim()} onClick={() => void criarFormacao()}>Criar formação</Button>
          </>
        }
      >
        <Field label="Nome da formação">
          <input
            className={inputClass}
            value={novoTitulo}
            onChange={(event) => setNovoTitulo(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") void criarFormacao(); }}
            placeholder="Ex.: Corretor de alta performance"
            autoFocus
          />
        </Field>
      </AdminModal>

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
