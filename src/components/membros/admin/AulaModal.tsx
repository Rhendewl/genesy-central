"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Link2, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/Switch";
import { resolveVideoEmbed, VIDEO_PROVIDER_LABELS } from "@/lib/membros/video";
import { formatarTamanho } from "@/lib/membros/progress";
import type { MembroAula, MembroMaterial } from "@/lib/membros/types";
import { AdminModal, adminApi, Field, inputClass, textareaClass, uploadMembrosArquivo } from "./shared";

/** Bloco numerado do editor de aula (fora do componente para não remontar os campos). */
function Secao({ numero, titulo, descricao, children }: { numero: string; titulo: string; descricao?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-b border-[var(--border)] px-1 pb-7 last:border-b-0 last:pb-1">
      <div className="flex items-start gap-3">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-[var(--border)] text-[11px] font-semibold text-[var(--muted-foreground)]">{numero}</span>
        <div>
          <h3 className="text-sm font-semibold">{titulo}</h3>
          {descricao && <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{descricao}</p>}
        </div>
      </div>
      <div className="grid gap-4 sm:pl-9">{children}</div>
    </section>
  );
}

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
      variant="drawer"
      title={aulaId ? "Editar aula" : "Nova aula"}
      subtitle="O que o aluno vê na página da aula"
      width="max-w-[620px]"
      footer={
        <>
          <div className="mr-auto flex items-center gap-2.5 text-xs text-[var(--muted-foreground)]">
            <Switch checked={publicado} onChange={setPublicado} label="Publicada" />
            {publicado ? "Publicada" : "Rascunho"}
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>Fechar</Button>
          <Button size="sm" loading={salvando} onClick={() => void salvar(Boolean(aulaId))}>
            {aulaId ? "Salvar e fechar" : "Criar aula"}
          </Button>
        </>
      }
    >
      <div className="grid gap-7">
        <Secao numero="1" titulo="Aula">
          <Field label="Título">
            <input className={inputClass} value={titulo} onChange={(event) => setTitulo(event.target.value)} placeholder="Ex.: Seu primeiro vídeo de clone digital" autoFocus />
          </Field>
          <Field label="Descrição" hint="Aparece abaixo do vídeo. Links colados aqui ficam clicáveis.">
            <textarea className={textareaClass} value={descricao} onChange={(event) => setDescricao(event.target.value)} placeholder="O que o aluno vai aprender, passos, observações…" rows={5} />
          </Field>
        </Secao>

        <Secao numero="2" titulo="Vídeo" descricao="Panda Video, YouTube (não listado), Vimeo, Bunny, Loom ou Google Drive. Pode colar o link ou o código <iframe>.">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_110px]">
            <Field label="Link do vídeo">
              <input className={inputClass} value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://player-vz-....tv.pandavideo.com.br/embed/?v=..." />
            </Field>
            <Field label="Duração (min)">
              <input className={inputClass} inputMode="numeric" value={duracao} onChange={(event) => setDuracao(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="33" />
            </Field>
          </div>
          {videoUrl.trim() &&
            (embed ? (
              <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-black">
                <div className="relative" style={{ aspectRatio: "16 / 9" }}>
                  <iframe src={embed.embedUrl} title="Prévia do vídeo" className="absolute inset-0 h-full w-full" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
                </div>
                <p className="border-t border-[var(--border)] px-3 py-2 text-[11px] text-[var(--muted-foreground)]">Prévia · {VIDEO_PROVIDER_LABELS[embed.provider]}</p>
              </div>
            ) : (
              <p className="text-xs text-amber-500">Não reconheci esse link. Confira se começa com https://</p>
            ))}
        </Secao>

        <Secao numero="3" titulo={`Materiais (${materiais.length})`} descricao="Cada material vira um botão logo abaixo do título da aula. O título do botão é editável; o aluno vê também o nome e o tamanho do arquivo.">
          {!aulaId ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-5 text-center text-xs text-[var(--muted-foreground)]">Crie a aula primeiro para anexar arquivos e links.</p>
          ) : (
            <>
              {materiais.length > 0 && (
                <ul className="grid gap-2">
                  {materiais.map((material) => (
                    <li key={material.id} className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--hover)] px-3 py-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--border)] text-[var(--muted-foreground)]">
                        {material.tipo === "link" ? <Link2 size={15} /> : <FileText size={15} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <input
                          className="w-full rounded-md bg-transparent text-sm font-medium outline-none ring-[var(--border)] focus:ring-1 focus:px-1.5"
                          defaultValue={material.titulo}
                          onBlur={(event) => void renomearMaterial(material, event.target.value)}
                          onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }}
                          aria-label="Título do botão"
                          title="Título do botão (clique para editar)"
                        />
                        <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                          {material.tipo === "link" ? material.url : [material.nome_arquivo, formatarTamanho(material.tamanho_bytes)].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <button type="button" onClick={() => void removerMaterial(material)} className="rounded-md p-1.5 text-[var(--muted-foreground)] transition hover:text-rose-400" aria-label="Remover material">
                        <Trash2 size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={!!enviando}
                className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-sm text-[var(--muted-foreground)] transition hover:border-[var(--text-title)] hover:text-[var(--text-title)] disabled:opacity-60"
              >
                {enviando ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                {enviando ? `Enviando ${enviando.length > 28 ? `${enviando.slice(0, 28)}…` : enviando}` : "Enviar arquivos (PDF, planilha, zip…)"}
              </button>
              <input ref={fileInput} type="file" multiple className="hidden" onChange={(event) => void enviarArquivos(event.target.files)} />

              <div className="grid gap-2 rounded-xl border border-[var(--border)] p-3">
                <p className="text-xs font-semibold">Adicionar link</p>
                <input className={inputClass} value={linkTitulo} onChange={(event) => setLinkTitulo(event.target.value)} placeholder="Título do botão (ex.: Modelo no Canva)" />
                <div className="flex gap-2">
                  <input className={inputClass} value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://..." onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void adicionarLink(); } }} />
                  <Button variant="outline" size="sm" className="h-10 shrink-0" onClick={() => void adicionarLink()} loading={addingLink} icon={<Plus />}>Adicionar</Button>
                </div>
              </div>
            </>
          )}
        </Secao>
      </div>
    </AdminModal>
  );
}
