"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Apresentação institucional: o único dado é o nome de quem vai assistir (cliente ou pessoa). */
export function InstitucionalModal({
  open,
  modo,
  nome: nomeInicial,
  onClose,
  onSalvar,
}: {
  open: boolean;
  modo: "novo" | "editar";
  nome?: string;
  onClose: () => void;
  onSalvar: (nome: string) => Promise<void>;
}) {
  const [nome, setNome] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (open) setNome(nomeInicial ?? "");
  }, [open, nomeInicial]);

  if (!open) return null;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return toast.error("Informe o nome do cliente ou da pessoa.");
    setSalvando(true);
    try {
      await onSalvar(nome.trim());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div
      data-ap-modal
      className="lc-modal-backdrop fixed inset-0 z-[300] flex items-end justify-center p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form onSubmit={salvar} className="lc-modal-panel w-full max-w-md overflow-hidden rounded-t-2xl text-[var(--text-title)] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">{modo === "novo" ? "Nova apresentação institucional" : "Nome na apresentação"}</h2>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">Quem é a Genesy, metodologia, números e resultados. Sem proposta nem preço.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)]">
            <X size={16} />
          </button>
        </div>
        <div className="px-5 py-5">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold">Cliente ou pessoa</span>
            <input
              autoFocus
              className="lc-form-control h-10 w-full rounded-xl px-3 text-sm"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Vivem Imobiliária ou Ana Souza"
              maxLength={80}
            />
          </label>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={salvando}>
            {modo === "novo" ? "Criar e apresentar" : "Salvar"}
          </Button>
        </div>
      </form>
    </div>
  );
}
