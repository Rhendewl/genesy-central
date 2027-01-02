"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { copiasNaRoda, distanciaCircular, lugarNaRoda, mola, PASSO, passosDoArrasto } from "@/lib/lp/carrossel";
import { lpImg, lpMiniatura } from "@/lib/lp/imagem";
import type { LpImagem } from "@/lib/lp/types";

const useAntesDePintar = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Gesto em andamento. */
type Toque = {
  id: number;
  x: number;
  y: number;
  /** Posição da roda e foto de destino quando o dedo encostou. */
  partida: number;
  destino: number;
  /** Pixels que valem uma foto. */
  px: number;
  moveu: boolean;
  /** Últimos pontos do dedo (tempo, x), para saber a velocidade ao soltar. */
  pontos: [number, number][];
};

/**
 * Carrossel em perspectiva e sem fim: a foto do centro fica de frente e as
 * vizinhas recuam inclinadas, como fotos numa mesa. Arrasta com o dedo ou com
 * o mouse (as fotos acompanham o movimento), setas no computador e no teclado;
 * depois da última volta para a primeira. Só usa transform e opacity.
 *
 * Movimento: um só, do começo ao fim. Ao soltar, a mola continua da velocidade
 * do dedo (nada de recomeçar com outra animação), e setas, teclado e toque na
 * foto do lado usam a mesma mola. As contas estão em lib/lp/carrossel.ts.
 *
 * Leveza: o movimento é escrito direto nos elementos, uma vez por quadro, sem
 * refazer o componente; as fotos chegam antes de serem pedidas (quando o
 * carrossel se aproxima da tela, do centro para fora) e, uma vez carregadas,
 * não saem mais. Enquanto a foto não chega, a moldura mostra a miniatura dela.
 */
export function LpCarrossel({ imagens, rotulo, previa = false }: { imagens: LpImagem[]; rotulo: string; previa?: boolean }) {
  const total = imagens.length;
  const roda = useMemo(() => Array.from({ length: copiasNaRoda(imagens.length) }, () => imagens).flat(), [imagens]);
  const n = roda.length;
  // Foto de destino: cresce ou diminui sem limite; a do centro é pos módulo total.
  const [pos, setPos] = useState(0);
  // Até que distância do centro as fotos já podem ser baixadas (-1 = o carrossel ainda está longe da tela).
  const [raio, setRaio] = useState(-1);
  const raiz = useRef<HTMLDivElement>(null);
  const fotos = useRef<(HTMLDivElement | null)[]>([]);
  const prontas = useRef(new Set<number>());
  const pedidas = useRef(new Set<number>());
  const quadro = useRef(0);
  const toque = useRef<Toque | null>(null);
  // Onde a roda está agora (fração de foto), a que velocidade e para onde vai.
  const mov = useRef({ x: 0, v: 0, alvo: 0, antes: 0 });

  /** Põe cada foto no lugar para a posição atual da roda. */
  const desenhar = useCallback(() => {
    for (let i = 0; i < n; i++) {
      const el = fotos.current[i];
      if (!el) continue;
      const l = lugarNaRoda(distanciaCircular(i, mov.current.x, n), n);
      const longe = String(l.longe);
      if (el.dataset.longe !== longe) el.dataset.longe = longe;
      // Fora de cena não precisa acompanhar quadro a quadro.
      if (l.longe) continue;
      el.style.transform = l.transform;
      el.style.opacity = l.opacidade;
      el.style.zIndex = l.z;
      el.style.setProperty("--a", l.veu);
    }
  }, [n]);

  useAntesDePintar(desenhar, [desenhar]);
  useEffect(() => () => cancelAnimationFrame(quadro.current), []);

  function parar() {
    cancelAnimationFrame(quadro.current);
    quadro.current = 0;
  }

  /** Leva a roda até a foto `destino`, a partir de onde ela está e na velocidade em que está. */
  function irPara(destino: number) {
    const m = mov.current;
    m.alvo = destino;
    setPos(destino);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      parar();
      m.x = destino;
      m.v = 0;
      return desenhar();
    }
    if (quadro.current) return; // já em movimento: só muda o destino
    m.antes = performance.now();
    const passo = (agora: number) => {
      const r = mola(m.x, m.v, m.alvo, Math.min(0.034, Math.max(0.001, (agora - m.antes) / 1000)));
      m.antes = agora;
      m.x = r.x;
      m.v = r.v;
      desenhar();
      quadro.current = r.parou ? 0 : requestAnimationFrame(passo);
    };
    quadro.current = requestAnimationFrame(passo);
  }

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
  roda.forEach((_, i) => {
    if (raio >= 0 && Math.abs(distanciaCircular(i, pos, n)) <= Math.max(raio, 3)) pedidas.current.add(i);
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
    if (raio >= 0 && raio < n / 2 && roda.every((_, k) => !pedidas.current.has(k) || prontas.current.has(k))) setRaio((r) => r + 1);
  }

  // Foto que já estava carregada antes de o React assumir a página (ou veio do cache sem avisar).
  useEffect(() => {
    fotos.current.forEach((el, i) => {
      const img = el?.querySelector("img");
      if (img?.complete && img.naturalWidth && !prontas.current.has(i)) carregou(i);
    });
  });

  if (!total) return null;
  const atual = ((pos % total) + total) % total;
  const central = ((pos % n) + n) % n;
  const ir = (passo: number) => total > 1 && irPara(mov.current.alvo + passo);

  function arrastando(sim: boolean) {
    if (raiz.current) raiz.current.dataset.arrastando = String(sim);
  }

  function soltar(e: React.PointerEvent) {
    const t = toque.current;
    if (!t || t.id !== e.pointerId) return;
    toque.current = null;
    parar();
    arrastando(false);
    const m = mov.current;
    if (!t.moveu) {
      // Toque simples numa foto de lado: traz ela para o centro. Qualquer outro caso, segue para onde ia.
      const alvo = e.type === "pointerup" && (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
      return irPara(t.destino + (alvo ? Math.round(distanciaCircular(Number(alvo.dataset.i), t.destino, n)) : 0));
    }
    const ultimos = t.pontos.filter(([quando]) => e.timeStamp - quando < 90);
    const [quando, x] = ultimos[0] ?? [e.timeStamp, e.clientX];
    const tempo = e.timeStamp - quando;
    m.v = tempo > 8 ? Math.min(9, Math.max(-9, ((x - e.clientX) / tempo / t.px) * 1000)) : 0;
    irPara(t.destino + passosDoArrasto(m.x - t.partida, m.v, t.px));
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
        if (total < 2 || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
        if ((e.target as HTMLElement).closest(".lp-cf-controle")) return;
        // Segura a roda onde ela estiver, mesmo no meio de uma passagem.
        parar();
        const m = mov.current;
        const px = (fotos.current[0]?.offsetWidth || 600) * PASSO;
        toque.current = { id: e.pointerId, x: e.clientX, y: e.clientY, partida: m.x, destino: m.alvo, px, moveu: false, pontos: [] };
      }}
      onPointerMove={(e) => {
        const t = toque.current;
        if (!t || t.id !== e.pointerId) return;
        if (!t.moveu) {
          const dx = Math.abs(e.clientX - t.x);
          // Só vira arrasto se o gesto for mais horizontal que vertical (a página continua rolando).
          if (dx < 5 || dx < Math.abs(e.clientY - t.y)) return;
          t.moveu = true;
          t.x = e.clientX; // começa daqui: a foto não dá um salto
          arrastando(true);
          raiz.current?.setPointerCapture?.(e.pointerId);
        }
        t.pontos.push([e.timeStamp, e.clientX]);
        if (t.pontos.length > 12) t.pontos.shift();
        mov.current.x = t.partida + (t.x - e.clientX) / t.px;
        if (quadro.current) return;
        quadro.current = requestAnimationFrame(() => {
          quadro.current = 0;
          desenhar();
        });
      }}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onPointerLeave={(e) => {
        // Mouse que aperta e sai sem arrastar: a roda volta a andar para onde ia.
        if (!toque.current?.moveu) soltar(e);
      }}
    >
      <div className="lp-cf-palco">
        {roda.map((img, i) => {
          const centro = i === central;
          // O React só desenha a posição inicial; daí em diante quem move é `desenhar`.
          const inicio = lugarNaRoda(distanciaCircular(i, 0, n), n);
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
              style={{ ["--a" as string]: inicio.veu, transform: inicio.transform, opacity: inicio.opacidade, zIndex: inicio.z, backgroundImage: mini ? `url("${mini}")` : undefined }}
              aria-hidden={!centro}
            >
              {pedir && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  {...lpImg(img.url, "(min-width: 975px) 760px, 78vw", previa, 1200)}
                  data-espera={i > 0}
                  onLoad={() => carregou(i)}
                  onError={() => carregou(i, true)}
                  alt={centro ? img.legenda || `${rotulo}, foto ${atual + 1}` : ""}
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
