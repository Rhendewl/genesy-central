"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/Switch";
import type { MembroModulo } from "@/lib/membros/types";
import { AdminModal, adminApi, Field, ImageUpload, inputClass, textareaClass } from "./shared";

export function ModuloModal({
  open,
  cursoId,
  modulo,
  onClose,
  onChanged,
}: {
  open: boolean;
  cursoId: string | null;
  modulo: MembroModulo | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [capa, setCapa] = useState<string | null>(null);
  const [publicado, setPublicado] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitulo(modulo?.titulo ?? "");
    setDescricao(modulo?.descricao ?? "");
    setCapa(modulo?.capa_url ?? null);
    setPublicado(modulo?.publicado ?? true);
  }, [open, modulo]);

  async function salvar() {
    if (!titulo.trim()) {
      toast.error("Dê um nome para o módulo.");
      return;
    }
    setSalvando(true);
    try {
      const payload = { titulo, descricao, capa_url: capa, publicado };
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
      <div className="grid gap-5 sm:grid-cols-[170px_minmax(0,1fr)]">
        <ImageUpload label="Capa (vertical)" value={capa} onChange={setCapa} hint="Vertical 2:3 (4:6), ex.: 1000×1500" />
        <div className="grid content-start gap-4">
          <Field label="Nome do módulo">
            <input className={inputClass} value={titulo} onChange={(event) => setTitulo(event.target.value)} placeholder="Ex.: Configurando seu motor" autoFocus />
          </Field>
          <Field label="Descrição (opcional)">
            <textarea className={textareaClass} value={descricao} onChange={(event) => setDescricao(event.target.value)} rows={4} />
          </Field>
        </div>
      </div>
    </AdminModal>
  );
}
