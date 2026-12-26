"use client";

import { useEffect, useRef, useState } from "react";
import { ehVideo, MUDOU, papelGuardado, VEU, type PapelDeParede, type TemaDoPapel } from "@/lib/papel-de-parede";
import { TROCA_DE_TEMA_MS } from "@/lib/troca-de-tema";
import { useGlobalStore } from "@/store";

/** Espera a tela abrir antes de baixar o vídeo; até lá, a capa ocupa o lugar. */
const ESPERA = 900;

/**
 * Papel de parede em vídeo. Só existe um tocando por vez, o do tema em uso; o outro só aparece durante
 * a passagem entre os temas. Para com a aba escondida. Fica na capa quando a pessoa pede menos
 * movimento, quando economiza dados ou quando o aparelho recusa (iPhone em Pouca Energia).
 */
export function FundoEmVideo({ tema }: { tema: TemaDoPapel }) {
  const emUso = useGlobalStore(s => (s.theme === "light" ? "claro" : "escuro") === tema);
  const [url, setUrl] = useState<string | null>(null);
  const [ligado, setLigado] = useState(false);
  const [tocando, setTocando] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const celular = window.matchMedia("(max-width: 767px)");
    const parado = window.matchMedia("(prefers-reduced-motion: reduce)");
    let papel: PapelDeParede = papelGuardado();
    const escolher = () => {
      const u = papel[`${tema}_${celular.matches ? "celular" : "computador"}`];
      const economia = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      setUrl(ehVideo(u) && !parado.matches && !economia ? u : null);
    };
    const mudou = (e: Event) => { papel = (e as CustomEvent<PapelDeParede>).detail; escolher(); };
    escolher();
    window.addEventListener(MUDOU, mudou);
    celular.addEventListener("change", escolher);
    parado.addEventListener("change", escolher);
    return () => {
      window.removeEventListener(MUDOU, mudou);
      celular.removeEventListener("change", escolher);
      parado.removeEventListener("change", escolher);
    };
  }, [tema]);

  useEffect(() => {
    const t = window.setTimeout(() => setLigado(emUso), emUso ? (document.readyState === "complete" ? 60 : ESPERA) : TROCA_DE_TEMA_MS + 200);
    return () => window.clearTimeout(t);
  }, [emUso]);

  useEffect(() => {
    const v = video.current;
    setTocando(false);
    if (!v || !url || !ligado) return;
    // O React não escreve o atributo muted, e sem ele o Safari recusa tocar sozinho.
    v.muted = true;
    v.setAttribute("muted", "");
    v.src = url;
    const tocar = () => { if (document.hidden) v.pause(); else void v.play().catch(() => {}); };
    tocar();
    document.addEventListener("visibilitychange", tocar);
    window.addEventListener("pointerdown", tocar, { once: true });
    return () => {
      document.removeEventListener("visibilitychange", tocar);
      window.removeEventListener("pointerdown", tocar);
      // Solta o decodificador na hora, sem esperar a limpeza do navegador.
      v.pause(); v.removeAttribute("src"); v.load();
    };
  }, [url, ligado]);

  if (!url || !ligado) return null;
  return (
    <div key={url} className="fundo-em-video" data-tocando={tocando || undefined} data-veu={VEU[tema]}>
      <video ref={video} loop muted playsInline preload="auto" disablePictureInPicture disableRemotePlayback tabIndex={-1} onPlaying={() => setTocando(true)} />
      <span style={{ background: VEU[tema] }} />
    </div>
  );
}
