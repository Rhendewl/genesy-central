"use client";

import { memo, useEffect, useId, useRef, useState } from "react";
import { manterCopiaDoFundo } from "./copiaDoFundo";
import { FiltroDaLente, useModoDaLente } from "./LenteDeVidro";
import { campoDaForma, curvaDaBorda, luzDaBorda, mapaDaBorda } from "@/lib/vidro";

/** A borda dobra o fundo em "S"; o meio, onde ficam os ícones, quase não distorce. */
const CURVA = curvaDaBorda(21, 34);
const FORCA = CURVA(0) * 2;
/** Pouco desfoque, para os reflexos do papel de parede aparecerem coloridos. */
const DESFOQUE = 1.4;
/** Pontos do mapa por px. */
const DETALHE = 2;
/** Raio que arredonda o encontro entre a curva da borda e a do recorte do Gideon. */
const EMENDA = 26;

/**
 * Vidro da barra do dock, no celular e no computador: desfoca pouco e curva o que passa atrás, como
 * o orbe do Gideon. O recorte (`contorno`) pode mudar a cada quadro; o mapa só muda com o tamanho.
 */
export const VidroDoDock = memo(function VidroDoDock({ largura, altura, canto, recorteX, recorteY, raio, contorno, juncao = null }: {
  largura: number; altura: number; canto: number; recorteX: number | null; recorteY: number; raio: number; contorno: string;
  /** Onde o painel de módulos encosta na barra, em px a partir da esquerda: ali a luz da borda se apaga. */
  juncao?: number | null;
}) {
  const id = `vidro${useId().replace(/[^a-z0-9]/gi, "")}`;
  const modo = useModoDaLente();
  const [mapa, setMapa] = useState("");
  const [luz, setLuz] = useState("");
  const copia = useRef<HTMLDivElement>(null);
  const w = Math.round(largura), h = Math.round(altura);

  useEffect(() => {
    if (!w || !h) return;
    const recorte = recorteX === null ? null : { x: recorteX, y: recorteY, raio };
    if (modo) setMapa(mapaDaBorda(campoDaForma(w, h, canto, recorte, EMENDA, DETALHE), CURVA));
    setLuz(luzDaBorda(campoDaForma(w, h, canto, recorte, 4, Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1))))));
  }, [modo, w, h, canto, recorteX, recorteY, raio]);

  useEffect(() => {
    if (modo !== "copia" || !copia.current || !mapa) return;
    return manterCopiaDoFundo(copia.current, { mapa, forca: FORCA, desfoque: DESFOQUE });
  }, [modo, mapa]);

  const estilo = { width: w, height: h, clipPath: contorno ? `path("${contorno}")` : undefined, visibility: contorno ? undefined : "hidden" as const };
  return (
    <>
      {mapa && modo && <FiltroDaLente id={id} modo={modo} mapa={mapa} largura={w} altura={h} forca={FORCA} desfoque={DESFOQUE} />}
      <div
        className="dk-vidro dk-vidro-barra"
        data-modo={mapa && modo ? modo : undefined}
        style={mapa && modo === "fundo" ? { ...estilo, backdropFilter: `url(#${id}) saturate(135%) brightness(var(--dk-brilho))` } : estilo}
      >
        {modo === "copia" && <div ref={copia} className="gideon-copia" style={{ filter: mapa && contorno ? `url(#${id})` : undefined }} />}
      </div>
      {luz && <div className="dk-luz" style={{ ...estilo, maskImage: `url(${luz})${juncao === null ? "" : `, radial-gradient(circle 30px at ${Math.round(juncao)}px 0, transparent 72%, #000)`}`, maskComposite: juncao === null ? undefined : "intersect" }} />}
    </>
  );
});
