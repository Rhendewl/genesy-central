"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import type { VideoProvider } from "@/lib/membros/video";
import { fracaoAssistida, LIMITE_CONCLUSAO, lerSegundos, novoEstado, registrarAmostra, serializarSegundos } from "@/lib/membros/watch";
import { useMembrosHref } from "./MembrosBase";
import { MembrosCheck } from "./MembrosCheck";

// ─── YouTube IFrame API (carregada uma vez) ─────────────────────────────────
type YTPlayer = { getCurrentTime(): number; getDuration(): number; getPlayerState(): number; destroy(): void };
declare global {
  interface Window {
    YT?: { Player: new (el: HTMLIFrameElement, opts: Record<string, unknown>) => YTPlayer };
    onYouTubeIframeAPIReady?: () => void;
  }
}
let ytApi: Promise<void> | null = null;
function carregarYouTube(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (!ytApi) {
    ytApi = new Promise((resolve) => {
      const anterior = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        anterior?.();
        resolve();
      };
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    });
  }
  return ytApi;
}

function parseMensagem(data: unknown): Record<string, unknown> | null {
  if (data && typeof data === "object") return data as Record<string, unknown>;
  if (typeof data === "string" && data.startsWith("{")) {
    try {
      return JSON.parse(data) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

const RASTREAVEIS: VideoProvider[] = ["youtube", "vimeo", "bunny", "panda"];

export function MembrosAulaPlayer({
  aulaId,
  titulo,
  embedUrl,
  provider,
  duracaoMin,
  concluida: concluidaInicial,
  preview,
  proximaAulaId,
  navegacao,
}: {
  aulaId: string;
  titulo: string;
  embedUrl: string | null;
  provider: VideoProvider | null;
  duracaoMin: number | null;
  concluida: boolean;
  preview: boolean;
  proximaAulaId: string | null;
  navegacao: React.ReactNode;
}) {
  const router = useRouter();
  const href = useMembrosHref();
  const [, startTransition] = useTransition();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [concluida, setConcluida] = useState(concluidaInicial);
  const [salvando, setSalvando] = useState(false);
  const [animar, setAnimar] = useState(false);
  const [fracao, setFracao] = useState(0);
  const rastreia = !!embedUrl && !!provider && RASTREAVEIS.includes(provider);

  const estado = useRef(novoEstado());
  const duracao = useRef<number | null>(duracaoMin ? duracaoMin * 60 : null);
  const concluidaRef = useRef(concluidaInicial);
  const autoEnviado = useRef(false);
  const ultimoSalvo = useRef(0);
  const chave = `mb-assistido:${aulaId}`;

  useEffect(() => {
    setConcluida(concluidaInicial);
    concluidaRef.current = concluidaInicial;
  }, [concluidaInicial, aulaId]);

  const salvarProgresso = useCallback(
    async (valor: boolean, auto = false) => {
      setSalvando(true);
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
        setConcluida(valor);
        concluidaRef.current = valor;
        if (valor) {
          setAnimar(true);
          window.setTimeout(() => setAnimar(false), 1400);
          toast.success(auto ? "Aula concluída automaticamente" : "Aula concluída", {
            description: auto
              ? "Você assistiu 90% do vídeo."
              : preview
                ? "Modo visualização: o progresso fica só no seu navegador."
                : undefined,
            action: proximaAulaId ? { label: "Próxima aula", onClick: () => router.push(href(`/aula/${proximaAulaId}`)) } : undefined,
          });
        }
        startTransition(() => router.refresh());
      } catch (error) {
        autoEnviado.current = false;
        toast.error(error instanceof Error ? error.message : "Não foi possível salvar");
      } finally {
        setSalvando(false);
      }
    },
    [aulaId, preview, proximaAulaId, router, href],
  );

  // Recebe uma posição do player e decide se a aula está concluída.
  const amostra = useCallback(
    (tempo: number, duracaoPlayer?: number) => {
      if (duracaoPlayer && Number.isFinite(duracaoPlayer) && duracaoPlayer > 0) duracao.current = duracaoPlayer;
      const mudou = registrarAmostra(estado.current, tempo);
      if (!mudou) return;
      const f = fracaoAssistida(estado.current.segundos, duracao.current);
      setFracao(f);
      const agora = Date.now();
      if (agora - ultimoSalvo.current > 4000) {
        ultimoSalvo.current = agora;
        try {
          localStorage.setItem(chave, serializarSegundos(estado.current.segundos));
        } catch {
          /* navegador sem armazenamento: segue só em memória */
        }
      }
      if (f >= LIMITE_CONCLUSAO && !concluidaRef.current && !autoEnviado.current) {
        autoEnviado.current = true;
        try {
          localStorage.setItem(chave, serializarSegundos(estado.current.segundos));
        } catch {
          /* ignora */
        }
        void salvarProgresso(true, true);
      }
    },
    [chave, salvarProgresso],
  );

  // Restaura o que já foi assistido desta aula neste navegador.
  useEffect(() => {
    let salvos = new Set<number>();
    try {
      salvos = lerSegundos(localStorage.getItem(chave));
    } catch {
      /* ignora */
    }
    estado.current = novoEstado(salvos);
    duracao.current = duracaoMin ? duracaoMin * 60 : null;
    autoEnviado.current = false;
    setFracao(fracaoAssistida(salvos, duracao.current));
  }, [chave, duracaoMin]);

  // Liga o rastreamento conforme o player.
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || !rastreia || !provider) return;
    let ativo = true;
    let intervalo: number | undefined;
    let yt: YTPlayer | null = null;

    const postar = (mensagem: unknown, origem = "*") => iframe.contentWindow?.postMessage(mensagem, origem);

    function onMessage(event: MessageEvent) {
      if (event.source !== iframe?.contentWindow) return;
      const data = parseMensagem(event.data);
      if (!data) return;

      if (provider === "panda") {
        if (data.message === "panda_timeupdate" && typeof data.currentTime === "number") amostra(data.currentTime);
        if (data.message === "panda_ended" && !duracao.current && estado.current.ultimo) duracao.current = estado.current.ultimo;
        return;
      }
      if (provider === "vimeo") {
        if (data.event === "ready") {
          postar({ method: "addEventListener", value: "timeupdate" }, "https://player.vimeo.com");
        } else if (data.event === "timeupdate") {
          const info = data.data as { seconds?: number; duration?: number } | undefined;
          if (typeof info?.seconds === "number") amostra(info.seconds, info.duration);
        }
        return;
      }
      if (provider === "bunny" && data.context === "player.js") {
        if (data.event === "ready") {
          postar(JSON.stringify({ context: "player.js", version: "0.0.11", method: "addEventListener", value: "timeupdate", listener: "mb" }));
        } else if (data.event === "timeupdate") {
          const info = data.value as { seconds?: number; duration?: number } | undefined;
          if (typeof info?.seconds === "number") amostra(info.seconds, info.duration);
        }
      }
    }

    if (provider === "youtube") {
      void carregarYouTube().then(() => {
        if (!ativo || !window.YT) return;
        yt = new window.YT.Player(iframe, {});
        intervalo = window.setInterval(() => {
          try {
            if (yt && yt.getPlayerState?.() === 1) amostra(yt.getCurrentTime(), yt.getDuration());
          } catch {
            /* player ainda carregando */
          }
        }, 1000);
      });
    } else {
      window.addEventListener("message", onMessage);
      // Vimeo e Bunny podem ter avisado "ready" antes deste efeito: pede de novo.
      const pedir = () => {
        if (provider === "vimeo") postar({ method: "addEventListener", value: "timeupdate" }, "https://player.vimeo.com");
        if (provider === "bunny") postar(JSON.stringify({ context: "player.js", version: "0.0.11", method: "addEventListener", value: "timeupdate", listener: "mb" }));
      };
      iframe.addEventListener("load", pedir);
      pedir();
    }

    return () => {
      ativo = false;
      window.removeEventListener("message", onMessage);
      if (intervalo) window.clearInterval(intervalo);
      try {
        localStorage.setItem(chave, serializarSegundos(estado.current.segundos));
      } catch {
        /* ignora */
      }
    };
  }, [provider, rastreia, amostra, chave, embedUrl]);

  const pct = Math.round(fracao * 100);

  return (
    <>
      <div className="mb-frame mb-enter mb-enter-2">
        <div className="relative overflow-hidden rounded-[24px]" style={{ aspectRatio: "16 / 9" }}>
          {embedUrl ? (
            <iframe
              ref={iframeRef}
              key={aulaId}
              src={embedUrl}
              title={titulo}
              className="absolute inset-0 h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <div className="mb-poster-fallback !items-center !justify-center text-center">
              <PlayCircle size={40} className="relative text-white/40" strokeWidth={1.2} />
              <p className="relative mt-3 text-sm text-[var(--mb-steel)]">O vídeo desta aula estará disponível em breve.</p>
            </div>
          )}
        </div>
      </div>

      <div className="mb-enter mb-enter-3 mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
        <button
          type="button"
          onClick={() => void salvarProgresso(!concluida)}
          disabled={salvando}
          className={`${concluida ? "mb-btn-ghost" : "mb-btn-primary"} !gap-2 !rounded-xl !px-4 !py-2.5 !text-[13px]`}
          aria-pressed={concluida}
        >
          {salvando ? <Loader2 size={15} className="animate-spin" /> : concluida ? <MembrosCheck size={18} animar={animar} /> : <Check size={15} strokeWidth={2.5} />}
          {concluida ? "Aula concluída" : "Marcar como concluída"}
        </button>

        {rastreia && !concluida && (
          <span className="flex items-center gap-2.5 text-xs text-[var(--mb-steel)]" title="A aula é concluída sozinha quando você assiste 90% do vídeo">
            <span className="relative h-1 w-16 overflow-hidden rounded-full bg-white/10">
              <span className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,#5f7d90,#e8ecef)] transition-[width] duration-700" style={{ width: `${pct}%` }} />
            </span>
            {pct}% assistido
          </span>
        )}

        <div className="ml-auto flex items-center gap-2.5">{navegacao}</div>
      </div>
    </>
  );
}
