"use client";

import { useEffect, useRef, useState } from "react";
import { ehVideo, MUDOU, papelGuardado, VEU, type PapelDeParede, type TemaDoPapel } from "@/lib/papel-de-parede";
import { TROCA_DE_TEMA_MS } from "@/lib/troca-de-tema";
import { useGlobalStore } from "@/store";
import { useModoDaLente } from "./LenteDeVidro";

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
  const safari = useModoDaLente() === "copia";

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
    const tocar = () => { if (!v.src) return; if (document.hidden) v.pause(); else void v.play().catch(() => {}); };
    // Primeiro, o arquivo inteiro na memória: o laço recomeça sem voltar à rede, onde o Safari engasga.
    // Se não tocar, o endereço direto; "anonymous" deixa a placa de vídeo ler o quadro para curvá-lo no
    // dock (videoNoVidro.ts). Por último, sem essa leitura: o dock fica com a capa.
    const cancelar = new AbortController();
    let local = "", tentativa = 0;
    const proxima = () => {
      if (cancelar.signal.aborted || ++tentativa > 2) return;
      if (tentativa === 1) v.crossOrigin = "anonymous"; else v.removeAttribute("crossorigin");
      v.src = tentativa === 1 ? `${url}?cors` : url;
      tocar();
    };
    v.addEventListener("error", proxima);
    fetch(`${url}?cors`, { signal: cancelar.signal })
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
      .then(b => { if (cancelar.signal.aborted) return; local = URL.createObjectURL(b); v.src = local; tocar(); })
      .catch(proxima);
    document.addEventListener("visibilitychange", tocar);
    window.addEventListener("pointerdown", tocar, { once: true });
    return () => {
      document.removeEventListener("visibilitychange", tocar);
      window.removeEventListener("pointerdown", tocar);
      cancelar.abort();
      v.removeEventListener("error", proxima);
      v.removeAttribute("crossorigin");
      // Solta o decodificador na hora, sem esperar a limpeza do navegador.
      v.pause(); v.removeAttribute("src"); v.load();
      if (local) URL.revokeObjectURL(local);
    };
  }, [url, ligado]);

  // No Safari, o vidro dentro de outro vidro deixa de desfocar de novo (globals.css).
  useEffect(() => {
    if (!safari || !tocando) return;
    document.documentElement.dataset.videoLeve = tema;
    return () => { if (document.documentElement.dataset.videoLeve === tema) delete document.documentElement.dataset.videoLeve; };
  }, [safari, tocando, tema]);

  if (!url || !ligado) return null;
  return (
    <div key={url} className="fundo-em-video" data-tocando={tocando || undefined} data-veu={VEU[tema]}>
      <video ref={video} loop muted playsInline preload="auto" disablePictureInPicture disableRemotePlayback tabIndex={-1} onPlaying={() => setTocando(true)} />
      <span style={{ background: VEU[tema] }} />
    </div>
  );
}
