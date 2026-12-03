"use client";

import { useEffect, useState } from "react";
import { CalendarClock, CircleCheck, Moon, Radio, Sun, VideoOff } from "lucide-react";
import type { EventoPublico } from "@/lib/aovivo/publico";
import { iniciarPixel, rastrear } from "./pixel";
import { useTema } from "./useTema";
import { mascaraTelefone } from "@/lib/aovivo/mascara";

interface Props {
  evento: EventoPublico;
  base: string;
  sessao: { rotulo: string; noAr: boolean } | null;
}

function primeiraMaiuscula(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function InscricaoAoVivo({ evento, base, sessao }: Props) {
  const { tema, alternar } = useTema(evento.tema_padrao);
  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [site, setSite] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [foraDoAr, setForaDoAr] = useState(!sessao);

  useEffect(() => iniciarPixel(evento.meta_pixel_id), [evento.meta_pixel_id]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const res = await fetch(`/api/assista/${encodeURIComponent(evento.slug)}/inscricao`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, whatsapp, email, site }),
      });
      const json = (await res.json().catch(() => ({}))) as { token?: string; error?: string; estado?: string };
      if (json.estado === "ja_assistiu" || json.estado === "fora_do_ar") {
        setForaDoAr(true);
        setEnviando(false);
        return;
      }
      if (!res.ok || !json.token) throw new Error(json.error ?? "Não foi possível concluir. Tente de novo.");
      rastrear("Lead");
      window.location.href = `${base}/s/${json.token}`;
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível concluir.");
      setEnviando(false);
    }
  }

  return (
    <div className="av-root" data-tema={tema}>
      <div className={`mx-auto flex max-w-[480px] flex-col gap-6 px-5 ${evento.banner_url ? "py-6 sm:py-10" : "py-10 sm:py-16"}`}>
        {evento.banner_url && (
          // Banner na proporção original, inteiro e na largura do formulário.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={evento.banner_url} alt="" className="block h-auto w-full rounded-2xl" />
        )}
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
        {evento.beneficios.length > 0 && (
          <ul className="flex flex-col gap-2.5">
            {evento.beneficios.map((b, i) => (
              <li key={i} className="flex items-start gap-2.5 text-[15px] leading-snug">
                <CircleCheck size={19} className="mt-px shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        )}

        {foraDoAr ? (
          <div className="flex items-center gap-3 rounded-xl border p-5" style={{ borderColor: "var(--av-border)", background: "var(--av-surface)" }}>
            <VideoOff size={22} style={{ color: "var(--av-muted)" }} aria-hidden="true" />
            <div>
              <p className="font-semibold">Esta transmissão não está no ar</p>
              <p className="text-sm" style={{ color: "var(--av-muted)" }}>Não há uma sessão disponível para você agora.</p>
            </div>
          </div>
        ) : (
          <form onSubmit={enviar} className="flex flex-col gap-4 rounded-2xl border p-5 sm:p-6" style={{ borderColor: "var(--av-border)", background: "var(--av-surface)" }}>
            {sessao && (
              <div
                className="flex items-center gap-2.5 rounded-[10px] px-3.5 py-3 text-[15px]"
                style={sessao.noAr ? { background: "#dc2626", color: "#fff" } : { background: "var(--av-input)", border: "1px solid var(--av-border)" }}
              >
                {sessao.noAr ? (
                  <>
                    <Radio size={18} className="shrink-0 animate-pulse" aria-hidden="true" />
                    <span>
                      <b>No ar agora.</b> Entre e assista do ponto em que está.
                    </span>
                  </>
                ) : (
                  <>
                    <CalendarClock size={18} className="shrink-0" style={{ color: "var(--av-accent)" }} aria-hidden="true" />
                    <span>
                      Transmissão <b>{sessao.rotulo}</b>
                    </span>
                  </>
                )}
              </div>
            )}
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Nome
              <input className="av-input font-normal" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              WhatsApp
              <input
                className="av-input font-normal"
                value={whatsapp}
                onChange={(e) => {
                  setWhatsapp(mascaraTelefone(e.target.value));
                  e.target.setCustomValidity("");
                }}
                onInvalid={(e) => e.currentTarget.setCustomValidity("Informe o WhatsApp com DDD")}
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="(85) 99999-9999"
                pattern="\(\d{2}\) \d{4,5}-\d{4}"
                maxLength={15}
                required
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              E-mail
              <input className="av-input font-normal" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="seu@email.com" required />
            </label>
            <label className="absolute -left-[9999px]" aria-hidden="true">
              Site
              <input tabIndex={-1} autoComplete="off" value={site} onChange={(e) => setSite(e.target.value)} />
            </label>
            {erro && <p className="text-sm text-red-600" role="alert">{erro}</p>}
            <button type="submit" className="av-btn-cta mt-1 w-full" disabled={enviando}>
              {enviando ? "Entrando…" : sessao?.noAr ? "Entrar na transmissão" : "Garantir minha vaga"}
            </button>
            {sessao && !sessao.noAr && (
              <p className="text-xs" style={{ color: "var(--av-muted)" }}>
                {primeiraMaiuscula("você recebe um link só seu para entrar na hora da transmissão.")}
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
