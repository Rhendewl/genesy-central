"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";

interface Props {
  src: string;
  inicioMs: number;
  duracaoSeg: number;
  /** Diferença entre o relógio do servidor e o do navegador (ms). */
  offsetMs: number;
  mudo: boolean;
  onPedirSom: () => void;
  onFim: () => void;
}

/**
 * Vídeo sem controles de avançar: fica sempre no ponto em que a sessão está,
 * igual para todos. Corrige o atraso se a conexão travar.
 */
export function PlayerSincronizado({ src, inicioMs, duracaoSeg, offsetMs, mudo, onPedirSom, onFim }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const [carregando, setCarregando] = useState(true);
  const [bloqueado, setBloqueado] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const fimRef = useRef(onFim);
  fimRef.current = onFim;

  const esperado = () => (Date.now() + offsetMs - inicioMs) / 1000;

  // Carrega o vídeo (MP4 direto ou HLS .m3u8).
  useEffect(() => {
    const video = ref.current;
    if (!video || !src) return;
    let destruir: (() => void) | null = null;
    const ehHls = /\.m3u8(\?|$)/i.test(src);
    if (ehHls && !video.canPlayType("application/vnd.apple.mpegurl")) {
      let cancelado = false;
      void import("hls.js").then(({ default: Hls }) => {
        if (cancelado) return;
        if (Hls.isSupported()) {
          const hls = new Hls({ startPosition: Math.max(0, esperado()) });
          hls.loadSource(src);
          hls.attachMedia(video);
          destruir = () => hls.destroy();
        } else {
          video.src = src;
        }
      });
      return () => {
        cancelado = true;
        destruir?.();
      };
    }
    video.src = src;
    return () => {
      video.removeAttribute("src");
      video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    if (ref.current) ref.current.muted = mudo;
    if (!mudo) setBloqueado(false);
  }, [mudo]);

  // Mantém no ponto certo e tocando.
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const tocar = () => {
      video.play().then(
        () => setBloqueado(false),
        () => setBloqueado(true),
      );
    };
    const alinhar = () => {
      const alvo = esperado();
      if (alvo >= duracaoSeg) {
        fimRef.current();
        return;
      }
      if (video.readyState >= 1 && Math.abs(video.currentTime - alvo) > 3) video.currentTime = Math.max(0, alvo);
      if (video.paused && !video.ended) tocar();
    };
    const aoCarregar = () => {
      setCarregando(false);
      video.currentTime = Math.max(0, esperado());
      tocar();
    };
    // Media keys ou o sistema pausaram: volta a tocar.
    const aoPausar = () => {
      if (esperado() < duracaoSeg) window.setTimeout(alinhar, 400);
    };
    const aoTerminar = () => fimRef.current();
    const aoFalhar = () => {
      setCarregando(false);
      setFalhou(true);
    };
    video.addEventListener("loadedmetadata", aoCarregar);
    video.addEventListener("error", aoFalhar);
    video.addEventListener("pause", aoPausar);
    video.addEventListener("ended", aoTerminar);
    const id = window.setInterval(alinhar, 3000);
    return () => {
      video.removeEventListener("loadedmetadata", aoCarregar);
      video.removeEventListener("error", aoFalhar);
      video.removeEventListener("pause", aoPausar);
      video.removeEventListener("ended", aoTerminar);
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicioMs, duracaoSeg, offsetMs]);

  return (
    <div className="relative h-full w-full bg-black">
      <video
        ref={ref}
        className="h-full w-full object-contain"
        playsInline
        autoPlay
        muted
        disablePictureInPicture
        controlsList="nodownload noplaybackrate noremoteplayback"
        onContextMenu={(e) => e.preventDefault()}
      />
      {falhou && (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-white/80">
          Não foi possível carregar a transmissão. Atualize a página; se continuar, avise a equipe pelo chat.
        </div>
      )}
      {carregando && <div className="absolute inset-0 flex items-center justify-center text-sm text-white/70">Conectando à transmissão…</div>}
      {(mudo || bloqueado) && !carregando && !falhou && (
        <button
          type="button"
          onClick={() => {
            onPedirSom();
            const v = ref.current;
            if (v) {
              v.muted = false;
              void v.play().catch(() => undefined);
            }
          }}
          className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-slate-900 shadow-lg"
        >
          <Volume2 size={18} /> Clique para ativar o som
        </button>
      )}
    </div>
  );
}
