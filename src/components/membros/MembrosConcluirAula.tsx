"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useMembrosHref } from "./MembrosBase";

export function MembrosConcluirAula({
  aulaId,
  concluida: inicial,
  proximaAulaId,
  preview,
  compacto = false,
}: {
  aulaId: string;
  concluida: boolean;
  proximaAulaId: string | null;
  preview: boolean;
  /** Versão menor, para a linha abaixo do vídeo. */
  compacto?: boolean;
}) {
  const router = useRouter();
  const href = useMembrosHref();
  const [concluida, setConcluida] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => setConcluida(inicial), [inicial, aulaId]);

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
      if (valor) {
        toast.success("Aula concluída", {
          description: preview ? "Modo visualização: o progresso fica só no seu navegador, não conta para os relatórios." : undefined,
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
      className={`${concluida ? "mb-btn-ghost" : "mb-btn-primary"} ${compacto ? "!gap-2 !rounded-xl !px-4 !py-2.5 !text-[13px]" : "!py-3"}`}
      aria-pressed={concluida}
    >
      {salvando ? (
        <Loader2 size={15} className="animate-spin" />
      ) : concluida ? (
        <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-[linear-gradient(150deg,#4ade80,#10b981)] text-white shadow-[0_0_10px_rgba(52,211,153,0.55)]">
          <Check size={11} strokeWidth={3} />
        </span>
      ) : (
        <Check size={15} strokeWidth={2.5} />
      )}
      {concluida ? "Aula concluída" : "Marcar como concluída"}
    </button>
  );
}
