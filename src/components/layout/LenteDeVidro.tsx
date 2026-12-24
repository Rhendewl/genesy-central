"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { manterCopiaDoFundo } from "./copiaDoFundo";

/** Mapa de deslocamento de uma esfera: quase nada no centro, puxa mais na borda. */
function mapaDaLente(lado: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = lado;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(lado, lado);
  for (let j = 0; j < lado; j++) for (let i = 0; i < lado; i++) {
    const u = ((i + 0.5) / lado) * 2 - 1, v = ((j + 0.5) / lado) * 2 - 1;
    const forca = -(0.22 + 0.78 * Math.min(1, Math.hypot(u, v)) ** 3);
    const k = (j * lado + i) * 4;
    img.data[k] = 128 + 127 * u * forca;
    img.data[k + 1] = 128 + 127 * v * forca;
    img.data[k + 2] = 128;
    img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

/**
 * Como este navegador consegue curvar o fundo.
 *
 * Chromium ("fundo"): filtro SVG direto no fundo (backdrop-filter). O Safari ignora filtro SVG no
 * fundo, mas aceita em elemento comum ("copia"): ali a lente mostra uma cópia do trecho da tela que
 * está atrás dela, com o mesmo filtro. Nos demais (null) fica só o desfoque do CSS.
 */
export type ModoDaLente = "fundo" | "copia";
export function useModoDaLente(): [ModoDaLente | null, () => void] {
  const [modo, setModo] = useState<ModoDaLente | null>(null);
  useEffect(() => {
    const ua = navigator.userAgent;
    setModo(/Chrome\//.test(ua) ? "fundo" : /AppleWebKit\//.test(ua) ? "copia" : null);
  }, []);
  const desistir = useCallback(() => setModo(null), []);
  return [modo, desistir];
}

export function FiltroDaLente({ id, modo, mapa, largura, altura, forca, desfoque }: { id: string; modo: ModoDaLente; mapa: string; largura: number; altura: number; forca: number; desfoque: number }) {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      {modo === "fundo" ? (
        <filter id={id} x="0" y="0" width={largura} height={altura} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feImage href={mapa} x="0" y="0" width={largura} height={altura} preserveAspectRatio="none" result="mapa" />
          <feGaussianBlur in="SourceGraphic" stdDeviation={desfoque} result="desfocado" />
          <feDisplacementMap in="desfocado" in2="mapa" scale={forca} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      ) : (
        // No WebKit, userSpaceOnUse conta a partir da página: aqui a região é a da própria caixa.
        <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feImage href={mapa} preserveAspectRatio="none" result="mapa" />
          <feGaussianBlur in="SourceGraphic" stdDeviation={desfoque} result="desfocado" />
          <feDisplacementMap in="desfocado" in2="mapa" scale={forca} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      )}
    </svg>
  );
}

/** Vidro redondo do Gideon: desfoca e curva o que passa atrás. */
export function LenteDeVidro({ tamanho }: { tamanho: number }) {
  const id = `lente${useId().replace(/[^a-z0-9]/gi, "")}`;
  const [mapa, setMapa] = useState("");
  const [modo, desistir] = useModoDaLente();
  const copia = useRef<HTMLDivElement>(null);

  useEffect(() => { if (modo) setMapa(mapaDaLente(tamanho * 2)); }, [modo, tamanho]);

  useEffect(() => {
    if (modo !== "copia" || !copia.current) return;
    // Aparelho lento demais para manter a cópia: volta ao desfoque simples.
    return manterCopiaDoFundo(copia.current, desistir);
  }, [modo, desistir]);

  const noFundo = modo === "fundo";
  return (
    <>
      {mapa && modo && <FiltroDaLente id={id} modo={modo} mapa={mapa} largura={tamanho} altura={tamanho} forca={tamanho * 0.58} desfoque={noFundo ? 1.3 : 0.7} />}
      <span className="gideon-lente" aria-hidden="true" style={noFundo && mapa ? { backdropFilter: `url(#${id}) saturate(150%) brightness(1.25)` } : undefined}>
        {modo === "copia" && <div ref={copia} className="gideon-copia" style={{ filter: `url(#${id})` }} />}
      </span>
    </>
  );
}
