/**
 * Mantém, dentro de um vidro do dock (o orbe do Gideon ou a barra), uma cópia do trecho da tela que
 * está atrás dele. Só é usada no Safari (ver LenteDeVidro).
 *
 * Para ser leve, copia por inteiro apenas o que está perto da lente; o resto vira caixa vazia
 * do mesmo tamanho, só para manter o alinhamento. Ao rolar, a cópia é deslocada; ela é refeita
 * quando o conteúdo muda ou quando a rolagem sai do trecho copiado.
 *
 * Nada aqui dentro pode virar camada acelerada (translate3d, will-change, rolagem própria,
 * backdrop-filter): com uma delas, o WebKit deixa de desenhar o filtro da lente.
 */
const MARGEM = 420;
/** Folga dos lados: o conteúdo rola na vertical. */
const AO_LADO = 60;
const MAX_NOS = 1100;
const LENTO_MS = 70;
const IGNORAR = /^(SCRIPT|STYLE|IFRAME|VIDEO|CANVAS|NOSCRIPT|TEMPLATE)$/;

export function manterCopiaDoFundo(alvo: HTMLElement, desistir: () => void, { vigiarRolagem = false } = {}): () => void {
  const origem = document.querySelector<HTMLElement>("body main");
  if (!origem) return () => {};
  let copia: HTMLElement | null = null, papel: HTMLElement | null = null;
  let rolagemBase = 0, topoBase = 0, quadro = 0, espera = 0, lentas = 0, ultima = 0, vivo = true;

  function clonar(no: Node, faixa: { topo: number; base: number; esquerda: number; direita: number }, conta: { n: number }, rolados: Array<[Element, HTMLElement]>): Node | null {
    if (no.nodeType === Node.TEXT_NODE) return no.cloneNode();
    if (!(no instanceof HTMLElement || no instanceof SVGElement) || IGNORAR.test(no.tagName)) return null;
    if (no instanceof SVGElement) { conta.n++; const svg = no.cloneNode(true) as SVGElement; return svg; }
    // Fora do fluxo e por cima da tela (barras, janelas): não faz parte do fundo.
    if (no.classList.contains("fixed") || no.classList.contains("topo-celular")) return null;
    const c = no.cloneNode(false) as HTMLElement;
    c.removeAttribute("id");
    const r = no.getBoundingClientRect();
    if (++conta.n > MAX_NOS || r.bottom < faixa.topo || r.top > faixa.base || r.right < faixa.esquerda || r.left > faixa.direita) {
      c.style.cssText += `;box-sizing:border-box;width:${r.width}px;height:${r.height}px;min-width:0;min-height:0;flex:none;padding:0;overflow:hidden;visibility:hidden`;
      return c;
    }
    if (no.scrollTop || no.scrollLeft) rolados.push([no, c]);
    const { overflowX, overflowY } = getComputedStyle(no);
    if (/auto|scroll/.test(overflowX + overflowY)) c.style.overflow = "hidden";
    no.childNodes.forEach(f => { const k = clonar(f, faixa, conta, rolados); if (k) c.appendChild(k); });
    return c;
  }

  // Barra larga: o filtro pode pesar. Se os quadros da rolagem saem bem mais lentos que os da tela
  // parada (que no modo de pouca energia já são lentos), desiste e volta ao desfoque simples.
  let normal = 0, anterior = 0, pulos: number[] = [];
  const mediana = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
  function medirParado() {
    const v: number[] = [];
    let antes = 0;
    const q = (t: number) => {
      if (!vivo) return;
      if (antes) v.push(t - antes);
      antes = t;
      if (v.length < 20) requestAnimationFrame(q); else normal = mediana(v);
    };
    requestAnimationFrame(q);
  }
  function vigiar(t: number) {
    const passou = t - anterior;
    anterior = t;
    if (!normal || passou > 120) return;
    pulos.push(passou);
    if (pulos.length < 50) return;
    const lento = mediana(pulos) > Math.max(26, normal * 1.8);
    pulos = [];
    if (lento) { parar(); desistir(); }
  }

  function posicionar(t: number) {
    quadro = 0;
    if (vigiarRolagem) vigiar(t);
    if (copia) copia.style.top = `${topoBase + rolagemBase - window.scrollY}px`;
  }

  function refazer() {
    espera = 0;
    if (!vivo || document.hidden) return;
    const inicio = performance.now();
    ultima = inicio;
    const lente = alvo.getBoundingClientRect();
    if (!lente.width || lente.top > window.innerHeight) return;
    const m = origem!.getBoundingClientRect();
    const rolados: Array<[Element, HTMLElement]> = [];
    const corpo = clonar(origem!, { topo: lente.top - MARGEM, base: lente.bottom + MARGEM, esquerda: lente.left - AO_LADO, direita: lente.right + AO_LADO }, { n: 0 }, rolados) as HTMLElement | null;
    if (!corpo) return;
    // Vira <div>: regras e buscas por "main" continuam valendo só para o conteúdo de verdade.
    const caixa = document.createElement("div");
    caixa.className = corpo.className;
    caixa.append(...Array.from(corpo.childNodes));
    caixa.style.cssText = `position:absolute;box-sizing:border-box;left:${m.left - lente.left}px;top:${m.top - lente.top}px;width:${m.width}px;height:${m.height}px`;
    papel = document.createElement("div");
    papel.style.cssText = `position:absolute;left:${-lente.left}px;top:${-lente.top}px;width:${window.innerWidth}px;height:${window.innerHeight}px;background:var(--background)`;
    papel.className = "app-background-copia";
    document.querySelectorAll(".app-background-layer > div").forEach(f => papel!.append(f.cloneNode()));
    rolagemBase = window.scrollY;
    topoBase = m.top - lente.top;
    copia = caixa;
    alvo.replaceChildren(papel, caixa);
    rolados.forEach(([de, para]) => { para.scrollTop = de.scrollTop; para.scrollLeft = de.scrollLeft; });
    if (performance.now() - inicio > LENTO_MS && ++lentas >= 4) { parar(); desistir(); }
  }

  /** Junta mudanças seguidas e nunca refaz mais de ~3 vezes por segundo. */
  function agendar(atraso = 160) {
    if (espera || !vivo) return;
    espera = window.setTimeout(refazer, Math.max(atraso, 320 - (performance.now() - ultima)));
  }

  function rolou(e: Event) {
    const alvoDaRolagem = e.target;
    if (alvoDaRolagem !== document && alvoDaRolagem !== window) {
      if (alvoDaRolagem instanceof Node && origem!.contains(alvoDaRolagem)) agendar(40);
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
  const tema = new MutationObserver(() => { window.clearTimeout(depois); depois = window.setTimeout(() => agendar(0), 900); });
  tema.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  const voltou = () => { if (!document.hidden) agendar(); };
  document.addEventListener("scroll", rolou, { capture: true, passive: true });
  document.addEventListener("visibilitychange", voltou);
  window.addEventListener("resize", voltou);
  refazer();
  // Uma segunda passada pega o fim das animações de entrada da tela.
  const segunda = window.setTimeout(() => agendar(0), 1400);
  const terceira = vigiarRolagem ? window.setTimeout(medirParado, 2500) : 0;

  function parar() {
    vivo = false;
    mudou.disconnect(); tamanho.disconnect(); tema.disconnect();
    document.removeEventListener("scroll", rolou, { capture: true });
    document.removeEventListener("visibilitychange", voltou);
    window.removeEventListener("resize", voltou);
    window.clearTimeout(espera); window.clearTimeout(depois); window.clearTimeout(segunda); window.clearTimeout(terceira);
    cancelAnimationFrame(quadro);
    alvo.replaceChildren();
  }
  return parar;
}
