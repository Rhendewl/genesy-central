"use client";

import { useEffect, useId, useState } from "react";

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
 * Vidro redondo que desfoca e curva o que passa atrás. A curvatura usa filtro SVG em
 * backdrop-filter, que só o Chromium desenha; no Safari e no Firefox fica o desfoque do CSS.
 */
export function LenteDeVidro({ tamanho }: { tamanho: number }) {
  const id = `lente${useId().replace(/[^a-z0-9]/gi, "")}`;
  const [mapa, setMapa] = useState("");
  useEffect(() => { if (/Chrome\//.test(navigator.userAgent)) setMapa(mapaDaLente(tamanho * 2)); }, [tamanho]);
  return (
    <>
      {mapa && (
        <svg width="0" height="0" className="absolute" aria-hidden="true">
          <filter id={id} x="0" y="0" width={tamanho} height={tamanho} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={mapa} x="0" y="0" width={tamanho} height={tamanho} preserveAspectRatio="none" result="mapa" />
            <feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="desfocado" />
            <feDisplacementMap in="desfocado" in2="mapa" scale={tamanho * 0.58} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
      <span className="gideon-lente" aria-hidden="true" style={mapa ? { backdropFilter: `url(#${id}) saturate(150%) brightness(1.2)` } : undefined} />
    </>
  );
}
