import { ligarVideoNoVidro, type LenteDoVidro, type VideoNoVidro } from "./videoNoVidro";

/**
 * Mantém, dentro dos vidros do dock (o orbe do Gideon e a barra), uma cópia do trecho da tela que
 * está atrás deles. Só é usada no Safari (ver LenteDeVidro).
 *
 * Uma leitura da tela serve a todos os vidros. Para ser leve, copia por inteiro apenas o que está
 * perto deles; o resto vira caixa vazia do mesmo tamanho, só para manter o alinhamento. Ao rolar, a
 * cópia é deslocada; ela é refeita quando o conteúdo muda ou quando a rolagem sai do trecho copiado.
 *
 * Em aparelho lento a cópia é refeita menos vezes, mas o efeito nunca se desliga: trocar de vidro no
 * meio do uso parece defeito.
 *
 * Fundo em vídeo: quem o curva é a placa de vídeo (videoNoVidro.ts), num canvas atrás da cópia, e a
 * cópia fica só com o conteúdo. Passar cada quadro pelo filtro travava a página inteira no Safari.
 *
 * Nada aqui dentro pode virar camada acelerada (translate3d, will-change, rolagem própria,
 * backdrop-filter): com uma delas, o WebKit deixa de desenhar o filtro da lente.
 */
const MARGEM = 420;
/** Folga dos lados: o conteúdo rola na vertical. */
const AO_LADO = 60;
const MAX_NOS = 1100;
const INTERVALO = 320;
const IGNORAR = /^(SCRIPT|STYLE|IFRAME|VIDEO|CANVAS|NOSCRIPT|TEMPLATE)$/;

interface Faixa { topo: number; base: number; esquerda: number; direita: number }
interface Vidro { alvo: HTMLElement; copia: HTMLElement | null; topo: number; lente: LenteDoVidro; video: VideoNoVidro | null }

const vidros = new Set<Vidro>();
let desligar: (() => void) | null = null;
let agendarTodos: ((atraso?: number) => void) | null = null;

/** Copia um trecho da tela. `rolados` guarda as áreas com rolagem própria, marcadas em data-rolado. */
function clonar(no: Node, faixa: Faixa, conta: { n: number }, rolados: Element[]): Node | null {
  if (no.nodeType === Node.TEXT_NODE) return no.cloneNode();
  if (!(no instanceof HTMLElement || no instanceof SVGElement) || IGNORAR.test(no.tagName)) return null;
  if (no instanceof SVGElement) { conta.n++; return no.cloneNode(true); }
  // Fora do fluxo e por cima da tela (barras, janelas): não faz parte do fundo.
  if (no.classList.contains("fixed") || no.classList.contains("topo-celular") || "foraDoVidro" in no.dataset) return null;
  const c = no.cloneNode(false) as HTMLElement;
  c.removeAttribute("id");
  const r = no.getBoundingClientRect();
  if (++conta.n > MAX_NOS || r.bottom < faixa.topo || r.top > faixa.base || r.right < faixa.esquerda || r.left > faixa.direita) {
    c.style.cssText += `;box-sizing:border-box;width:${r.width}px;height:${r.height}px;min-width:0;min-height:0;flex:none;padding:0;overflow:hidden;visibility:hidden`;
    return c;
  }
  if (no.scrollTop || no.scrollLeft) { c.dataset.rolado = String(rolados.length); rolados.push(no); }
  const { overflowX, overflowY } = getComputedStyle(no);
  if (/auto|scroll/.test(overflowX + overflowY)) c.style.overflow = "hidden";
  no.childNodes.forEach(f => { const k = clonar(f, faixa, conta, rolados); if (k) c.appendChild(k); });
  return c;
}

function ligar(origem: HTMLElement): () => void {
  let rolagemBase = 0, quadro = 0, espera = 0, ultima = 0, intervalo = INTERVALO, vivo = true, trocandoTema = false, claro = document.documentElement.classList.contains("light");

  function posicionar() {
    quadro = 0;
    vidros.forEach(v => { if (v.copia) v.copia.style.top = `${v.topo + rolagemBase - window.scrollY}px`; });
  }

  function refazer() {
    window.clearTimeout(espera);
    espera = 0;
    if (!vivo || document.hidden) return;
    const inicio = performance.now();
    ultima = inicio;
    const lidos = Array.from(vidros, v => ({ v, r: v.alvo.getBoundingClientRect() })).filter(({ r }) => r.width > 0 && r.top <= window.innerHeight);
    if (!lidos.length) return;
    const m = origem.getBoundingClientRect(), rs = lidos.map(l => l.r);
    const rolados: Element[] = [];
    const corpo = clonar(origem, {
      topo: Math.min(...rs.map(r => r.top)) - MARGEM, base: Math.max(...rs.map(r => r.bottom)) + MARGEM,
      esquerda: Math.min(...rs.map(r => r.left)) - AO_LADO, direita: Math.max(...rs.map(r => r.right)) + AO_LADO,
    }, { n: 0 }, rolados) as HTMLElement | null;
    if (!corpo) return;
    // Vira <div>: regras e buscas por "main" continuam valendo só para o conteúdo de verdade.
    const modelo = document.createElement("div");
    modelo.className = corpo.className;
    modelo.append(...Array.from(corpo.childNodes));
    const fundos = Array.from(document.querySelectorAll(".app-background-layer > div"));
    const posicoes = rolados.map(e => [e.scrollTop, e.scrollLeft]);
    rolagemBase = window.scrollY;
    lidos.forEach(({ v, r }, i) => {
      const caixa = (i === lidos.length - 1 ? modelo : modelo.cloneNode(true)) as HTMLElement;
      caixa.style.cssText = `position:absolute;box-sizing:border-box;left:${m.left - r.left}px;top:${m.top - r.top}px;width:${m.width}px;height:${m.height}px`;
      const papel = document.createElement("div");
      papel.style.cssText = `position:absolute;left:${-r.left}px;top:${-r.top}px;width:${window.innerWidth}px;height:${window.innerHeight}px;background:var(--background)`;
      papel.className = "app-background-copia";
      // A cena da Torre em tela cheia (celular) fica atrás do vidro: ela vira a fonte no lugar do vídeo.
      const cena = document.querySelector<HTMLCanvasElement>("canvas[data-vidro-fonte]");
      const cr = cena?.isConnected ? cena.getBoundingClientRect() : null;
      const naCena = cena && cr && cr.left <= r.left && cr.top <= r.top && cr.right >= r.right && cr.bottom >= r.bottom ? cena : null;
      const tocando = naCena ?? (trocandoTema ? null : document.querySelector<HTMLVideoElement>(`.app-background-layer > ${claro ? ".claro" : ":not(.claro)"} [data-tocando] > video`));
      if (v.video && v.video.fonte !== tocando) { v.video.desligar(); v.video = null; }
      if (tocando && !v.video) v.video = ligarVideoNoVidro(v.alvo, tocando, v.lente);
      if (v.video) papel.style.background = "none";
      else fundos.forEach(f => papel.append(f.cloneNode()));
      v.topo = m.top - r.top;
      v.copia = caixa;
      v.alvo.replaceChildren(papel, caixa);
    });
    if (posicoes.length) lidos.forEach(({ v }) => v.copia!.querySelectorAll<HTMLElement>("[data-rolado]").forEach(e => {
      const [y, x] = posicoes[Number(e.dataset.rolado)];
      e.scrollTop = y; e.scrollLeft = x;
    }));
    // Quanto mais custa refazer, mais espaçado: no máximo ~10% do tempo.
    intervalo = Math.min(1500, Math.max(INTERVALO, (performance.now() - inicio) * 10));
  }

  /** Junta mudanças seguidas e respeita o intervalo entre uma cópia e outra. */
  function agendar(atraso = 160) {
    if (espera || !vivo) return;
    espera = window.setTimeout(refazer, Math.max(atraso, intervalo - (performance.now() - ultima)));
  }

  function rolou(e: Event) {
    const alvo = e.target;
    if (alvo !== document && alvo !== window) {
      if (alvo instanceof Node && origem.contains(alvo)) agendar(40);
      return;
    }
    if (!quadro) quadro = requestAnimationFrame(posicionar);
    if (Math.abs(window.scrollY - rolagemBase) > MARGEM * 0.6) agendar(0);
  }

  const mudou = new MutationObserver(() => agendar());
  mudou.observe(origem, { childList: true, characterData: true, subtree: true });
  const tamanho = new ResizeObserver(() => agendar());
  tamanho.observe(origem);
  // As cores da cópia mudam junto com as da tela (são as mesmas variáveis): só refaz depois da passagem.
  let depois = 0;
  // Durante ela, o vidro usa a capa do vídeo, que funde com o outro tema.
  const comVideo = () => Array.from(vidros).some(v => v.video?.fonte.isConnected);
  const tema = new MutationObserver(() => {
    if (document.documentElement.classList.contains("light") !== claro) {
      claro = !claro;
      trocandoTema = true;
      if (comVideo()) refazer();
    }
    window.clearTimeout(depois);
    depois = window.setTimeout(() => { trocandoTema = false; agendar(0); }, 900);
  });
  tema.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  const voltou = () => { if (!document.hidden) agendar(); };
  const papelMudou = () => { if (!comVideo()) agendar(600); };
  document.addEventListener("playing", papelMudou, true);
  document.addEventListener("scroll", rolou, { capture: true, passive: true });
  document.addEventListener("visibilitychange", voltou);
  window.addEventListener("resize", voltou);
  // Uma segunda passada pega o fim das animações de entrada da tela.
  const segunda = window.setTimeout(() => agendar(0), 1400);
  agendarTodos = agendar;

  return () => {
    vivo = false;
    agendarTodos = null;
    mudou.disconnect(); tamanho.disconnect(); tema.disconnect();
    document.removeEventListener("playing", papelMudou, true);
    document.removeEventListener("scroll", rolou, { capture: true });
    document.removeEventListener("visibilitychange", voltou);
    window.removeEventListener("resize", voltou);
    window.clearTimeout(espera); window.clearTimeout(depois); window.clearTimeout(segunda);
    cancelAnimationFrame(quadro);
  };
}

export function manterCopiaDoFundo(alvo: HTMLElement, lente: LenteDoVidro): () => void {
  const origem = document.querySelector<HTMLElement>("body main");
  if (!origem) return () => {};
  const vidro: Vidro = { alvo, copia: null, topo: 0, lente, video: null };
  vidros.add(vidro);
  if (!desligar) desligar = ligar(origem);
  agendarTodos?.(0);
  return () => {
    vidros.delete(vidro);
    vidro.video?.desligar();
    alvo.replaceChildren();
    if (!vidros.size) { desligar?.(); desligar = null; }
  };
}
