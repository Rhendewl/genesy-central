"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { lpImg } from "@/lib/lp/imagem";
import type { LpImagem } from "@/lib/lp/types";

/** Distância circular de `i` até `pos` numa roda de `n` fotos (entre -n/2 e n/2). */
export function distanciaCircular(i: number, pos: number, n: number): number {
  let d = (i - pos) % n;
  if (d > n / 2) d -= n;
  if (d <= -n / 2) d += n;
  return d + 0; // evita o -0
}

/**
 * Carrossel em perspectiva e sem fim: a foto do centro fica de frente e as
 * vizinhas recuam inclinadas, como fotos numa mesa. Arrasta com o dedo ou com
 * o mouse (as fotos acompanham o movimento), setas no computador e no teclado;
 * depois da última volta para a primeira. Só usa transform e opacity.
 */
export function LpCarrossel({ imagens, rotulo, previa = false }: { imagens: LpImagem[]; rotulo: string; previa?: boolean }) {
  const total = imagens.length;
  // `pos` cresce ou diminui sem limite; a foto do centro é pos módulo total.
  const [pos, setPos] = useState(0);
  const [arrasto, setArrasto] = useState(0);
  const [arrastando, setArrastando] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const toque = useRef<{ x: number; y: number; id: number; moveu: boolean; passo: number } | null>(null);
  const anteriores = useRef<number[]>([]);

  // Posição contínua: enquanto arrasta, anda uma fração de foto.
  const continua = pos - arrasto;
  const distancias = imagens.map((_, i) => distanciaCircular(i, continua, total));
  // Foto que deu a volta (saiu por um lado e entra pelo outro): troca de lado sem animar.
  const saltou = distancias.map((d, i) => Math.abs(d - (anteriores.current[i] ?? d)) > 1.5);
  useEffect(() => {
    anteriores.current = distancias;
  });

  if (!total) return null;
  const atual = ((Math.round(pos) % total) + total) % total;
  const ir = (passo: number) => setPos((p) => Math.round(p) + passo);

  function soltar(e: React.PointerEvent) {
    const t = toque.current;
    toque.current = null;
    setArrastando(false);
    if (!t) return;
    const dx = e.clientX - t.x;
    if (!t.moveu) {
      // Toque simples numa foto de lado: traz ela para o centro.
      const alvo = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
      if (alvo) setPos((p) => Math.round(p) + Math.round(distanciaCircular(Number(alvo.dataset.i), Math.round(p), total)));
      setArrasto(0);
      return;
    }
    const fracao = dx / t.passo;
    // Um empurrão curto já passa uma foto; um arrasto longo passa várias.
    const passos = Math.abs(fracao) > 0.18 ? Math.sign(fracao) * Math.max(1, Math.round(Math.abs(fracao))) : 0;
    setArrasto(0);
    setPos((p) => Math.round(p) - passos);
  }

  return (
    <div
      ref={raiz}
      className="lp-cf"
      data-arrastando={arrastando}
      role="group"
      aria-roledescription="carrossel"
      aria-label={rotulo}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") ir(1);
        if (e.key === "ArrowLeft") ir(-1);
      }}
      onPointerDown={(e) => {
        if (total < 2 || (e.pointerType === "mouse" && e.button !== 0)) return;
        if ((e.target as HTMLElement).closest(".lp-cf-controle")) return;
        const largura = raiz.current?.querySelector<HTMLElement>(".lp-cf-foto")?.offsetWidth ?? 600;
        toque.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moveu: false, passo: largura * 0.47 };
      }}
      onPointerMove={(e) => {
        const t = toque.current;
        if (!t || t.id !== e.pointerId) return;
        const dx = e.clientX - t.x;
        if (!t.moveu) {
          // Só vira arrasto se o gesto for mais horizontal que vertical (a página continua rolando).
          if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - t.y)) return;
          t.moveu = true;
          setArrastando(true);
          raiz.current?.setPointerCapture?.(e.pointerId);
        }
        setArrasto(dx / t.passo);
      }}
      onPointerUp={soltar}
      onPointerCancel={soltar}
    >
      <div className="lp-cf-palco">
        {imagens.map((img, i) => {
          const d = distancias[i];
          const a = Math.abs(d);
          const longe = a > 2.4;
          const centro = i === atual;
          const img2 = lpImg(img.url, "(min-width: 900px) 760px, 80vw", previa);
          return (
            <div
              key={`${img.url}-${i}`}
              className="lp-cf-foto"
              data-i={i}
              data-salto={saltou[i]}
              style={{ ["--d" as string]: d.toFixed(3), ["--a" as string]: Math.min(a, 3).toFixed(3), zIndex: 30 - Math.round(a * 10), opacity: longe ? 0 : undefined, pointerEvents: longe ? "none" : undefined }}
              aria-hidden={!centro}
            >
              {/* Só carrega a foto do centro e as vizinhas. */}
              {a <= 2.6 && (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...img2} alt={centro ? img.legenda || `${rotulo}, foto ${i + 1}` : ""} loading="lazy" decoding="async" draggable={false} />
              )}
            </div>
          );
        })}
      </div>
      <div className="lp-cf-pe">
        <p className="lp-cf-legenda" aria-live="polite">
          {imagens[atual].legenda || " "}
        </p>
        {total > 1 && (
          <div className="lp-cf-controle">
            <button type="button" className="lp-seta" onClick={() => ir(-1)} aria-label="Foto anterior">
              <ChevronLeft size={20} strokeWidth={1.5} />
            </button>
            <span className="lp-cf-conta">
              {String(atual + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
            <button type="button" className="lp-seta" onClick={() => ir(1)} aria-label="Próxima foto">
              <ChevronRight size={20} strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
