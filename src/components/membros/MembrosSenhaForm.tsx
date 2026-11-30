"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export function MembrosSenhaForm({ preview }: { preview: boolean }) {
  const router = useRouter();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(event: React.FormEvent) {
    event.preventDefault();
    setErro(null);
    if (nova.length < 8) return setErro("A nova senha precisa ter pelo menos 8 caracteres.");
    if (nova !== confirmacao) return setErro("A confirmação não confere com a nova senha.");
    setSalvando(true);
    try {
      const response = await fetch("/api/membros/aluno/senha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ atual, nova }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) return setErro(body.error ?? "Não foi possível trocar a senha.");
      toast.success("Senha atualizada");
      setAtual("");
      setNova("");
      setConfirmacao("");
      router.refresh();
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-4">
      {[
        { label: "Senha atual", value: atual, set: setAtual, auto: "current-password" },
        { label: "Nova senha", value: nova, set: setNova, auto: "new-password" },
        { label: "Confirme a nova senha", value: confirmacao, set: setConfirmacao, auto: "new-password" },
      ].map((field) => (
        <label key={field.label} className="block">
          <span className="mb-2 block text-xs font-semibold text-[var(--mb-soft)]">{field.label}</span>
          <input
            type="password"
            required
            autoComplete={field.auto}
            className="mb-input"
            value={field.value}
            onChange={(event) => field.set(event.target.value)}
            disabled={preview}
          />
        </label>
      ))}
      <p className="text-xs text-[var(--mb-muted)]">Use pelo menos 8 caracteres. Misture letras e números.</p>
      {erro && <p className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200" role="alert">{erro}</p>}
      <button type="submit" className="mb-btn-primary" disabled={salvando || preview}>
        {salvando && <Loader2 size={16} className="animate-spin" />}
        {preview ? "Indisponível na visualização" : salvando ? "Salvando" : "Atualizar senha"}
      </button>
    </form>
  );
}
