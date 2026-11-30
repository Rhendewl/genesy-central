"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useMembrosHref } from "./MembrosBase";

export function MembrosConcluirAula({
  aulaId,
  concluida: inicial,
  proximaAulaId,
  preview,
}: {
  aulaId: string;
  concluida: boolean;
  proximaAulaId: string | null;
  preview: boolean;
}) {
  const router = useRouter();
  const href = useMembrosHref();
  const [concluida, setConcluida] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [, startTransition] = useTransition();

  async function alternar() {
    const valor = !concluida;
    setSalvando(true);
    setConcluida(valor);
    try {
      const response = await fetch("/api/membros/aluno/progresso", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aula_id: aulaId, concluida: valor }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Não foi possível salvar");
      }
      if (preview) toast("Modo visualização: o progresso não é salvo.");
      else if (valor) {
        toast.success("Aula concluída", {
          action: proximaAulaId ? { label: "Próxima aula", onClick: () => router.push(href(`/aula/${proximaAulaId}`)) } : undefined,
        });
      }
      startTransition(() => router.refresh());
    } catch (error) {
      setConcluida(!valor);
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      disabled={salvando}
      className={concluida ? "mb-btn-ghost !py-3" : "mb-btn-primary !py-3"}
      aria-pressed={concluida}
    >
      {salvando ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} strokeWidth={concluida ? 3 : 2.5} />}
      {concluida ? "Aula concluída" : "Marcar como concluída"}
    </button>
  );
}
