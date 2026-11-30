"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Link2, Loader2, Paperclip, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/Switch";
import { resolveVideoEmbed, VIDEO_PROVIDER_LABELS } from "@/lib/membros/video";
import { formatarTamanho } from "@/lib/membros/progress";
import type { MembroAula, MembroMaterial } from "@/lib/membros/types";
import { AdminModal, adminApi, Field, inputClass, textareaClass, uploadMembrosArquivo } from "./shared";

export function AulaModal({
  open,
  moduloId,
  aula,
  onClose,
  onChanged,
}: {
  open: boolean;
  moduloId: string | null;
  aula: MembroAula | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [aulaId, setAulaId] = useState<string | null>(null);
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [duracao, setDuracao] = useState("");
  const [publicado, setPublicado] = useState(true);
  const [materiais, setMateriais] = useState<MembroMaterial[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [linkTitulo, setLinkTitulo] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [addingLink, setAddingLink] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setAulaId(aula?.id ?? null);
    setTitulo(aula?.titulo ?? "");
    setDescricao(aula?.descricao ?? "");
    setVideoUrl(aula?.video_url ?? "");
    setDuracao(aula?.duracao_min ? String(aula.duracao_min) : "");
    setPublicado(aula?.publicado ?? true);
    setMateriais(aula?.materiais ?? []);
    setLinkTitulo("");
    setLinkUrl("");
    setAddingLink(false);
  }, [open, aula]);

  const embed = resolveVideoEmbed(videoUrl);

  async function salvar(fechar: boolean) {
    if (!titulo.trim()) {
      toast.error("Dê um título para a aula.");
      return;
    }
    setSalvando(true);
    try {
      const payload = {
        titulo,
        descricao,
        video_url: videoUrl,
        duracao_min: duracao ? Number(duracao) : null,
        publicado,
      };
      if (aulaId) {
        await adminApi(`/aulas/${aulaId}`, "PATCH", payload);
      } else {
        const { item } = await adminApi<{ item: MembroAula }>("/aulas", "POST", { ...payload, modulo_id: moduloId });
        setAulaId(item.id);
      }
      toast.success(aulaId ? "Aula salva" : "Aula criada. Agora você pode anexar materiais.");
      onChanged();
      if (fechar) onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  async function enviarArquivos(files: FileList | null) {
    if (!files?.length || !aulaId) return;
    for (const file of Array.from(files)) {
      setEnviando(file.name);
      try {
        const { path } = await uploadMembrosArquivo(file, "material");
        const { item } = await adminApi<{ item: MembroMaterial }>("/materiais", "POST", {
          aula_id: aulaId,
          tipo: "arquivo",
          titulo: file.name.replace(/\.[^.]+$/, ""),
          storage_path: path,
          nome_arquivo: file.name,
          tamanho_bytes: file.size,
        });
        setMateriais((list) => [...list, item]);
      } catch (error) {
        toast.error(`${file.name}: ${error instanceof Error ? error.message : "falha no envio"}`);
      }
    }
    setEnviando(null);
    if (fileInput.current) fileInput.current.value = "";
    onChanged();
  }

  async function adicionarLink() {
    if (!aulaId) return;
    if (!linkUrl.trim()) {
      toast.error("Cole o link.");
      return;
    }
    setAddingLink(true);
    try {
      const { item } = await adminApi<{ item: MembroMaterial }>("/materiais", "POST", {
        aula_id: aulaId,
        tipo: "link",
        titulo: linkTitulo.trim() || linkUrl.trim(),
        url: linkUrl,
      });
      setMateriais((list) => [...list, item]);
      setLinkTitulo("");
      setLinkUrl("");
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível adicionar");
    } finally {
      setAddingLink(false);
    }
  }

  async function renomearMaterial(material: MembroMaterial, novoTitulo: string) {
    if (!novoTitulo.trim() || novoTitulo === material.titulo) return;
    try {
      await adminApi(`/materiais/${material.id}`, "PATCH", { titulo: novoTitulo });
      setMateriais((list) => list.map((item) => (item.id === material.id ? { ...item, titulo: novoTitulo.trim() } : item)));
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível renomear");
    }
  }

  async function removerMaterial(material: MembroMaterial) {
    if (!window.confirm(`Remover “${material.titulo}”?`)) return;
    try {
      await adminApi(`/materiais/${material.id}`, "DELETE");
      setMateriais((list) => list.filter((item) => item.id !== material.id));
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover");
    }
  }

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={aulaId ? "Editar aula" : "Nova aula"}
      subtitle="Vídeo, descrição e materiais que o aluno vê na aula"
      width="max-w-3xl"
      footer={
        <>
          <div className="mr-auto flex items-center gap-2.5 text-xs text-[var(--muted-foreground)]">
            <Switch checked={publicado} onChange={setPublicado} label="Publicada" />
            {publicado ? "Publicada para os alunos" : "Rascunho (só você vê)"}
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>Fechar</Button>
          <Button size="sm" loading={salvando} onClick={() => void salvar(Boolean(aulaId))}>
            {aulaId ? "Salvar e fechar" : "Criar aula"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <Field label="Título da aula">
          <input className={inputClass} value={titulo} onChange={(event) => setTitulo(event.target.value)} placeholder="Ex.: Seu primeiro vídeo de clone digital" autoFocus />
        </Field>

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_120px]">
          <Field label="Link do vídeo" hint="Panda Video, YouTube (não listado), Vimeo, Bunny, Loom ou Google Drive. Pode colar o link ou o código <iframe>.">
            <input className={inputClass} value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://player-vz-....tv.pandavideo.com.br/embed/?v=..." />
          </Field>
          <Field label="Duração (min)">
            <input className={inputClass} inputMode="numeric" value={duracao} onChange={(event) => setDuracao(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="33" />
          </Field>
        </div>

        {videoUrl.trim() && (
          <div>
            {embed ? (
              <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-black">
                <div className="relative" style={{ aspectRatio: "16 / 9" }}>
                  <iframe src={embed.embedUrl} title="Prévia do vídeo" className="absolute inset-0 h-full w-full" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
                </div>
                <p className="border-t border-[var(--border)] px-3 py-2 text-[11px] text-[var(--muted-foreground)]">Prévia · {VIDEO_PROVIDER_LABELS[embed.provider]}</p>
              </div>
            ) : (
              <p className="text-xs text-amber-500">Não reconheci esse link. Confira se começa com https://</p>
            )}
          </div>
        )}

        <Field label="Descrição" hint="Texto livre. Links colados aqui ficam clicáveis para o aluno.">
          <textarea className={textareaClass} value={descricao} onChange={(event) => setDescricao(event.target.value)} placeholder="O que o aluno vai aprender nesta aula, passos, observações…" rows={6} />
        </Field>

        <section className="rounded-xl border border-[var(--border)] p-4">
          <div className="mb-3 flex items-center gap-2">
            <Paperclip size={15} className="text-[var(--muted-foreground)]" />
            <h3 className="text-sm font-semibold">Materiais da aula</h3>
            <span className="text-xs text-[var(--muted-foreground)]">({materiais.length})</span>
          </div>

          {!aulaId ? (
            <p className="text-xs text-[var(--muted-foreground)]">Crie a aula primeiro para anexar arquivos e links.</p>
          ) : (
            <div className="grid gap-3">
              {materiais.length > 0 && (
                <ul className="grid gap-1.5">
                  {materiais.map((material) => (
                    <li key={material.id} className="flex items-center gap-3 rounded-lg bg-[var(--hover)] px-3 py-2">
                      {material.tipo === "link" ? <Link2 size={15} className="shrink-0 text-[var(--muted-foreground)]" /> : <FileText size={15} className="shrink-0 text-[var(--muted-foreground)]" />}
                      <input
                        className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                        defaultValue={material.titulo}
                        onBlur={(event) => void renomearMaterial(material, event.target.value)}
                        aria-label="Nome do material"
                      />
                      <span className="hidden shrink-0 text-[11px] text-[var(--muted-foreground)] sm:inline">
                        {material.tipo === "link" ? "Link" : formatarTamanho(material.tamanho_bytes) ?? "Arquivo"}
                      </span>
                      <button type="button" onClick={() => void removerMaterial(material)} className="rounded-md p-1 text-[var(--muted-foreground)] transition hover:text-rose-400" aria-label="Remover material">
                        <Trash2 size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()} disabled={!!enviando} icon={enviando ? <Loader2 className="animate-spin" /> : <Upload />}>
                  {enviando ? `Enviando ${enviando.length > 24 ? `${enviando.slice(0, 24)}…` : enviando}` : "Enviar arquivos"}
                </Button>
                <input ref={fileInput} type="file" multiple className="hidden" onChange={(event) => void enviarArquivos(event.target.files)} />
              </div>

              <div className="grid gap-2 sm:grid-cols-[180px_minmax(0,1fr)_auto]">
                <input className={inputClass} value={linkTitulo} onChange={(event) => setLinkTitulo(event.target.value)} placeholder="Nome do link (opcional)" />
                <input className={inputClass} value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://..." onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void adicionarLink(); } }} />
                <Button variant="outline" size="sm" className="h-10" onClick={() => void adicionarLink()} loading={addingLink} icon={<Plus />}>Adicionar link</Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </AdminModal>
  );
}
