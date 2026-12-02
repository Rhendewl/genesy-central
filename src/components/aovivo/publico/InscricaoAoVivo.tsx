"use client";

import { useState } from "react";
import { Moon, Sun } from "lucide-react";
import type { EventoPublico } from "@/lib/aovivo/publico";
import { useTema } from "./useTema";

interface Props {
  evento: EventoPublico;
  sessoes: { inicio: string; rotulo: string }[];
  base: string;
}

function primeiraMaiuscula(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function InscricaoAoVivo({ evento, sessoes, base }: Props) {
  const { tema, alternar } = useTema(evento.tema_padrao);
  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [site, setSite] = useState("");
  const [inicio, setInicio] = useState(sessoes[0]?.inicio ?? "");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const res = await fetch(`/api/assista/${encodeURIComponent(evento.slug)}/inscricao`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, whatsapp, email, inicio, site }),
      });
      const json = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!res.ok || !json.token) throw new Error(json.error ?? "Não foi possível concluir. Tente de novo.");
      window.location.href = `${base}/s/${json.token}`;
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível concluir.");
      setEnviando(false);
    }
  }

  return (
    <div className="av-root" data-tema={tema}>
      <div className="mx-auto flex max-w-[520px] flex-col gap-6 px-5 py-10 sm:py-16">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            {evento.apresentador_nome && <p className="text-sm" style={{ color: "var(--av-muted)" }}>com {evento.apresentador_nome}</p>}
            <h1 className="text-2xl font-bold leading-tight sm:text-3xl" style={{ letterSpacing: "-0.02em" }}>{evento.titulo}</h1>
          </div>
          <button type="button" onClick={alternar} aria-label="Alternar tema claro e escuro" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border" style={{ borderColor: "var(--av-border)" }}>
            {tema === "claro" ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </div>
        {evento.descricao && <p className="whitespace-pre-line text-[15px] leading-relaxed" style={{ color: "var(--av-muted)" }}>{evento.descricao}</p>}

        {sessoes.length === 0 ? (
          <div className="rounded-xl border p-5 text-sm" style={{ borderColor: "var(--av-border)", color: "var(--av-muted)" }}>
            Nenhuma sessão aberta para inscrição no momento.
          </div>
        ) : (
          <form onSubmit={enviar} className="flex flex-col gap-4 rounded-2xl border p-5 sm:p-6" style={{ borderColor: "var(--av-border)", background: "var(--av-surface)" }}>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Nome
              <input className="av-input font-normal" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              WhatsApp
              <input className="av-input font-normal" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="(85) 9 9999-9999" required />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              E-mail <span className="sr-only">(opcional)</span>
              <input className="av-input font-normal" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="opcional" />
            </label>
            <label className="absolute -left-[9999px]" aria-hidden="true">
              Site
              <input tabIndex={-1} autoComplete="off" value={site} onChange={(e) => setSite(e.target.value)} />
            </label>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-sm font-semibold">Sessão</legend>
              {sessoes.map((s) => (
                <label
                  key={s.inicio}
                  className="flex min-h-[46px] cursor-pointer items-center gap-3 rounded-[10px] border px-3.5 text-[15px]"
                  style={{ borderColor: inicio === s.inicio ? "var(--av-accent)" : "var(--av-border)", borderWidth: inicio === s.inicio ? 2 : 1, background: "var(--av-input)" }}
                >
                  <input type="radio" name="sessao" value={s.inicio} checked={inicio === s.inicio} onChange={() => setInicio(s.inicio)} className="accent-[var(--av-accent)]" />
                  {primeiraMaiuscula(s.rotulo)}
                </label>
              ))}
            </fieldset>
            {erro && <p className="text-sm text-red-600" role="alert">{erro}</p>}
            <button type="submit" className="av-btn mt-1 w-full" disabled={enviando}>
              {enviando ? "Reservando…" : "Garantir minha vaga"}
            </button>
            <p className="text-xs" style={{ color: "var(--av-muted)" }}>
              Você recebe um link só seu, válido para a sessão escolhida.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
