"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/Switch";
import type { MembroModulo } from "@/lib/membros/types";
import { MembrosPoster } from "@/components/membros/MembrosPoster";
import { AdminModal, adminApi, Field, ImageUpload, inputClass, textareaClass } from "./shared";
import "@/app/membros/membros.css";

export function ModuloModal({
  open,
  cursoId,
  modulo,
  numero = 1,
  onClose,
  onChanged,
}: {
  open: boolean;
  cursoId: string | null;
  modulo: MembroModulo | null;
  /** Posição do módulo (para a prévia "MÓDULO 01"). */
  numero?: number;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [capa, setCapa] = useState<string | null>(null);
  const [capaTexto, setCapaTexto] = useState("");
  const [capaDestaque, setCapaDestaque] = useState("");
  const [publicado, setPublicado] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitulo(modulo?.titulo ?? "");
    setDescricao(modulo?.descricao ?? "");
    setCapa(modulo?.capa_url ?? null);
    setCapaTexto(modulo?.capa_texto ?? "");
    setCapaDestaque(modulo?.capa_destaque ?? "");
    setPublicado(modulo?.publicado ?? true);
  }, [open, modulo]);

  async function salvar() {
    if (!titulo.trim()) {
      toast.error("Dê um nome para o módulo.");
      return;
    }
    setSalvando(true);
    try {
      const payload = { titulo, descricao, capa_url: capa, capa_texto: capaTexto, capa_destaque: capaDestaque, publicado };
      if (modulo) await adminApi(`/modulos/${modulo.id}`, "PATCH", payload);
      else await adminApi("/modulos", "POST", { ...payload, curso_id: cursoId });
      toast.success(modulo ? "Módulo salvo" : "Módulo criado");
      onChanged();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={modulo ? "Editar módulo" : "Novo módulo"}
      footer={
        <>
          <div className="mr-auto flex items-center gap-2.5 text-xs text-[var(--muted-foreground)]">
            <Switch checked={publicado} onChange={setPublicado} label="Publicado" />
            {publicado ? "Publicado" : "Rascunho"}
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>Cancelar</Button>
          <Button size="sm" loading={salvando} onClick={() => void salvar()}>{modulo ? "Salvar" : "Criar módulo"}</Button>
        </>
      }
    >
      <div className="grid gap-6">
        <div className="grid gap-4">
          <Field label="Nome do módulo" hint="Aparece na lista de aulas e no admin.">
            <input className={inputClass} value={titulo} onChange={(event) => setTitulo(event.target.value)} placeholder="Ex.: Como captar clientes com tráfego pago" autoFocus />
          </Field>
          <Field label="Descrição (opcional)">
            <textarea className={textareaClass} value={descricao} onChange={(event) => setDescricao(event.target.value)} rows={3} />
          </Field>
        </div>

        <section className="grid gap-5 rounded-xl border border-[var(--border)] p-4 sm:grid-cols-[minmax(0,1fr)_200px]">
          <div className="grid content-start gap-4">
            <div>
              <h3 className="text-sm font-semibold">Capa do módulo</h3>
              <p className="text-xs text-[var(--muted-foreground)]">Imagem vertical e o texto que aparece sobre ela. Se deixar os textos vazios, usamos o nome do módulo.</p>
            </div>
            <ImageUpload label="Imagem (vertical)" value={capa} onChange={setCapa} aspect="16 / 7" hint="Envie em 2:3 (ex.: 1000×1500); a prévia ao lado mostra o corte real." />
            <Field label="Texto menor" hint="Começo da frase, em fonte leve. Frases curtas ficam mais legíveis.">
              <input className={inputClass} value={capaTexto} onChange={(event) => setCapaTexto(event.target.value)} placeholder="Como captar clientes com" maxLength={120} />
            </Field>
            <Field label="Palavras em destaque" hint="Ficam maiores e em negrito. Cada parte ocupa uma linha só; com mais palavras, a fonte diminui para caber.">
              <input className={inputClass} value={capaDestaque} onChange={(event) => setCapaDestaque(event.target.value)} placeholder="tráfego pago" maxLength={80} />
            </Field>
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-semibold">Prévia</span>
            <div className="mb-root" style={{ minHeight: "auto", background: "transparent" }}>
              <MembrosPoster
                imageUrl={capa}
                titulo={titulo || "Nome do módulo"}
                eyebrow={`Módulo ${String(numero).padStart(2, "0")}`}
                capaTexto={capaTexto}
                capaDestaque={capaDestaque}
                sizes="200px"
              />
            </div>
          </div>
        </section>
      </div>
    </AdminModal>
  );
}
