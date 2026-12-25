"use client";

import { memo, useEffect, useId, useRef, useState } from "react";
import { manterCopiaDoFundo } from "./copiaDoFundo";
import { FiltroDaLente, useModoDaLente } from "./LenteDeVidro";

/**
 * Quanto a imagem é puxada para dentro, em px, a `s` px da borda. São duas curvas somadas:
 * o corpo, que ondula o fundo pela barra toda, e a aba, uma faixa estreita que dobra a imagem na
 * beirada, como vidro abaulado. A aba precisa ser estreita e forte: larga, o texto vira listras.
 */
const curva = (s: number) => 15 * Math.max(0, 1 - s / 33) ** 1.5 + 32 * Math.max(0, 1 - s / 11) ** 1.5;
const FORCA = curva(0) * 2;
const DESFOQUE = 1.7;
/** Pontos do mapa por px: a aba é fina demais para 1. */
const DETALHE = 2;
/** Raio que arredonda o encontro entre a curva da borda e a do recorte. */
const EMENDA = 22;

/**
 * Mapa de deslocamento da barra, conforme a distância até a borda (inclusive a do recorte do Gideon).
 * Sempre puxa para dentro: do lado de fora não há imagem.
 */
function mapaDaBarra(w: number, h: number, canto: number, recorte: { x: number; y: number; raio: number } | null) {
  const canvas = document.createElement("canvas");
  const W = w * DETALHE, H = h * DETALHE;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(W, H);
  // Distância até a borda mais próxima; negativa dentro da barra.
  const dist = (x: number, y: number) => {
    const qx = Math.abs(x - w / 2) - w / 2 + canto, qy = Math.abs(y - h / 2) - h / 2 + canto;
    const caixa = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - canto;
    if (!recorte) return caixa;
    const furo = recorte.raio - Math.hypot(x - recorte.x, y - recorte.y);
    const m = Math.max(0, EMENDA - Math.abs(caixa - furo)) / EMENDA;
    return Math.max(caixa, furo) + (m * m * EMENDA) / 4;
  };
  // Uma margem de 1 ponto em volta, para medir a direção da borda pelos vizinhos.
  const L = W + 2, campo = new Float32Array(L * (H + 2));
  for (let j = 0; j < H + 2; j++) for (let i = 0; i < L; i++) campo[j * L + i] = dist((i - 0.5) / DETALHE, (j - 0.5) / DETALHE);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = (j + 1) * L + i + 1;
    const forca = curva(Math.max(0, -campo[c])) / curva(0);
    const gx = campo[c + 1] - campo[c - 1], gy = campo[c + L] - campo[c - L], g = Math.hypot(gx, gy) || 1;
    const k = (j * W + i) * 4;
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
  const modo = useModoDaLente();
  const [mapa, setMapa] = useState("");
  const copia = useRef<HTMLDivElement>(null);
  const w = Math.round(largura), h = Math.round(altura);

  useEffect(() => {
    if (!modo || !w || !h) return;
    setMapa(mapaDaBarra(w, h, canto, recorteX === null ? null : { x: recorteX, y: recorteY, raio }));
  }, [modo, w, h, canto, recorteX, recorteY, raio]);

  useEffect(() => {
    if (modo !== "copia" || !copia.current) return;
    return manterCopiaDoFundo(copia.current);
  }, [modo, w, h]);

  const estilo = { width: w, height: h, clipPath: contorno ? `path("${contorno}")` : undefined, visibility: contorno ? undefined : "hidden" as const };
  return (
    <>
      {mapa && modo && <FiltroDaLente id={id} modo={modo} mapa={mapa} largura={w} altura={h} forca={FORCA} desfoque={DESFOQUE} />}
      <div
        className="dk-vidro dk-vidro-barra"
        data-modo={mapa && modo ? modo : undefined}
        style={mapa && modo === "fundo" ? { ...estilo, backdropFilter: `url(#${id}) saturate(160%) brightness(var(--dk-brilho))` } : estilo}
      >
        {modo === "copia" && <div ref={copia} className="gideon-copia" style={{ filter: mapa && contorno ? `url(#${id})` : undefined }} />}
      </div>
    </>
  );
});
