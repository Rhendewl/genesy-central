"use client";

import { memo, useEffect, useId, useRef, useState } from "react";
import { manterCopiaDoFundo } from "./copiaDoFundo";
import { FiltroDaLente, useModoDaLente } from "./LenteDeVidro";

/** Até onde a curva entra na barra, quanto ela puxa na borda e o desfoque, em px. */
const BORDA = 32;
const FORCA = 22;
const DESFOQUE = 2.2;
/** Raio que arredonda o encontro entre a curva da borda e a do recorte. */
const EMENDA = 22;

/**
 * Mapa de deslocamento da barra: plana no meio e curva perto das bordas (inclusive no recorte do
 * Gideon), como uma placa de vidro grossa. Sempre puxa para dentro: do lado de fora não há imagem.
 */
function mapaDaBarra(w: number, h: number, canto: number, recorte: { x: number; y: number; raio: number } | null) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(w, h);
  // Distância até a borda mais próxima; negativa dentro da barra.
  const dist = (x: number, y: number) => {
    const qx = Math.abs(x - w / 2) - w / 2 + canto, qy = Math.abs(y - h / 2) - h / 2 + canto;
    const caixa = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - canto;
    if (!recorte) return caixa;
    const furo = recorte.raio - Math.hypot(x - recorte.x, y - recorte.y);
    const m = Math.max(0, EMENDA - Math.abs(caixa - furo)) / EMENDA;
    return Math.max(caixa, furo) + (m * m * EMENDA) / 4;
  };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i + 0.5, y = j + 0.5, d = dist(x, y);
    const forca = Math.min(1, Math.max(0, 1 + d / BORDA)) ** 1.9;
    const gx = dist(x + 0.5, y) - dist(x - 0.5, y), gy = dist(x, y + 0.5) - dist(x, y - 0.5), g = Math.hypot(gx, gy) || 1;
    const k = (j * w + i) * 4;
    img.data[k] = 128 - 127 * (gx / g) * forca;
    img.data[k + 1] = 128 - 127 * (gy / g) * forca;
    img.data[k + 2] = 128;
    img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

/**
 * Vidro da barra do dock, no celular e no computador: desfoca pouco e curva o que passa atrás, como
 * o orbe do Gideon. O recorte (`contorno`) pode mudar a cada quadro; o mapa só muda com o tamanho.
 */
export const VidroDoDock = memo(function VidroDoDock({ largura, altura, canto, recorteX, recorteY, raio, contorno }: {
  largura: number; altura: number; canto: number; recorteX: number | null; recorteY: number; raio: number; contorno: string;
}) {
  const id = `vidro${useId().replace(/[^a-z0-9]/gi, "")}`;
  const [modo, desistir] = useModoDaLente();
  const [mapa, setMapa] = useState("");
  const copia = useRef<HTMLDivElement>(null);
  const w = Math.round(largura), h = Math.round(altura);

  useEffect(() => {
    if (!modo || !w || !h) return;
    setMapa(mapaDaBarra(w, h, canto, recorteX === null ? null : { x: recorteX, y: recorteY, raio }));
  }, [modo, w, h, canto, recorteX, recorteY, raio]);

  useEffect(() => {
    if (modo !== "copia" || !copia.current) return;
    return manterCopiaDoFundo(copia.current, desistir, { vigiarRolagem: true });
  }, [modo, desistir, w, h]);

  const estilo = { width: w, height: h, clipPath: contorno ? `path("${contorno}")` : undefined, visibility: contorno ? undefined : "hidden" as const };
  return (
    <>
      {mapa && modo && <FiltroDaLente id={id} modo={modo} mapa={mapa} largura={w} altura={h} forca={FORCA} desfoque={DESFOQUE} />}
      <div
        className="dk-vidro dk-vidro-barra"
        data-modo={mapa && modo ? modo : undefined}
        style={mapa && modo === "fundo" ? { ...estilo, backdropFilter: `url(#${id}) saturate(160%) brightness(var(--dk-brilho))` } : estilo}
      >
        {modo === "copia" && <div ref={copia} className="gideon-copia" style={{ filter: mapa ? `url(#${id})` : undefined }} />}
      </div>
    </>
  );
});
