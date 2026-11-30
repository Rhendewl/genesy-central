"use client";

import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { useMembrosHref } from "./MembrosBase";

export function MembrosLoginForm() {
  const href = useMembrosHref();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function entrar(event: React.FormEvent) {
    event.preventDefault();
    setErro(null);
    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha });
      if (error) {
        setErro(/invalid/i.test(error.message) ? "E-mail ou senha incorretos." : /banned/i.test(error.message) ? "Seu acesso está desativado. Fale com o suporte." : error.message);
        return;
      }
      const response = await fetch("/api/membros/aluno/sessao", { method: "POST" });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
        setErro(body.error ?? "Não foi possível entrar.");
        return;
      }
      window.location.assign(href("/"));
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={entrar} className="space-y-4">
      <label className="block">
        <span className="mb-2 block text-xs font-semibold text-[var(--mb-soft)]">E-mail</span>
        <input
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          className="mb-input"
          placeholder="voce@email.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-xs font-semibold text-[var(--mb-soft)]">Senha</span>
        <div className="relative">
          <input
            type={mostrar ? "text" : "password"}
            required
            autoComplete="current-password"
            className="mb-input !pr-12"
            placeholder="Sua senha"
            value={senha}
            onChange={(event) => setSenha(event.target.value)}
          />
          <button
            type="button"
            onClick={() => setMostrar((value) => !value)}
            className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-[var(--mb-steel)] transition hover:text-white"
            aria-label={mostrar ? "Esconder senha" : "Mostrar senha"}
          >
            {mostrar ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </label>
      {erro && (
        <p className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200" role="alert">
          {erro}
        </p>
      )}
      <button type="submit" disabled={loading} className="mb-btn-primary mt-2 w-full">
        {loading ? <Loader2 size={17} className="animate-spin" /> : null}
        {loading ? "Entrando" : "Entrar"}
        {!loading && <ArrowRight size={17} />}
      </button>
    </form>
  );
}
