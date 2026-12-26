"use client";

import { useEffect } from "react";
import { campoDaForma, curvaDaBorda, mapaDaBorda } from "@/lib/vidro";
import { useModoDaLente } from "./LenteDeVidro";

/**
 * Curva o papel de parede na borda dos vidros que tocam nele: o painel dos módulos e os cartões do
 * Início. O que está dentro de outro vidro não entra, porque ali o fundo já chega desfocado.
 *
 * Só no computador e fora do Safari. No Safari cada vidro precisaria de uma cópia do fundo refeita a
 * cada quadro da rolagem; lá e no celular fica o desfoque do CSS.
 */
const ALVOS = ".modulo-vidro, .module-shell-bg, .ini-cartao:not(.ini-menu)";
const BORDA = 32;
const CURVA = curvaDaBorda(BORDA, 60);
/** Desfoque da borda (nítido, para a curva aparecer) e do meio (o bastante para o texto ficar legível, sem apagar o desenho do fundo). */
const NITIDO = 1.6;
const FORTE = 12;
/** Raio da curva nas quinas: menor que a força, tudo se concentra num ponto só e vira uma mancha. */
const CANTO = 62;
const SVG = "http://www.w3.org/2000/svg";

type Pecas = { quina: number; lados: Record<string, string> };

/** O mapa em nove peças: quinas e lados prontos servem a qualquer tamanho; o meio é neutro. */
function pecasDoMapa(canto: number): Pecas {
  const quina = Math.ceil(Math.max(canto, BORDA)) + 1, t = quina * 2 + 2, campo = campoDaForma(t, t, canto, null, 1, 1);
  const p = (x: number, y: number, w: number, h: number) => mapaDaBorda(campo, CURVA, { x, y, w, h });
  const f = t - quina, m = quina;
  return { quina, lados: {
    ce: p(0, 0, quina, quina), cd: p(f, 0, quina, quina), be: p(0, f, quina, quina), bd: p(f, f, quina, quina),
    c: p(m, 0, 1, quina), b: p(m, f, 1, quina), e: p(0, m, quina, 1), d: p(f, m, quina, 1),
  } };
}

function filtro(id: string, w: number, h: number, { quina: q, lados }: Pecas): string {
  const img = (n: string, x: number, y: number, lw: number, lh: number) => `<feImage href="${lados[n]}" x="${x}" y="${y}" width="${lw}" height="${lh}" preserveAspectRatio="none" result="${n}"/>`;
  // Do lado da borda até `folga` o fundo passa de nítido a desfocado, sem emenda.
  const mw = w - 2 * q, mh = h - 2 * q, folga = 36;
  return `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">`
    + `<feFlood flood-color="rgb(128,128,128)" result="neutro"/>`
    + img("ce", 0, 0, q, q) + img("cd", w - q, 0, q, q) + img("be", 0, h - q, q, q) + img("bd", w - q, h - q, q, q)
    + img("c", q, 0, mw, q) + img("b", q, h - q, mw, q) + img("e", 0, q, q, mh) + img("d", w - q, q, q, mh)
    + `<feMerge result="mapa"><feMergeNode in="neutro"/>${Object.keys(lados).map(n => `<feMergeNode in="${n}"/>`).join("")}</feMerge>`
    + `<feGaussianBlur in="SourceGraphic" stdDeviation="${NITIDO}" result="nitido"/>`
    + `<feDisplacementMap in="nitido" in2="mapa" scale="${CURVA(0) * 2}" xChannelSelector="R" yChannelSelector="G" result="borda"/>`
    + `<feGaussianBlur in="SourceGraphic" stdDeviation="${FORTE}" result="forte"/>`
    + `<feFlood flood-color="#fff" x="${folga}" y="${folga}" width="${w - 2 * folga}" height="${h - 2 * folga}" result="area"/>`
    + `<feGaussianBlur in="area" stdDeviation="9" x="0" y="0" width="${w}" height="${h}" result="miolo"/>`
    + `<feComposite in="forte" in2="miolo" operator="in" result="meio"/>`
    + `<feMerge><feMergeNode in="borda"/><feMergeNode in="meio"/></feMerge></filter>`;
}

export function LentesDaTela() {
  const modo = useModoDaLente();

  useEffect(() => {
    const raiz = document.querySelector("body main");
    if (modo !== "fundo" || !raiz) return;
    const tela = window.matchMedia("(min-width: 768px)");
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0";
    document.body.append(svg);

    const pecas = new Map<number, Pecas>();
    const usados = new Map<HTMLElement, { grupo: SVGGElement; medida: string }>();
    let vez = 0, espera = 0;

    const soltar = (el: HTMLElement) => {
      usados.get(el)?.grupo.remove();
      usados.delete(el);
      tamanho.unobserve(el);
      el.removeAttribute("data-lente");
      el.style.removeProperty("--lente");
    };
    const vestir = (el: HTMLElement) => {
      const uso = usados.get(el), w = el.offsetWidth, h = el.offsetHeight, canto = Math.max(CANTO, Math.round(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0));
      if (!uso) return;
      const peca = pecas.get(canto) ?? pecasDoMapa(canto);
      pecas.set(canto, peca);
      const medida = `${w}x${h}x${canto}`;
      if (medida === uso.medida) return;
      uso.medida = medida;
      // Pequeno demais para ter meio e borda: fica com o desfoque comum.
      if (w < peca.quina * 2 + 2 || h < peca.quina * 2 + 2) { el.removeAttribute("data-lente"); uso.grupo.innerHTML = ""; return; }
      const id = `lente-tela-${++vez}`;
      uso.grupo.innerHTML = filtro(id, w, h, peca);
      el.style.setProperty("--lente", `url(#${id})`);
      el.setAttribute("data-lente", "");
    };
    const tamanho = new ResizeObserver(itens => itens.forEach(i => vestir(i.target as HTMLElement)));
    const procurar = () => {
      espera = 0;
      const agora = new Set(tela.matches ? raiz.querySelectorAll<HTMLElement>(ALVOS) : []);
      Array.from(usados.keys()).forEach(el => { if (!agora.has(el)) soltar(el); });
      agora.forEach(el => {
        if (usados.has(el)) return;
        const grupo = document.createElementNS(SVG, "g");
        svg.append(grupo);
        usados.set(el, { grupo, medida: "" });
        tamanho.observe(el);
      });
    };
    const agendar = () => { if (!espera) espera = window.setTimeout(procurar, 60); };
    const mudou = new MutationObserver(agendar);
    mudou.observe(raiz, { childList: true, subtree: true });
    tela.addEventListener("change", agendar);
    procurar();
    return () => {
      window.clearTimeout(espera);
      mudou.disconnect();
      tela.removeEventListener("change", agendar);
      Array.from(usados.keys()).forEach(soltar);
      tamanho.disconnect();
      svg.remove();
    };
  }, [modo]);

  return null;
}
