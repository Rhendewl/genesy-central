"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { lpImg, lpMiniatura } from "@/lib/lp/imagem";
import type { LpImagem } from "@/lib/lp/types";

/** Distância circular de `i` até `pos` numa roda de `n` fotos (entre -n/2 e n/2). */
export function distanciaCircular(i: number, pos: number, n: number): number {
  let d = (i - pos) % n;
  if (d > n / 2) d -= n;
  if (d <= -n / 2) d += n;
  return d + 0; // evita o -0
}

/** Fotos a mais de 2,4 posições do centro ficam fora de cena. */
const ALCANCE = 2.4;
const useAntesDePintar = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Lugar de cada foto na roda. As contas de transform e de véu estão em lp.css, a partir de --d e --a. */
function lugar(d: number) {
  const a = Math.abs(d);
  return { d: d.toFixed(3), a: Math.min(a, 3).toFixed(3), z: String(30 - Math.round(a * 10)), longe: a > ALCANCE };
}

/**
 * Carrossel em perspectiva e sem fim: a foto do centro fica de frente e as
 * vizinhas recuam inclinadas, como fotos numa mesa. Arrasta com o dedo ou com
 * o mouse (as fotos acompanham o movimento), setas no computador e no teclado;
 * depois da última volta para a primeira. Só usa transform e opacity.
 *
 * Leveza: o movimento é escrito direto nos elementos, uma vez por quadro, sem
 * refazer o componente; as fotos chegam antes de serem pedidas (quando o
 * carrossel se aproxima da tela, do centro para fora) e, uma vez carregadas,
 * não saem mais. Enquanto a foto não chega, a moldura mostra a miniatura dela.
 */
export function LpCarrossel({ imagens, rotulo, previa = false }: { imagens: LpImagem[]; rotulo: string; previa?: boolean }) {
  const total = imagens.length;
  // `pos` cresce ou diminui sem limite; a foto do centro é pos módulo total.
  const [pos, setPos] = useState(0);
  // Até que distância do centro as fotos já podem ser baixadas (-1 = o carrossel ainda está longe da tela).
  const [raio, setRaio] = useState(-1);
  const raiz = useRef<HTMLDivElement>(null);
  const fotos = useRef<(HTMLDivElement | null)[]>([]);
  const anteriores = useRef<number[]>([]);
  const prontas = useRef(new Set<number>());
  const pedidas = useRef(new Set<number>());
  const quadro = useRef(0);
  const toque = useRef<{ x: number; y: number; id: number; moveu: boolean; passo: number; arrasto: number } | null>(null);

  /** Põe cada foto no lugar para uma posição contínua (no arrasto, uma fração de foto). */
  const posicionar = useCallback(
    (continua: number) => {
      for (let i = 0; i < total; i++) {
        const el = fotos.current[i];
        if (!el) continue;
        const d = distanciaCircular(i, continua, total);
        const l = lugar(d);
        // Foto que deu a volta (saiu por um lado e entra pelo outro): troca de lado sem animar.
        el.dataset.salto = String(Math.abs(d - (anteriores.current[i] ?? d)) > 1.5);
        el.dataset.longe = String(l.longe);
        el.style.setProperty("--d", l.d);
        el.style.setProperty("--a", l.a);
        el.style.zIndex = l.z;
        anteriores.current[i] = d;
      }
    },
    [total],
  );

  useAntesDePintar(() => posicionar(pos), [pos, posicionar]);
  useEffect(() => () => cancelAnimationFrame(quadro.current), []);

  // Começa a baixar antes de o carrossel entrar na tela.
  useEffect(() => {
    const el = raiz.current;
    if (!el || raio >= 0) return;
    if (typeof IntersectionObserver === "undefined") return setRaio(2);
    const obs = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setRaio(2), { rootMargin: "900px 0px" });
    obs.observe(el);
    return () => obs.disconnect();
  }, [raio]);

  // Foto pedida uma vez fica: tirar e pôr de volta obrigava o navegador a decodificar de novo.
  imagens.forEach((_, i) => {
    if (raio >= 0 && Math.abs(distanciaCircular(i, pos, total)) <= Math.max(raio, 3)) pedidas.current.add(i);
  });

  /** Foto carregada: toma o lugar da miniatura e, quando o anel fecha, libera o próximo. */
  function carregou(i: number, falhou = false) {
    if (prontas.current.has(i)) return;
    prontas.current.add(i);
    const el = fotos.current[i];
    const img = el?.querySelector("img");
    if (el && img && !falhou) {
      // Só troca depois de decodificada: assim a foto entra pronta, sem piscar nem travar a passagem.
      const mostrar = () => void (el.dataset.pronta = "true");
      if (img.decode) img.decode().then(mostrar, mostrar);
      else mostrar();
    }
    // Com economia de dados ligada no aparelho, só as vizinhas são adiantadas.
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    if (raio >= 0 && raio < total / 2 && imagens.every((_, k) => !pedidas.current.has(k) || prontas.current.has(k))) setRaio((r) => r + 1);
  }

  // Foto que já estava carregada antes de o React assumir a página (ou veio do cache sem avisar).
  useEffect(() => {
    fotos.current.forEach((el, i) => {
      const img = el?.querySelector("img");
      if (img?.complete && img.naturalWidth && !prontas.current.has(i)) carregou(i);
    });
  });

  if (!total) return null;
  const atual = ((Math.round(pos) % total) + total) % total;
  const ir = (passo: number) => setPos((p) => Math.round(p) + passo);

  function arrastando(sim: boolean) {
    if (raiz.current) raiz.current.dataset.arrastando = String(sim);
  }

  function soltar(e: React.PointerEvent) {
    const t = toque.current;
    toque.current = null;
    cancelAnimationFrame(quadro.current);
    arrastando(false);
    if (!t) return;
    const dx = e.clientX - t.x;
    if (!t.moveu) {
      // Toque simples numa foto de lado: traz ela para o centro.
      const alvo = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
      if (alvo && e.type === "pointerup") setPos((p) => Math.round(p) + Math.round(distanciaCircular(Number(alvo.dataset.i), Math.round(p), total)));
      return;
    }
    const fracao = dx / t.passo;
    // Um empurrão curto já passa uma foto; um arrasto longo passa várias.
    const passos = Math.abs(fracao) > 0.18 ? Math.sign(fracao) * Math.max(1, Math.round(Math.abs(fracao))) : 0;
    if (passos) setPos(pos - passos);
    else posicionar(pos);
  }

  return (
    <div
      ref={raiz}
      className="lp-cf"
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
        const largura = fotos.current[0]?.offsetWidth || 600;
        toque.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moveu: false, passo: largura * 0.47, arrasto: 0 };
      }}
      onPointerMove={(e) => {
        const t = toque.current;
        if (!t || t.id !== e.pointerId) return;
        const dx = e.clientX - t.x;
        if (!t.moveu) {
          // Só vira arrasto se o gesto for mais horizontal que vertical (a página continua rolando).
          if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - t.y)) return;
          t.moveu = true;
          arrastando(true);
          raiz.current?.setPointerCapture?.(e.pointerId);
        }
        t.arrasto = dx / t.passo;
        cancelAnimationFrame(quadro.current);
        quadro.current = requestAnimationFrame(() => posicionar(pos - t.arrasto));
      }}
      onPointerUp={soltar}
      onPointerCancel={soltar}
    >
      <div className="lp-cf-palco">
        {imagens.map((img, i) => {
          const centro = i === atual;
          // O React só desenha a posição inicial; daí em diante quem move é `posicionar`.
          const inicio = lugar(distanciaCircular(i, 0, total));
          const mini = raio >= 0 ? lpMiniatura(img.url, previa) : null;
          // A primeira foto já vem no HTML (aparece mesmo sem JavaScript).
          const pedir = i === 0 || pedidas.current.has(i);
          return (
            <div
              key={`${img.url}-${i}`}
              ref={(el) => {
                fotos.current[i] = el;
              }}
              className="lp-cf-foto"
              data-i={i}
              data-longe={inicio.longe}
              style={{ ["--d" as string]: inicio.d, ["--a" as string]: inicio.a, zIndex: inicio.z, backgroundImage: mini ? `url("${mini}")` : undefined }}
              aria-hidden={!centro}
            >
              {pedir && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  {...lpImg(img.url, "(min-width: 975px) 760px, 78vw", previa, 1200)}
                  data-espera={i > 0}
                  onLoad={() => carregou(i)}
                  onError={() => carregou(i, true)}
                  alt={centro ? img.legenda || `${rotulo}, foto ${i + 1}` : ""}
                  loading={i === 0 && raio < 0 ? "lazy" : "eager"}
                  fetchPriority="low"
                  decoding="async"
                  draggable={false}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="lp-cf-pe">
        <p className="lp-cf-legenda" aria-live="polite">
          {imagens[atual].legenda || " "}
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
