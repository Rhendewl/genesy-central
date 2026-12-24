"use client";

import { useEffect, useId, useRef, useState } from "react";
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
 * Vidro redondo que desfoca e curva o que passa atrás.
 *
 * Chromium: filtro SVG direto no fundo (backdrop-filter). O Safari ignora filtro SVG no fundo,
 * mas aceita em elemento comum: ali a lente mostra uma cópia do trecho da tela que está atrás
 * dela, com o mesmo filtro. Nos demais navegadores fica só o desfoque do CSS.
 */
export function LenteDeVidro({ tamanho }: { tamanho: number }) {
  const id = `lente${useId().replace(/[^a-z0-9]/gi, "")}`;
  const [mapa, setMapa] = useState("");
  const [modo, setModo] = useState<"fundo" | "copia" | null>(null);
  const copia = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ua = navigator.userAgent;
    const novo = /Chrome\//.test(ua) ? "fundo" : /AppleWebKit\//.test(ua) ? "copia" : null;
    if (!novo) return;
    setMapa(mapaDaLente(tamanho * 2));
    setModo(novo);
  }, [tamanho]);

  useEffect(() => {
    if (modo !== "copia" || !copia.current) return;
    // Aparelho lento demais para manter a cópia: volta ao desfoque simples.
    return manterCopiaDoFundo(copia.current, () => setModo(null));
  }, [modo]);

  const noFundo = modo === "fundo";
  return (
    <>
      {mapa && (
        <svg width="0" height="0" className="absolute" aria-hidden="true">
          {noFundo ? (
            <filter id={id} x="0" y="0" width={tamanho} height={tamanho} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
              <feImage href={mapa} x="0" y="0" width={tamanho} height={tamanho} preserveAspectRatio="none" result="mapa" />
              <feGaussianBlur in="SourceGraphic" stdDeviation="1.3" result="desfocado" />
              <feDisplacementMap in="desfocado" in2="mapa" scale={tamanho * 0.58} xChannelSelector="R" yChannelSelector="G" />
            </filter>
          ) : (
            // No WebKit, userSpaceOnUse conta a partir da página: aqui a região é a da própria caixa.
            <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
              <feImage href={mapa} preserveAspectRatio="none" result="mapa" />
              <feGaussianBlur in="SourceGraphic" stdDeviation="0.7" result="desfocado" />
              <feDisplacementMap in="desfocado" in2="mapa" scale={tamanho * 0.58} xChannelSelector="R" yChannelSelector="G" />
            </filter>
          )}
        </svg>
      )}
      <span className="gideon-lente" aria-hidden="true" style={noFundo ? { backdropFilter: `url(#${id}) saturate(150%) brightness(1.25)` } : undefined}>
        {modo === "copia" && <div ref={copia} className="gideon-copia" style={{ filter: `url(#${id})` }} />}
      </span>
    </>
  );
}
