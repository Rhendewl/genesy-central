"use client";

import { useCallback, useLayoutEffect, useState, type CSSProperties } from "react";

type Box = { left: number; top: number; width: number; height: number; radius: string };

/**
 * Fundo que desliza suavemente até a opção ativa de uma barra segmentada
 * (períodos, abas, Kanban/Lista etc.).
 *
 * Como usar:
 * 1. `const seg = useSegmentIndicator({ background: "var(--tab-active-bg)" });`
 * 2. No container: `ref={seg.trackRef}` e a classe `relative`.
 * 3. Primeiro filho do container: `{seg.indicator}`.
 * 4. Em cada opção: `data-active={ativa}` e `relative z-[1]`, sem fundo próprio quando ativa
 *    (o fundo passa a ser o indicador; a cor do texto continua na opção).
 *    Barras estilizadas por CSS podem indicar a opção ativa de outro jeito: passe `activeSelector`
 *    (ex.: `[aria-pressed="true"]`, `[aria-current="page"]`, `.is-active`).
 */
/**
 * Fundos neutros (cinza, vidro, branco) viram a seleção padrão da plataforma: a luz que entra
 * por cima (`.lc-selecao`). Quem passa uma cor de propósito (a marca do Instagram, a cor
 * primária, um tom de alerta) mantém o fundo que pediu, porque o texto da opção ativa foi
 * escolhido para ele.
 */
const FUNDO_NEUTRO = /^(?:var\(--(?:tab-active-bg|segment-active-bg|hover|border-card-hover|border-card-drag|background|bg-modal)\)|rgba\(255, ?255, ?255, ?0?\.1\d?\)|color-mix\(in srgb, ?var\(--foreground\) 10%, ?transparent\))$/;
const seletorNeutro = (style: CSSProperties) => typeof style.background === "string" && FUNDO_NEUTRO.test(style.background.trim());

export function useSegmentIndicator(style: CSSProperties, { activeSelector = '[data-active="true"]' }: { activeSelector?: string } = {}) {
  const [track, setTrack] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [animate, setAnimate] = useState(false);
  const trackRef = useCallback((element: HTMLElement | null) => setTrack(element), []);

  useLayoutEffect(() => {
    if (!track) return;
    const measure = () => {
      const active = track.querySelector<HTMLElement>(activeSelector);
      if (!active) { setBox(null); return; }
      const next: Box = { left: active.offsetLeft, top: active.offsetTop, width: active.offsetWidth, height: active.offsetHeight, radius: getComputedStyle(active).borderRadius };
      setBox(previous => previous && previous.left === next.left && previous.top === next.top && previous.width === next.width && previous.height === next.height && previous.radius === next.radius ? previous : next);
    };
    measure();
    // Sem animação na primeira medida, para o fundo não "voar" do canto ao abrir a tela.
    const frame = requestAnimationFrame(() => setAnimate(true));
    const resize = new ResizeObserver(measure);
    resize.observe(track);
    Array.from(track.children).forEach(child => resize.observe(child));
    const mutation = new MutationObserver(measure);
    mutation.observe(track, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-active", "aria-pressed", "aria-current", "aria-selected", "class"] });
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutation.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [track, activeSelector]);

  const luz = seletorNeutro(style);

  // A cápsula que abriga as opções troca o fundo cheio pelo contorno em gradiente (.lc-capsula),
  // mas só quando ela já era uma cápsula: listas sem fundo nem borda continuam sem moldura.
  useLayoutEffect(() => {
    if (!track || !luz) return;
    const estilo = getComputedStyle(track);
    const transparente = (cor: string) => cor === "transparent" || /rgba?\([^)]*,\s*0\)$/.test(cor) || /\/\s*0\)$/.test(cor);
    const temFundo = !transparente(estilo.backgroundColor) || estilo.backgroundImage !== "none";
    const temBorda = parseFloat(estilo.borderTopWidth) > 0 && !transparente(estilo.borderTopColor);
    if (!temFundo && !temBorda) return;
    // Quando a própria faixa rola, o contorno (::before) andaria junto com as opções e apareceria
    // cortado no meio. Nesse caso fica a borda comum, que é fixa.
    const aplicar = () => {
      const rola = /auto|scroll/.test(getComputedStyle(track).overflowX) && track.scrollWidth > track.clientWidth + 1;
      track.classList.toggle("lc-capsula", !rola);
    };
    aplicar();
    const tamanho = new ResizeObserver(aplicar);
    tamanho.observe(track);
    Array.from(track.children).forEach(filho => tamanho.observe(filho));
    return () => { tamanho.disconnect(); track.classList.remove("lc-capsula"); };
  }, [track, luz]);

  const indicator = box
    ? <span aria-hidden className={`pointer-events-none absolute left-0 top-0 z-0 ${luz ? "lc-selecao" : ""} ${animate ? "transition-[transform,width,height] duration-300 ease-out motion-reduce:transition-none" : ""}`}
        style={{ boxSizing: "border-box", transform: `translate(${box.left}px, ${box.top}px)`, width: box.width, height: box.height, borderRadius: box.radius, ...(luz ? {} : style) }} />
    : null;

  return { trackRef, indicator };
}
