/**
 * Motor do palco de apresentações (DOM puro, montado por um componente React).
 * Cuida de: slides e transições 3D, textos editáveis, fotos com esmaecimento,
 * diagnóstico ao vivo e valores calculados.
 */
import {
  alinhamento,
  deckDe,
  MIDIA_MAX,
  brl,
  calcularInvestimento,
  dataPorExtenso,
  diagnosticar,
  fmtNum,
  lerNumeroBR,
  PILAR_NOME,
  brlCurto,
  faixaVendas,
  preencher,
  retornoVenda,
  ritmoVendas,
  STATUS_ROTULO,
  statusDaNota,
  tokens,
  tokensAlinhamento,
  urlSegura,
} from "./calc";
import { aplicarPosicoes, Espiral, fotosEspiral, posicoesEspiral } from "./espiral";
import { LOGO_DEFS } from "./logo";
import { SLIDES, type SlideDef } from "./slides";
import { SLIDES_ALINHAMENTO } from "./slides-alinhamento";
import { SLIDES_INSTITUCIONAL } from "./slides-institucional";
import { SLIDES_MOVA } from "./slides-mova";
import { Carrossel } from "./carrossel";
import type { ApDeck } from "./types";
import type { ApDados, ApDiag, ApEdicoes, ApFoto, ApPremissas, ApResultado, Pilar } from "./types";

export interface EngineOpts {
  /** publico: assistir pelo link, sem barra de edição nem dados. */
  modo: "apresentacao" | "modelo" | "publico";
  /** Gera (ou mostra) o link público para enviar ao cliente. */
  onLink?: () => void;
  dados: ApDados;
  diag: ApDiag;
  edicoes: ApEdicoes;
  premissas: ApPremissas;
  onChange: (parte: "edicoes" | "diag") => void;
  onUpload: (arquivo: Blob, nome: string) => Promise<string>;
  onHome: () => void;
  onDados: () => void;
  onSalvarModelo?: () => void;
  onPdf?: () => void;
  /** Condição ajustada no simulador (salvar os dados). */
  onOferta?: (dados: ApDados) => void;
}

const W = 1600;
const H = 900;

const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  pdf: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  calc: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7h7M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h3.5"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  move: '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>',
  al: (p: string) => `<svg viewBox="0 0 24 24"><path d="${p}"/></svg>`,
};

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export class ApEngine {
  private root: HTMLElement;
  private o: EngineOpts;
  private el!: {
    wrap: HTMLElement;
    stage: HTMLElement;
    canvas: HTMLElement;
    title: HTMLElement;
    cnt: HTMLElement;
    prog: HTMLElement;
    save: HTMLElement;
    editBtn: HTMLElement;
    stool: HTMLElement;
    etool: HTMLElement;
    grip: HTMLElement;
    file: HTMLInputElement;
    toast: HTMLElement;
    hideBtn: HTMLElement;
    revealBtn: HTMLElement;
    mdCtl: HTMLElement;
    sim: HTMLElement;
    mdBtns: HTMLElement;
    cur: HTMLElement;
    phCtl: HTMLElement;
    phAdd: HTMLElement;
    phFade: HTMLInputElement;
    phPos: HTMLInputElement;
  };
  private idx = 0;
  private editing = false;
  private sel: HTMLElement | null = null;
  private res: ApResultado;
  private vals: Record<string, string> = {};
  private timers: number[] = [];
  private idleTimer = 0;
  private ro: ResizeObserver | null = null;
  private scale = 1;
  private uploadTarget: { tipo: "foto" } | { tipo: "midia"; slot: string; indice?: number } | null = null;
  private midiaPadrao = new Map<HTMLElement, string>();
  /** Prévia local (blob:) enquanto a imagem sobe; nunca é salva. */
  private previas: Record<string, string[]> = {};
  private fotoTemp: Record<string, ApFoto> = {};
  private off: (() => void)[] = [];
  /** Slides do tipo desta apresentação (proposta, alinhamento comercial ou institucional). */
  private slides: SlideDef[];
  /** Imagem ampliada ([data-lb]) aberta por cima do slide: lista do slide e índice atual. */
  private lb: { lista: HTMLElement[]; i: number } | null = null;
  /** Planta 3D (slide [data-planta3d] do Mova), montada na primeira entrada. */
  private planta3d: { setAtivo(v: boolean): void; destroy(): void } | null = null;
  private planta3dCarregando = false;
  private alinhamento: boolean;
  private deck: ApDeck;

  constructor(root: HTMLElement, opts: EngineOpts) {
    this.root = root;
    this.o = opts;
    this.deck = deckDe(opts.edicoes);
    this.alinhamento = this.deck === "alinhamento";
    this.slides =
      this.deck === "alinhamento" ? SLIDES_ALINHAMENTO : this.deck === "institucional" ? SLIDES_INSTITUCIONAL : this.deck === "mova" ? SLIDES_MOVA : SLIDES;
    this.res = diagnosticar(opts.diag, opts.premissas);
    this.build();
    this.recalc();
    this.go(0, true);
  }

  // ── API pública ──────────────────────────────────────────────────────────
  setDados(dados: ApDados) {
    const curId = this.current().id;
    this.o.dados = dados;
    this.el.wrap.classList.toggle("social", dados.social);
    this.markHidden();
    this.recalc();
    const ord = this.order();
    const k = ord.findIndex((s) => s.id === curId);
    this.go(k >= 0 ? k : Math.min(this.idx, ord.length - 1), true);
  }

  /**
   * Imagem definida nesta apresentação: deixa de seguir o modelo de origem.
   * No modelo não marca nada (ele é a fonte).
   */
  private propria(chave: string) {
    if (this.o.modo !== "apresentacao") return;
    const lista = new Set(this.o.edicoes.proprias ?? []);
    lista.add(chave);
    this.o.edicoes.proprias = Array.from(lista);
  }

  /** Troca as imagens de alguns espaços (ex.: fotos vindas do Instagram). */
  setMidias(parcial: Record<string, string[]>) {
    for (const [slot, urls] of Object.entries(parcial)) {
      const max = MIDIA_MAX[slot];
      if (!max) continue;
      if (urls.length) this.o.edicoes.midias[slot] = urls.slice(0, max);
      else delete this.o.edicoes.midias[slot];
      this.propria(`midia:${slot}`);
    }
    this.applyMidias();
    this.syncStool();
    this.o.onChange("edicoes");
  }

  /** Troca as respostas do diagnóstico (ex.: relidas da Análise Comercial). */
  setDiag(diag: ApDiag) {
    Object.assign(this.o.diag, diag);
    this.syncDiagInputs();
    this.recalc();
    this.enterEffects(this.current());
    this.o.onChange("diag");
  }

  /** Troca textos editáveis (chave → texto) e salva as edições. */
  setTextos(textos: Record<string, string>) {
    for (const [k, t] of Object.entries(textos)) this.patchTexto(k, { t: t || undefined }, false);
    this.el.canvas.querySelectorAll<HTMLElement>(".ed").forEach((ed) => {
      if ((ed.dataset.e as string) in textos) this.applyEd(ed);
    });
    this.o.onChange("edicoes");
  }

  setPremissas(p: ApPremissas) {
    this.o.premissas = p;
    this.recalc();
  }

  setSaveStatus(texto: string) {
    this.el.save.textContent = texto;
  }

  destroy() {
    this.planta3d?.destroy();
    this.timers.forEach((t) => window.clearTimeout(t));
    window.clearTimeout(this.idleTimer);
    this.ro?.disconnect();
    this.off.forEach((f) => f());
    this.root.innerHTML = "";
  }

  // ── Montagem ─────────────────────────────────────────────────────────────
  private build() {
    const modelo = this.o.modo === "modelo";
    const publico = this.o.modo === "publico";
    // Alinhamento comercial não tem proposta: sem simulador (o PDF é o guia de atendimento).
    const proposta = !modelo && this.deck === "proposta";
    // Institucional e Mova: sem simulador e sem PDF; "Dados" troca só o nome.
    const temPdf = !modelo && this.deck !== "institucional" && this.deck !== "mova";
    this.root.innerHTML = `${LOGO_DEFS}
    <div class="ap-root${this.alinhamento ? " deck-al" : ""}${this.deck === "institucional" ? " deck-in" : ""}${this.deck === "mova" ? " deck-mv" : ""}" tabindex="-1">
      <div class="ap-bg" aria-hidden="true"></div>
      <div class="stage"><div class="canvas"></div></div>
      <header class="dbar${publico ? " pub" : ""}">
        ${publico ? '<span class="btn-g ttl-pub"></span>' : `<button class="btn-g" data-act="home">${ICON.back}<span class="lbl">Apresentações</span></button>`}
        <div class="ttl"></div>
        <div class="grp">
          <span class="save-st"></span>
          ${publico || (modelo && this.deck !== "proposta") ? "" : `<button class="btn-g" data-act="dados">${modelo ? "Premissas" : "Dados"}</button>`}
          ${!proposta || publico ? "" : `<button class="btn-g" data-act="sim" title="Simular uma condição com o cliente">${ICON.calc}<span class="lbl">Simular</span></button>`}
          ${!temPdf || publico ? "" : `<button class="btn-g" data-act="pdf" title="${this.alinhamento ? "Baixar o guia de atendimento em PDF" : "Baixar o diagnóstico e a proposta em PDF"}">${ICON.pdf}<span class="lbl">PDF</span></button>`}
          ${modelo || publico ? "" : '<button class="btn-g lbl" data-act="as-model" hidden>Salvar como modelo</button>'}
          ${modelo || publico ? "" : `<button class="btn-g" data-act="link" title="Link para enviar ao cliente">${ICON.link}<span class="lbl">Link</span></button>`}
          ${publico ? "" : `<button class="btn-g" data-act="edit">${ICON.edit}<span class="lbl">Editar</span></button>`}
          <button class="btn-g" data-act="fs" aria-label="Tela cheia">${ICON.full}</button>
        </div>
      </header>
      <footer class="dnav">
        <button class="nb" data-act="prev" aria-label="Slide anterior">${ICON.back}</button>
        <div class="prog"><span></span></div>
        <span class="cnt"></span>
        <button class="nb" data-act="next" aria-label="Próximo slide">${ICON.next}</button>
      </footer>
      <div class="stool g" hidden>
        <strong>Foto do slide</strong>
        <button class="btn-g" data-act="ph-add">Adicionar foto</button>
        <span class="ph-ctl" hidden>
          <button class="btn-g" data-act="ph-side" data-v="l">Esquerda</button>
          <button class="btn-g" data-act="ph-side" data-v="r">Direita</button>
          <button class="btn-g" data-act="ph-side" data-v="f">Fundo</button>
          <label>Esmaecer <input type="range" min="5" max="90" data-ph="fade"></label>
          <label>Enquadrar <input type="range" min="0" max="100" data-ph="pos"></label>
          <button class="btn-g danger" data-act="ph-del">Remover</button>
        </span>
        <span class="md-ctl" hidden>
          <span class="sep"></span>
          <strong class="md-lbl">Imagens</strong>
          <span class="md-btns"></span>
          <button class="btn-g danger" data-act="md-del">Remover imagens</button>
        </span>
        <span class="sep"></span>
        <button class="btn-g" data-act="reveal" hidden title="Os cards começam apagados e aparecem quando você passa o mouse ou aperta a seta">Cards um a um</button>
        <button class="btn-g" data-act="hide-slide">Ocultar slide</button>
        <button class="btn-g" data-act="reset-slide">Restaurar textos</button>
      </div>
      <div class="etool g" hidden>
        <button class="tb" data-act="al" data-v="left" title="Alinhar à esquerda">${ICON.al("M4 6h16M4 12h10M4 18h14")}</button>
        <button class="tb" data-act="al" data-v="center" title="Centralizar">${ICON.al("M4 6h16M7 12h10M5 18h14")}</button>
        <button class="tb" data-act="al" data-v="right" title="Alinhar à direita">${ICON.al("M4 6h16M10 12h10M6 18h14")}</button>
        <button class="tb" data-act="fz" data-v="-1" title="Diminuir texto">A−</button>
        <button class="tb" data-act="fz" data-v="1" title="Aumentar texto">A+</button>
        <button class="tb wide" data-act="el-reset" title="Voltar ao texto e à posição do modelo">Restaurar</button>
      </div>
      <div class="grip" hidden title="Arraste para mover">${ICON.move}</div>
      <div class="sim" hidden>
        <form class="sim-card g" novalidate>
          <div class="sim-hd"><span class="eb">Simulador de condição</span><h3 class="sim-t"></h3></div>
          <div class="sim-grid">
            <label>Valor por mês<span class="money"><input class="fi" data-s="mensal" inputmode="numeric" autocomplete="off"></span></label>
            <label>Desconto no pagamento integral (%)<input class="fi" data-s="desconto" inputmode="decimal" autocomplete="off"></label>
            <label>Meses no integral<input class="fi" data-s="meses" inputmode="numeric" autocomplete="off"></label>
            <label>Parcelas sem juros<input class="fi" data-s="parcelas" inputmode="numeric" autocomplete="off"></label>
            <label>Participação na comissão (%)<input class="fi" data-s="comissao" inputmode="decimal" autocomplete="off" placeholder="Sem"></label>
            <label>Condição válida até<input class="fi" type="date" data-s="validade"></label>
          </div>
          <div class="sim-res">
            <div><small>No mensal</small><b data-sr="total"></b></div>
            <div><small>Integral</small><b data-sr="integral" class="sv"></b></div>
            <div><small>Economia</small><b data-sr="eco" class="ok"></b></div>
            <div><small>Parcelado</small><b data-sr="parc"></b></div>
            <div><small>Comissão</small><b data-sr="com"></b></div>
          </div>
          <div class="sim-act">
            <button type="button" class="btn-g" data-act="sim-reset">Voltar à oferta original</button>
            <span class="sp"></span>
            <button type="button" class="btn-g" data-act="sim-close">Cancelar</button>
            <button type="submit" class="sim-ok">Confirmar condição</button>
          </div>
        </form>
      </div>
      <div class="lb" hidden role="dialog" aria-label="Imagem ampliada">
        <button class="lb-b lb-x" data-act="lb-x" aria-label="Fechar">${ICON.x}</button>
        <button class="lb-b lb-p" data-act="lb-prev" aria-label="Anterior">${ICON.back}</button>
        <figure><img alt=""><figcaption></figcaption></figure>
        <button class="lb-b lb-n" data-act="lb-next" aria-label="Próxima">${ICON.next}</button>
      </div>
      <div class="cur" aria-hidden="true"></div>
      <input type="file" accept="image/*" hidden>
      <div class="toast" role="status"></div>
    </div>`;

    const q = <T extends HTMLElement>(s: string) => this.root.querySelector(s) as T;
    this.el = {
      wrap: q(".ap-root"),
      stage: q(".stage"),
      canvas: q(".canvas"),
      title: q(".ttl"),
      cnt: q(".cnt"),
      prog: q(".prog span"),
      save: q(".save-st"),
      editBtn: q('[data-act="edit"]'),
      stool: q(".stool"),
      etool: q(".etool"),
      grip: q(".grip"),
      file: q('input[type="file"]'),
      toast: q(".toast"),
      hideBtn: q('[data-act="hide-slide"]'),
      revealBtn: q('[data-act="reveal"]'),
      mdCtl: q(".md-ctl"),
      sim: q(".sim"),
      mdBtns: q(".md-btns"),
      cur: q(".cur"),
      phCtl: q(".ph-ctl"),
      phAdd: q('[data-act="ph-add"]'),
      phFade: q('[data-ph="fade"]'),
      phPos: q('[data-ph="pos"]'),
    };

    this.el.canvas.innerHTML = this.slides.map(
      (s) => `<section class="sl${s.claro ? " claro" : ""}" data-id="${s.id}" aria-label="${esc(s.nome)}"><div class="ph" hidden></div>${s.html}</section>`,
    ).join("");

    this.el.canvas.querySelectorAll<HTMLElement>(".ed").forEach((ed) => this.applyEd(ed));
    this.slides.forEach((s) => this.applyFoto(s.id));
    this.el.canvas.querySelectorAll<HTMLElement>("[data-midia]").forEach((box) => this.midiaPadrao.set(box, box.innerHTML));
    this.el.wrap.classList.toggle("social", this.o.dados.social);
    this.applyMidias();
    this.syncDiagInputs();
    this.bind();
  }

  private bind() {
    const { wrap, stage, canvas } = this.el;
    const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement | Window | Document, ev: K | string, fn: (e: never) => void, opt?: AddEventListenerOptions) => {
      t.addEventListener(ev, fn as EventListener, opt);
      this.off.push(() => t.removeEventListener(ev, fn as EventListener, opt));
    };

    // Escala do palco
    const fit = () => {
      const r = stage.getBoundingClientRect();
      this.scale = Math.min(r.width / W, r.height / H) || 1;
      canvas.style.setProperty("--s", String(this.scale));
      this.placeTools();
    };
    this.ro = new ResizeObserver(fit);
    this.ro.observe(stage);
    fit();

    // Parallax e barra que some
    // Ganho do mouse: os elementos 3D giram e deslocam mais que a posição pura (-1 a 1).
    const GANHO = 1.8;
    on(stage, "pointermove", (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      canvas.style.setProperty("--mx", (nx * GANHO).toFixed(3));
      canvas.style.setProperty("--my", (ny * GANHO).toFixed(3));
    });

    // Capa com 2 fotos: de tempos em tempos a de trás vem para a frente.
    const ciclo = window.setInterval(() => this.girarCapa(), 3600);
    this.off.push(() => window.clearInterval(ciclo));

    // Cronômetros ([data-relogio]): contam desde que o slide entrou, a partir dos
    // segundos indicados no atributo, e recomeçam a cada 5 minutos.
    const relogio = window.setInterval(() => {
      if (document.hidden) return;
      const sl = this.slideEl(this.current().id);
      if (!sl) return;
      const ini = Number(sl.dataset.ini) || Date.now();
      sl.querySelectorAll<HTMLElement>("[data-relogio]").forEach((el) => {
        const t = (Math.floor((Date.now() - ini) / 1000) + (Number(el.dataset.relogio) || 0)) % 300;
        el.textContent = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
      });
    }, 500);
    this.off.push(() => window.clearInterval(relogio));

    // Capa com 3 ou mais fotos (proposta ou institucional): espiral infinita, girando com o mouse.
    const espiral = new Espiral();
    const semMovimento = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let rafEsp = 0;
    const loopEsp = (t: number) => {
      rafEsp = requestAnimationFrame(loopEsp);
      const box = !document.hidden ? this.slideEl(this.current().id)?.querySelector<HTMLElement>('[data-midia="capa"].espiral') : null;
      if (!box) return espiral.parar();
      const cards = Array.from(box.querySelectorAll<HTMLElement>(".esp-card"));
      const mx = parseFloat(canvas.style.getPropertyValue("--mx")) || 0;
      espiral.quadro(cards, t, mx, !this.editing && !semMovimento?.matches);
    };
    rafEsp = requestAnimationFrame(loopEsp);
    this.off.push(() => cancelAnimationFrame(rafEsp));

    // Depoimentos da institucional: carrossel em anel. Gira sozinho, para com o
    // mouse sobre um cartão, arrasta para frente ou para trás, clique traz para a frente.
    const carrosseis = new WeakMap<HTMLElement, Carrossel>();
    const carrosselDe = (box: HTMLElement) => {
      let c = carrosseis.get(box);
      if (!c) {
        c = new Carrossel(box.querySelector<HTMLElement>(".in-car-spin") as HTMLElement, Array.from(box.querySelectorAll<HTMLElement>(".in-card")));
        carrosseis.set(box, c);
      }
      return c;
    };
    let rafCar = 0;
    let boxAtual: HTMLElement | null = null;
    const loopCar = (t: number) => {
      rafCar = requestAnimationFrame(loopCar);
      const box = document.hidden ? null : (this.slideEl(this.current().id)?.querySelector<HTMLElement>(".in-car") ?? null);
      if (box !== boxAtual) {
        boxAtual = box;
        if (box) carrosselDe(box).retomar();
      }
      if (box) carrosselDe(box).quadro(t, !this.editing && !semMovimento?.matches);
    };
    rafCar = requestAnimationFrame(loopCar);
    this.off.push(() => cancelAnimationFrame(rafCar));
    let arrasteCar: { box: HTMLElement; id: number } | null = null;
    on(canvas, "pointerover", (e: PointerEvent) => {
      const card = (e.target as HTMLElement).closest?.(".in-card");
      const box = card?.closest<HTMLElement>(".in-car");
      if (box) carrosselDe(box).setSobre(true);
    });
    on(canvas, "pointerout", (e: PointerEvent) => {
      const box = (e.target as HTMLElement).closest?.<HTMLElement>(".in-car");
      if (!box || arrasteCar) return;
      if (!(e.relatedTarget as HTMLElement | null)?.closest?.(".in-card")) carrosselDe(box).setSobre(false);
    });
    // Deslizar com o dedo passa os slides (celular e tablet). Ignora quando o
    // toque começa num controle próprio (carrossel, planta 3D, imagem ampliada,
    // campos) ou no modo edição.
    let swipe: { id: number; x: number; y: number; t: number } | null = null;
    on(wrap, "pointerdown", (e: PointerEvent) => {
      if (e.pointerType === "mouse" || this.editing || this.lb) return;
      const alvo = e.target as HTMLElement;
      if (alvo.closest(".in-car, .p3d, .lb, .sim, input, textarea, select, button, [contenteditable]")) return;
      swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    });
    on(wrap, "pointerup", (e: PointerEvent) => {
      if (!swipe || e.pointerId !== swipe.id) return;
      const dx = e.clientX - swipe.x;
      const dy = e.clientY - swipe.y;
      const dt = e.timeStamp - swipe.t;
      swipe = null;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.3 || dt > 900) return;
      if (dx < 0) this.next();
      else this.go(this.idx - 1);
    });
    // Se o navegador tomar o gesto (pointercancel), ainda decide pelo touchend.
    on(wrap, "pointercancel", () => undefined);
    on(wrap, "touchend", (e: TouchEvent) => {
      if (!swipe) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - swipe.x;
      const dy = t.clientY - swipe.y;
      const dt = e.timeStamp - swipe.t;
      swipe = null;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.3 || dt > 900) return;
      if (dx < 0) this.next();
      else this.go(this.idx - 1);
    });
    on(canvas, "pointerdown", (e: PointerEvent) => {
      const box = (e.target as HTMLElement).closest<HTMLElement>(".in-car");
      if (!box || this.editing) return;
      e.preventDefault();
      box.setPointerCapture?.(e.pointerId);
      arrasteCar = { box, id: e.pointerId };
      carrosselDe(box).inicio(e.clientX / this.scale, e.timeStamp);
    });
    on(canvas, "pointermove", (e: PointerEvent) => {
      if (arrasteCar && e.pointerId === arrasteCar.id) carrosselDe(arrasteCar.box).mover(e.clientX / this.scale, e.timeStamp);
    });
    const soltarCar = (e: PointerEvent) => {
      if (!arrasteCar || e.pointerId !== arrasteCar.id) return;
      const c = carrosselDe(arrasteCar.box);
      if (c.fim()) {
        const card = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".in-card");
        if (card) c.irPara(Number(card.style.getPropertyValue("--c")) || 0);
      }
      if (e.pointerType !== "mouse") c.setSobre(false);
      arrasteCar = null;
    };
    on(canvas, "pointerup", soltarCar);
    on(canvas, "pointercancel", soltarCar);
    // Cursor de vidro
    const cur = this.el.cur;
    let cx = -100;
    let cy = -100;
    let tx = -100;
    let ty = -100;
    let raf = 0;
    const loop = () => {
      cx += (tx - cx) * 0.35;
      cy += (ty - cy) * 0.35;
      cur.style.transform = `translate3d(${cx - 15}px, ${cy - 15}px, 0)`;
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.3 ? requestAnimationFrame(loop) : 0;
    };
    on(wrap, "pointermove", (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = e.clientX;
      ty = e.clientY;
      cur.classList.add("vis");
      const alvo = e.target as HTMLElement;
      cur.classList.toggle("big", !!alvo.closest("button, a, input, .seg button, .ed"));
      if (!raf) raf = requestAnimationFrame(loop);
    });
    on(wrap, "pointerleave", () => cur.classList.remove("vis"));
    on(wrap, "pointerdown", () => cur.classList.add("down"));
    on(window, "pointerup", () => cur.classList.remove("down"));
    this.off.push(() => cancelAnimationFrame(raf));

    const wake = () => {
      wrap.classList.remove("idle");
      window.clearTimeout(this.idleTimer);
      if (!this.editing) this.idleTimer = window.setTimeout(() => wrap.classList.add("idle"), 2800);
    };
    on(wrap, "pointermove", wake);
    wake();

    // Botões
    on(wrap, "click", (e: MouseEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
      if (!b || !wrap.contains(b)) {
        if (this.editing && !(e.target as HTMLElement).closest(".ed,.etool,.grip,.stool")) this.select(null);
        return;
      }
      this.action(b.dataset.act as string, b.dataset.v, b);
    });

    // Teclado
    on(window, "keydown", (e: KeyboardEvent) => {
      if (!this.root.isConnected || document.querySelector(".lc-modal-backdrop, [data-ap-modal]")) return;
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
      if (!this.el.sim.hidden) {
        if (e.key === "Escape") this.fecharSim();
        return;
      }
      if (this.lb) {
        if (e.key === "Escape") this.fecharLb();
        else if (["ArrowRight", " ", "PageDown"].includes(e.key)) this.passoLb(1);
        else if (["ArrowLeft", "PageUp"].includes(e.key)) this.passoLb(-1);
        e.preventDefault();
        return;
      }
      if (e.key === "Escape") {
        if (typing) (t as HTMLElement).blur();
        else if (this.editing) this.toggleEdit(false);
        return;
      }
      if (typing) return;
      if (["ArrowRight", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        this.next();
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        this.go(this.idx - 1);
      } else if (e.key === "Home") this.go(0);
      else if (e.key === "End") this.go(this.order().length - 1);
      else if (e.key.toLowerCase() === "f") this.fullscreen();
      else if (e.key.toLowerCase() === "e" && this.o.modo !== "publico") this.toggleEdit();
    });

    // Imagem ampliada: clique numa imagem marcada abre por cima do slide.
    on(canvas, "click", (e: MouseEvent) => {
      const alvo = (e.target as HTMLElement).closest<HTMLElement>("[data-lb]");
      if (!alvo || this.editing) return;
      e.preventDefault();
      this.abrirLb(alvo);
    });

    // Diagnóstico ao vivo
    on(canvas, "input", (e: Event) => {
      const t = e.target as HTMLInputElement;
      const campo = t.dataset.d as keyof ApDiag | undefined;
      if (!campo) return;
      if (t.type === "range") {
        (this.o.diag[campo] as number | null) = Number(t.value);
      } else {
        const digitos = t.value.replace(/\D/g, "").slice(0, 13);
        const n = digitos ? Number(digitos) : null;
        (this.o.diag[campo] as number | null) = n;
        t.value = n === null ? "" : fmtNum(n);
      }
      this.recalc();
      this.o.onChange("diag");
    });
    on(canvas, "click", (e: MouseEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".seg button");
      if (!b) return;
      const campo = (b.parentElement as HTMLElement).dataset.d as keyof ApDiag;
      const atual = this.o.diag[campo];
      (this.o.diag[campo] as string | null) = atual === b.dataset.val ? null : (b.dataset.val as string);
      this.syncDiagInputs();
      this.recalc();
      this.o.onChange("diag");
    });

    // Edição de texto
    on(canvas, "focusin", (e: FocusEvent) => {
      const ed = (e.target as HTMLElement).closest<HTMLElement>(".ed");
      if (!ed || !this.editing) return;
      ed.textContent = this.raw(ed);
      this.select(ed);
    });
    on(canvas, "focusout", (e: FocusEvent) => {
      const ed = (e.target as HTMLElement).closest<HTMLElement>(".ed");
      if (ed) this.applyEd(ed);
    });
    on(canvas, "input", (e: Event) => {
      const ed = (e.target as HTMLElement).closest<HTMLElement>(".ed");
      if (!ed || !this.editing) return;
      const key = ed.dataset.e as string;
      const t = ed.innerText.replace(/\n$/, "");
      this.patchTexto(key, { t: t === ed.dataset.def ? undefined : t });
      this.placeTools();
    });
    on(canvas, "paste", (e: ClipboardEvent) => {
      if (!(e.target as HTMLElement).closest(".ed")) return;
      e.preventDefault();
      const text = e.clipboardData?.getData("text/plain") ?? "";
      document.execCommand("insertText", false, text);
    });
    on(canvas, "pointerdown", (e: PointerEvent) => {
      if (!this.editing) return;
      const ed = (e.target as HTMLElement).closest<HTMLElement>(".ed");
      if (ed) this.select(ed);
    });

    // Mover elemento
    let drag: { x: number; y: number; ox: number; oy: number } | null = null;
    on(this.el.grip, "pointerdown", (e: PointerEvent) => {
      if (!this.sel) return;
      e.preventDefault();
      const cur = this.o.edicoes.textos[this.sel.dataset.e as string] ?? {};
      drag = { x: e.clientX, y: e.clientY, ox: cur.x ?? 0, oy: cur.y ?? 0 };
      this.el.grip.setPointerCapture(e.pointerId);
    });
    on(this.el.grip, "pointermove", (e: PointerEvent) => {
      if (!drag || !this.sel) return;
      const x = Math.round(drag.ox + (e.clientX - drag.x) / this.scale);
      const y = Math.round(drag.oy + (e.clientY - drag.y) / this.scale);
      this.patchTexto(this.sel.dataset.e as string, { x: x || undefined, y: y || undefined }, false);
      this.sel.style.translate = `${x}px ${y}px`;
      this.placeTools();
    });
    on(this.el.grip, "pointerup", () => {
      if (drag) this.o.onChange("edicoes");
      drag = null;
    });

    // Fotos
    on(this.el.file, "change", async () => {
      const arquivos = Array.from(this.el.file.files ?? []);
      this.el.file.value = "";
      const alvo = this.uploadTarget;
      if (!arquivos.length || !alvo) return;
      const id = this.current().id;
      // A imagem aparece na hora (prévia local) e sobe em segundo plano; quando a
      // versão do servidor carrega, a prévia é trocada por ela e a edição é salva.
      const locais: string[] = [];
      try {
        if (alvo.tipo === "foto") {
          const f = arquivos[0];
          const local = URL.createObjectURL(f);
          locais.push(local);
          const atual = this.o.edicoes.fotos[id];
          this.fotoTemp[id] = { src: local, lado: atual?.lado ?? "r", fade: atual?.fade ?? 45, pos: atual?.pos ?? 50 };
          this.applyFoto(id);
          this.toast("Enviando foto…");
          const src = await this.enviar(f, 2200);
          await precarregar(src);
          this.o.edicoes.fotos[id] = { ...this.fotoTemp[id], src };
          this.propria(`foto:${id}`);
          delete this.fotoTemp[id];
          this.applyFoto(id);
          this.toast("Foto salva");
        } else {
          const slot = alvo.slot;
          const indice = alvo.indice;
          const max = MIDIA_MAX[slot] ?? 1;
          const lista = arquivos.slice(0, indice === undefined ? max : 1);
          // Landing: a prévia já sai cortada (sem faixas laterais), igual ao que sobe.
          const prontos = slot === "landing" ? await Promise.all(lista.map((f) => this.preparar(f, 0))) : null;
          (prontos ?? lista).forEach((f) => locais.push(URL.createObjectURL(f)));
          const base = [...(this.o.edicoes.midias[slot] ?? [])];
          // Sem posição definida, as novas entram depois das que já existem (até o máximo).
          const montar = (novas: string[]) => {
            if (indice === undefined) return [...base, ...novas].slice(-max);
            const a = [...base];
            if (indice > a.length) a.length = indice;
            a[indice] = novas[0];
            return Array.from(a, (u) => u ?? novas[0]);
          };
          this.previas[slot] = montar(locais);
          this.applyMidias();
          this.syncStool();
          this.toast(lista.length > 1 ? `Enviando ${lista.length} imagens…` : "Enviando imagem…");
          const urls = await Promise.all(lista.map((f, i) => (prontos ? this.subir(prontos[i], f.name) : this.enviar(f, 1800))));
          await Promise.all(urls.map((u) => precarregar(u)));
          this.o.edicoes.midias[slot] = montar(urls);
          this.propria(`midia:${slot}`);
          delete this.previas[slot];
          this.applyMidias();
          this.toast(urls.length > 1 ? "Imagens salvas" : "Imagem salva");
        }
        this.syncStool();
        this.o.onChange("edicoes");
      } catch (err) {
        if (alvo.tipo === "foto") delete this.fotoTemp[id];
        else delete this.previas[alvo.slot];
        this.applyFoto(id);
        this.applyMidias();
        this.syncStool();
        this.toast(err instanceof Error ? err.message : "Não foi possível enviar a imagem");
      } finally {
        window.setTimeout(() => locais.forEach((u) => URL.revokeObjectURL(u)), 1000);
      }
    });
    const phRange = (k: "fade" | "pos", input: HTMLInputElement) => {
      on(input, "input", () => {
        const foto = this.o.edicoes.fotos[this.current().id];
        if (!foto) return;
        foto[k] = Number(input.value);
        this.applyFoto(this.current().id);
      });
      on(input, "change", () => {
        this.propria(`foto:${this.current().id}`);
        this.o.onChange("edicoes");
      });
    };
    phRange("fade", this.el.phFade);
    phRange("pos", this.el.phPos);

    on(document, "fullscreenchange", () => fit());

    // Simulador
    const form = this.el.sim.querySelector("form") as HTMLFormElement;
    on(form, "input", (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (t.dataset.s === "mensal" || t.dataset.s === "meses" || t.dataset.s === "parcelas") {
        const dig = t.value.replace(/\D/g, "").slice(0, 10);
        t.value = dig ? fmtNum(Number(dig)) : "";
      }
      this.previewSim();
    });
    on(form, "submit", (e: Event) => {
      e.preventDefault();
      this.confirmarSim();
    });
    on(this.el.sim, "pointerdown", (e: PointerEvent) => {
      if (e.target === this.el.sim) this.fecharSim();
    });
  }

  private action(act: string, v: string | undefined, b: HTMLElement) {
    const id = this.current().id;
    switch (act) {
      case "home":
        this.o.onHome();
        break;
      case "lb-x":
        this.fecharLb();
        break;
      case "lb-prev":
        this.passoLb(-1);
        break;
      case "lb-next":
        this.passoLb(1);
        break;
      case "dados":
        this.o.onDados();
        break;
      case "as-model":
        this.o.onSalvarModelo?.();
        break;
      case "link":
        this.o.onLink?.();
        break;
      case "edit":
        this.toggleEdit();
        break;
      case "fs":
        this.fullscreen();
        break;
      case "prev":
        this.go(this.idx - 1);
        break;
      case "next":
        this.next();
        break;
      case "pdf":
        this.o.onPdf?.();
        break;
      case "sim":
        this.abrirSim();
        break;
      case "sim-close":
        this.fecharSim();
        break;
      case "sim-reset":
        this.resetSim();
        break;
      case "reveal": {
        const lista = this.o.edicoes.revelar;
        const i = lista.indexOf(id);
        if (i >= 0) lista.splice(i, 1);
        else lista.push(id);
        this.syncStool();
        this.o.onChange("edicoes");
        this.toast(i >= 0 ? "Cards aparecem juntos neste slide" : "Cards aparecem um a um neste slide");
        break;
      }
      case "al":
        if (this.sel) {
          this.patchTexto(this.sel.dataset.e as string, { a: v as "left" | "center" | "right" });
          this.applyEd(this.sel, true);
        }
        break;
      case "fz":
        if (this.sel) {
          const key = this.sel.dataset.e as string;
          const s = Math.min(3, Math.max(0.4, Math.round(((this.o.edicoes.textos[key]?.s ?? 1) + Number(v) * 0.08) * 100) / 100));
          this.patchTexto(key, { s: s === 1 ? undefined : s });
          this.applyEd(this.sel, true);
          this.placeTools();
        }
        break;
      case "el-reset":
        if (this.sel) {
          delete this.o.edicoes.textos[this.sel.dataset.e as string];
          this.applyEd(this.sel);
          this.o.onChange("edicoes");
          this.placeTools();
        }
        break;
      case "reset-slide": {
        const sl = this.slideEl(id);
        sl.querySelectorAll<HTMLElement>(".ed").forEach((ed) => {
          delete this.o.edicoes.textos[ed.dataset.e as string];
          this.applyEd(ed);
        });
        this.select(null);
        this.o.onChange("edicoes");
        break;
      }
      case "hide-slide": {
        const oc = this.o.edicoes.ocultos;
        const i = oc.indexOf(id);
        if (i >= 0) oc.splice(i, 1);
        else oc.push(id);
        this.markHidden();
        this.syncStool();
        this.o.onChange("edicoes");
        break;
      }
      case "ph-add":
        this.uploadTarget = { tipo: "foto" };
        this.el.file.multiple = false;
        this.el.file.click();
        break;
      case "md-up": {
        const slot = this.slides.find((x) => x.id === id)?.midia;
        if (!slot) break;
        const indice = b.dataset.i === undefined ? undefined : Number(b.dataset.i);
        this.uploadTarget = { tipo: "midia", slot, indice };
        this.el.file.multiple = indice === undefined && (MIDIA_MAX[slot] ?? 1) > 1;
        this.el.file.click();
        break;
      }
      case "md-del": {
        const slot = this.slides.find((x) => x.id === id)?.midia;
        if (!slot) break;
        delete this.o.edicoes.midias[slot];
        this.propria(`midia:${slot}`);
        this.applyMidias();
        this.syncStool();
        this.o.onChange("edicoes");
        break;
      }
      case "md-rm": {
        // Remove só uma imagem (criativos, um a um).
        const slot = this.slides.find((x) => x.id === id)?.midia;
        const i = Number(b.dataset.i);
        const lista = slot ? [...(this.o.edicoes.midias[slot] ?? [])] : [];
        if (!slot || !Number.isInteger(i) || i < 0 || i >= lista.length) break;
        lista.splice(i, 1);
        if (lista.length) this.o.edicoes.midias[slot] = lista;
        else delete this.o.edicoes.midias[slot];
        this.propria(`midia:${slot}`);
        this.applyMidias();
        this.syncStool();
        this.o.onChange("edicoes");
        break;
      }
      case "ph-side": {
        const foto = this.o.edicoes.fotos[id];
        if (foto && v) {
          foto.lado = v as ApFoto["lado"];
          this.propria(`foto:${id}`);
          this.applyFoto(id);
          this.syncStool();
          this.o.onChange("edicoes");
        }
        break;
      }
      case "ph-del":
        delete this.o.edicoes.fotos[id];
        this.propria(`foto:${id}`);
        this.applyFoto(id);
        this.syncStool();
        this.o.onChange("edicoes");
        break;
      default:
        void b;
    }
  }

  // ── Navegação ────────────────────────────────────────────────────────────
  private order() {
    return this.slides.filter((s) => this.editing || (!this.o.edicoes.ocultos.includes(s.id) && (!s.social || this.o.dados.social)));
  }

  private current() {
    const ord = this.order();
    return ord[Math.min(this.idx, ord.length - 1)] ?? this.slides[0];
  }

  private slideEl(id: string) {
    return this.el.canvas.querySelector(`.sl[data-id="${id}"]`) as HTMLElement;
  }

  go(i: number, instant = false) {
    if (this.lb) this.fecharLb();
    const ord = this.order();
    const n = Math.max(0, Math.min(ord.length - 1, i));
    const prevId = this.current().id;
    this.idx = n;
    const cur = ord[n];
    const pos = new Map(ord.map((s, k) => [s.id, k]));
    this.el.canvas.querySelectorAll<HTMLElement>(".sl").forEach((sl) => {
      const k = pos.get(sl.dataset.id as string);
      sl.classList.toggle("on", sl.dataset.id === cur.id);
      sl.classList.toggle("past", k !== undefined && k < n);
      if (sl.dataset.id !== cur.id) this.leaveEffects(sl);
    });
    // Slides claros: o fundo do palco clareia aos poucos (transição no CSS).
    this.el.canvas.closest(".ap-root")?.classList.toggle("claro", !!cur.claro);
    if (instant) this.el.canvas.querySelectorAll(".sl").forEach((sl) => ((sl as HTMLElement).style.transition = "none"));
    if (instant) requestAnimationFrame(() => this.el.canvas.querySelectorAll(".sl").forEach((sl) => ((sl as HTMLElement).style.transition = "")));
    this.el.cnt.textContent = `${n + 1} / ${ord.length}`;
    this.el.prog.style.width = `${((n + 1) / ord.length) * 100}%`;
    const nome = this.o.modo === "modelo" ? "Modelo" : this.o.dados.cliente || "Apresentação";
    this.el.title.innerHTML = `<b>${esc(nome)}</b> · ${esc(cur.nome)}`;
    this.select(null);
    this.syncStool();
    if (prevId !== cur.id || instant) this.enterEffects(cur);
  }

  // ── Imagem ampliada ──────────────────────────────────────────────────────
  private abrirLb(el: HTMLElement) {
    const sl = el.closest<HTMLElement>(".sl");
    if (!sl) return;
    const lista = Array.from(sl.querySelectorAll<HTMLElement>("[data-lb]"));
    this.lb = { lista, i: Math.max(0, lista.indexOf(el)) };
    this.el.wrap.classList.add("lb-on");
    this.mostrarLb();
  }

  private mostrarLb() {
    if (!this.lb) return;
    const el = this.lb.lista[this.lb.i];
    const lb = this.root.querySelector<HTMLElement>(".lb");
    if (!el || !lb) return;
    const img = lb.querySelector("img") as HTMLImageElement;
    const src = el.dataset.lbSrc || el.querySelector("img")?.src || "";
    img.src = src;
    const cap = el.dataset.lb || el.querySelector("figcaption, .mv-lg")?.textContent || el.querySelector("img")?.alt || "";
    (lb.querySelector("figcaption") as HTMLElement).textContent = cap.trim();
    lb.classList.toggle("so", this.lb.lista.length < 2);
    lb.hidden = false;
    lb.classList.remove("in");
    void lb.offsetWidth;
    lb.classList.add("in");
  }

  private passoLb(d: number) {
    if (!this.lb) return;
    const n = this.lb.lista.length;
    this.lb.i = (this.lb.i + d + n) % n;
    this.mostrarLb();
  }

  private fecharLb() {
    this.lb = null;
    const lb = this.root.querySelector<HTMLElement>(".lb");
    if (lb) lb.hidden = true;
    this.el.wrap.classList.remove("lb-on");
    this.el.wrap.focus();
  }

  // ── Simulador de condição ────────────────────────────────────────────────
  private simInput(k: string) {
    return this.el.sim.querySelector(`[data-s="${k}"]`) as HTMLInputElement;
  }

  private lerSim() {
    const n = (k: string) => lerNumeroBR(this.simInput(k).value.replace(/[^\d,.]/g, "")) ?? 0;
    const dig = (k: string) => Number(this.simInput(k).value.replace(/\D/g, "")) || 0;
    return {
      mensal: dig("mensal"),
      desconto: Math.min(90, Math.max(0, n("desconto"))),
      meses: Math.max(1, Math.min(36, dig("meses") || 1)),
      parcelas: Math.max(1, Math.min(24, dig("parcelas") || 1)),
      comissao: Math.min(100, Math.max(0, n("comissao"))),
      validade: /^\d{4}-\d{2}-\d{2}$/.test(this.simInput("validade").value) ? this.simInput("validade").value : "",
    };
  }

  private abrirSim() {
    const d = this.o.dados;
    (this.el.sim.querySelector(".sim-t") as HTMLElement).textContent = `Condição para a ${d.cliente || "Cliente"}`;
    this.simInput("mensal").value = d.mensal ? fmtNum(Math.round(d.mensal)) : "";
    this.simInput("desconto").value = d.desconto ? fmtNum(d.desconto, 1) : "";
    this.simInput("meses").value = String(d.meses);
    this.simInput("parcelas").value = String(d.parcelas);
    this.simInput("comissao").value = d.comissao ? fmtNum(d.comissao, 1) : "";
    this.simInput("validade").value = d.validade;
    (this.el.sim.querySelector('[data-act="sim-reset"]') as HTMLElement).hidden = !d.ofertaOriginal;
    this.previewSim();
    this.el.sim.hidden = false;
    this.el.wrap.classList.add("sim-on");
    requestAnimationFrame(() => this.simInput("mensal").focus());
  }

  private fecharSim() {
    this.el.sim.hidden = true;
    this.el.wrap.classList.remove("sim-on");
    this.el.wrap.focus();
  }

  private previewSim() {
    const inv = calcularInvestimento(this.lerSim());
    const set = (k: string, v: string) => ((this.el.sim.querySelector(`[data-sr="${k}"]`) as HTMLElement).textContent = v);
    set("total", `${inv.meses}x ${brl(inv.mensal)} = ${brl(inv.totalMensal)}`);
    set("integral", brl(inv.integral));
    set("eco", inv.economia > 0 ? `${brl(inv.economia)} (${fmtNum(inv.desconto, 1)}%)` : "—");
    set("parc", inv.parcelas > 1 ? `${inv.parcelas}x de ${brl(inv.parcela, true)}` : "À vista");
    const com = this.lerSim().comissao;
    set("com", com > 0 ? `+ ${fmtNum(com, 1)}%` : "Sem");
  }

  private aplicarOferta(dados: ApDados) {
    this.fecharSim();
    this.setDados(dados);
    this.o.onOferta?.(dados);
    const ord = this.order();
    const k = ord.findIndex((s) => s.id === "investimento");
    if (k >= 0) this.go(k);
  }

  private confirmarSim() {
    const novo = this.lerSim();
    if (!novo.mensal) {
      this.toast("Informe o valor por mês");
      return;
    }
    const d = this.o.dados;
    const original = d.ofertaOriginal ?? { mensal: d.mensal, desconto: d.desconto, meses: d.meses, parcelas: d.parcelas, comissao: d.comissao, validade: d.validade };
    this.aplicarOferta({ ...d, ...novo, ofertaAjustada: true, ofertaOriginal: original });
    this.toast("Condição atualizada");
  }

  private resetSim() {
    const o = this.o.dados.ofertaOriginal;
    if (!o) return;
    this.aplicarOferta({ ...this.o.dados, ...o, ofertaAjustada: false, ofertaOriginal: null });
    this.toast("Oferta original de volta");
  }

  /** Avança: primeiro revela o próximo card apagado do slide, depois troca de slide. */
  next() {
    const sl = this.slideEl(this.current().id);
    const pendente = sl?.querySelector<HTMLElement>("[data-r].rv-h");
    if (pendente && !this.editing) this.reveal(pendente);
    else this.go(this.idx + 1);
  }

  private reveal(el: HTMLElement) {
    el.classList.remove("rv-h");
    el.classList.add("rv-in");
  }

  private prepararRevelacao(sl: HTMLElement) {
    const ligado = !this.editing && this.o.edicoes.revelar.includes(sl.dataset.id as string);
    sl.querySelectorAll<HTMLElement>("[data-r]").forEach((u) => {
      u.classList.remove("rv-in");
      u.classList.toggle("rv-h", ligado);
    });
  }

  private fullscreen() {
    const d = document as Document & { webkitFullscreenElement?: Element };
    if (d.fullscreenElement || d.webkitFullscreenElement) document.exitFullscreen?.().catch(() => undefined);
    else this.el.wrap.requestFullscreen?.().catch(() => this.toast("O navegador bloqueou a tela cheia"));
  }

  // ── Edição ───────────────────────────────────────────────────────────────
  toggleEdit(force?: boolean) {
    if (this.o.modo === "publico") return;
    const curId = this.current().id;
    this.editing = force ?? !this.editing;
    this.el.wrap.classList.toggle("editing", this.editing);
    this.el.wrap.classList.remove("idle");
    this.el.editBtn.classList.toggle("on", this.editing);
    (this.el.editBtn.querySelector(".lbl") as HTMLElement).textContent = this.editing ? "Concluir edição" : "Editar";
    const asModel = this.root.querySelector<HTMLElement>('[data-act="as-model"]');
    if (asModel) asModel.hidden = !this.editing;
    this.el.stool.hidden = !this.editing;
    this.el.canvas.querySelectorAll<HTMLElement>(".ed").forEach((ed) => {
      if (this.editing) ed.setAttribute("contenteditable", "plaintext-only");
      else ed.removeAttribute("contenteditable");
    });
    if (!this.editing) {
      this.select(null);
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    this.markHidden();
    this.el.canvas.querySelectorAll<HTMLElement>(".sl").forEach((sl) => this.prepararRevelacao(sl));
    const ord = this.order();
    const k = ord.findIndex((s) => s.id === curId);
    this.go(k >= 0 ? k : Math.min(this.idx, ord.length - 1));
  }

  private markHidden() {
    this.el.canvas.querySelectorAll<HTMLElement>(".sl").forEach((sl) => {
      const id = sl.dataset.id as string;
      const soSocial = !!this.slides.find((x) => x.id === id)?.social && !this.o.dados.social;
      sl.classList.toggle("hid-mark", this.editing && this.o.edicoes.ocultos.includes(id));
      sl.classList.toggle("soc-mark", this.editing && soSocial && !this.o.edicoes.ocultos.includes(id));
    });
  }

  /** Reduz no navegador (max 0 = landing: pela largura, cortando faixas laterais lisas). */
  private async preparar(f: File, max: number): Promise<Blob> {
    // JPG/WebP leves sobem como estão.
    const leve = max > 0 && /^image\/(jpeg|webp)$/.test(f.type) && f.size < 450_000;
    return leve ? f : max ? shrink(f, max, 0.86) : shrinkLargura(f, 1400, 0.85);
  }

  private async subir(blob: Blob, nomeOriginal: string) {
    const ext = blob.type === "image/webp" ? ".webp" : blob.type === "image/png" ? ".png" : ".jpg";
    const src = await this.o.onUpload(blob, nomeOriginal.replace(/\.[a-z0-9]+$/i, "") + ext);
    const safe = urlSegura(src);
    if (!safe) throw new Error("Endereço de imagem inválido");
    return safe;
  }

  private async enviar(f: File, max: number) {
    return this.subir(await this.preparar(f, max), f.name);
  }

  private girarCapa() {
    if (this.editing || document.hidden || this.current().id !== "capa") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const box = this.slideEl("capa")?.querySelector<HTMLElement>('[data-midia="capa"]');
    if (!box || box.querySelectorAll(".pfoto").length < 2) return;
    const tras = box.querySelector<HTMLElement>(".p-1");
    const meio = box.querySelector<HTMLElement>(".p-2");
    const frente = box.querySelector<HTMLElement>(".p-3");
    if (!tras || !meio || !frente) return;
    // A troca de classe move as outras duas (transição do CSS). A de trás faz um
    // arco pela direita, longe do texto, por Web Animations: assim a flutuação
    // contínua (animação CSS) não reinicia e o card não dá salto ao chegar.
    const cs = getComputedStyle(this.el.canvas);
    const mx = parseFloat(cs.getPropertyValue("--mx")) || 0;
    const my = parseFloat(cs.getPropertyValue("--my")) || 0;
    const pos = (px: number, py: number, pz: number, pk: number, extra = "") =>
      `translate3d(${px + mx * pk}px, ${py + my * pk * 0.7}px, ${pz}px)${extra}`;
    frente.classList.replace("p-3", "p-2");
    meio.classList.replace("p-2", "p-1");
    tras.classList.replace("p-1", "p-3");
    tras.getAnimations().forEach((a) => a instanceof CSSAnimation || a instanceof CSSTransition || a.cancel());
    tras.animate(
      [
        { offset: 0, transform: pos(170, -30, -200, -10), zIndex: 1 },
        { offset: 0.42, transform: pos(400, 10, 40, 14, " rotateY(-14deg)"), zIndex: 1 },
        { offset: 0.5, zIndex: 4 },
        { offset: 1, transform: pos(0, 90, 60, 26), zIndex: 4 },
      ],
      { duration: 1300, easing: "cubic-bezier(.45,0,.2,1)" },
    );
  }

  /** Perguntas condicionais do diagnóstico: data-se="campo=valor" ou "campo!=valor". */
  private applyCond() {
    const d = this.o.diag as unknown as Record<string, unknown>;
    this.el.canvas.querySelectorAll<HTMLElement>("[data-se]").forEach((node) => {
      const m = (node.dataset.se ?? "").match(/^(\w+)(!?=)(.+)$/);
      if (!m) return;
      const igual = d[m[1]] === m[3];
      node.classList.toggle("cond-off", m[2] === "=" ? !igual : igual);
    });
  }

  /** Coloca as imagens enviadas nos espaços dos slides (ou volta ao exemplo). */
  private applyMidias() {
    const m = { ...this.o.edicoes.midias, ...this.previas };
    const img = (u: string, cls = "") => `<img class="${cls}" src="${esc(u)}" alt="" draggable="false">`;
    this.midiaPadrao.forEach((padrao, box) => {
      const slot = box.dataset.midia as string;
      let html: string | null = null;
      const espiral = slot === "capa" && (m.capa?.length ?? 0) >= 3;
      box.classList.toggle("espiral", espiral);
      if (espiral) {
        html = `<div class="esp">${fotosEspiral(m.capa).map((u) => `<div class="esp-card">${img(u)}</div>`).join("")}</div>`;
      } else if (slot === "capa" && m.capa?.length) {
        // A melhor foto fica na frente (p-3); sem foto, o painel volta ao desenho padrão.
        const tmp = document.createElement("div");
        tmp.innerHTML = padrao;
        const panes = Array.from(tmp.querySelectorAll<HTMLElement>(".pane"));
        // Capa sem painéis de foto (institucional): com menos de 3 fotos, fica o desenho padrão.
        html = !panes.length ? null : panes
          .map((pane, i) => {
            const u = m.capa[panes.length - 1 - i];
            return u ? `<div class="pane g p-${i + 1} pfoto">${img(u)}</div>` : pane.outerHTML;
          })
          .join("");
      } else if (slot === "criativos" && m.criativos?.length) {
        html = m.criativos.map((u) => `<div class="ad ad-img">${img(u)}</div>`).join("");
      } else if (slot === "landing-desk" && m.landing?.[0]) {
        html = img(m.landing[0], "lpimg");
      } else if (slot === "landing-cel" && (m.landing?.[1] || m.landing?.[0])) {
        html = img((m.landing[1] || m.landing[0]) as string, "lpimg");
      } else if (slot === "social" && m.social?.length) {
        html = Array.from({ length: 9 }, (_, i) => (m.social[i] ? `<i class="tem" style="--t:${i}">${img(m.social[i])}</i>` : `<i style="--t:${i}"></i>`)).join("");
      }
      box.innerHTML = html ?? padrao;
      box.classList.toggle("com-midia", html !== null);
      if (espiral) {
        const cards = Array.from(box.querySelectorAll<HTMLElement>(".esp-card"));
        aplicarPosicoes(cards, posicoesEspiral(cards.length, 0, 0));
      }
      box.closest(".sl")?.classList.toggle(`midia-${slot}`, html !== null);
      box.querySelectorAll<HTMLImageElement>("img.lpimg").forEach((im) => {
        const ajustar = () => {
          const vh = box.clientHeight;
          const h = im.clientHeight;
          const fim = Math.max(0, h - vh);
          im.style.setProperty("--fim", `${-fim}px`);
          im.style.setProperty("--dur", `${Math.max(8, Math.min(40, fim / 80))}s`);
        };
        if (im.complete) ajustar();
        else im.addEventListener("load", ajustar, { once: true });
      });
    });
  }

  private select(ed: HTMLElement | null) {
    if (this.sel && this.sel !== ed) this.sel.classList.remove("selx");
    this.sel = ed;
    if (ed) ed.classList.add("selx");
    this.placeTools();
  }

  private placeTools() {
    const { etool, grip } = this.el;
    if (!this.sel || !this.editing) {
      etool.hidden = true;
      grip.hidden = true;
      return;
    }
    const r = this.sel.getBoundingClientRect();
    etool.hidden = false;
    grip.hidden = false;
    const tw = etool.offsetWidth || 300;
    etool.style.left = `${Math.max(8, Math.min(window.innerWidth - tw - 8, r.left))}px`;
    etool.style.top = `${Math.max(64, r.top - 56)}px`;
    grip.style.left = `${Math.max(4, r.left - 38)}px`;
    grip.style.top = `${Math.max(64, r.top)}px`;
  }

  private patchTexto(key: string, patch: Partial<ApEdicoes["textos"][string]>, notify = true) {
    const atual = { ...(this.o.edicoes.textos[key] ?? {}), ...patch };
    (Object.keys(atual) as (keyof typeof atual)[]).forEach((k) => atual[k] === undefined && delete atual[k]);
    if (Object.keys(atual).length) this.o.edicoes.textos[key] = atual;
    else delete this.o.edicoes.textos[key];
    if (notify) this.o.onChange("edicoes");
  }

  private raw(ed: HTMLElement) {
    return this.o.edicoes.textos[ed.dataset.e as string]?.t ?? (ed.dataset.def as string);
  }

  private applyEd(ed: HTMLElement, keepText = false) {
    const e = this.o.edicoes.textos[ed.dataset.e as string] ?? {};
    if (!keepText || document.activeElement !== ed) ed.textContent = preencher(this.raw(ed), this.vals);
    ed.style.textAlign = e.a ?? "";
    if (!ed.dataset.base) {
      ed.style.fontSize = "";
      ed.dataset.base = String(parseFloat(getComputedStyle(ed).fontSize) || 0);
    }
    const base = Number(ed.dataset.base);
    ed.style.fontSize = e.s && base ? `${(base * e.s).toFixed(1)}px` : "";
    ed.style.translate = e.x || e.y ? `${e.x ?? 0}px ${e.y ?? 0}px` : "";
  }

  private applyFoto(id: string) {
    const sl = this.slideEl(id);
    if (!sl) return;
    const ph = sl.querySelector(".ph") as HTMLElement;
    const f = this.fotoTemp[id] ?? this.o.edicoes.fotos[id];
    sl.classList.toggle("has-ph", !!f);
    if (!f) {
      ph.hidden = true;
      ph.style.backgroundImage = "";
      return;
    }
    ph.hidden = false;
    ph.className = `ph s-${f.lado}`;
    ph.style.backgroundImage = `url("${f.src.replace(/"/g, "%22")}")`;
    ph.style.setProperty("--f", `${f.fade}%`);
    ph.style.backgroundPosition = `${f.pos}% 50%`;
  }

  private syncStool() {
    if (!this.el) return;
    const id = this.current().id;
    const f = this.o.edicoes.fotos[id];
    this.el.phCtl.hidden = !f;
    this.el.phAdd.textContent = f ? "Trocar foto" : "Adicionar foto";
    if (f) {
      this.el.phFade.value = String(f.fade);
      this.el.phPos.value = String(f.pos);
      this.el.phCtl.querySelectorAll<HTMLElement>('[data-act="ph-side"]').forEach((b) => b.classList.toggle("on", b.dataset.v === f.lado));
    }
    const slot = this.slides.find((x) => x.id === id)?.midia;
    this.el.mdCtl.hidden = !slot;
    if (slot) {
      const n = this.o.edicoes.midias[slot]?.length ?? 0;
      const lista = this.o.edicoes.midias[slot] ?? [];
      this.el.mdBtns.innerHTML =
        slot === "landing"
          ? `<button class="btn-g" data-act="md-up" data-i="0">Página no computador</button><button class="btn-g" data-act="md-up" data-i="1">Página no celular</button>`
          : slot === "criativos"
          ? Array.from({ length: MIDIA_MAX.criativos }, (_, i) =>
              i < lista.length
                ? `<span class="md-um"><button class="btn-g" data-act="md-up" data-i="${i}">Trocar criativo ${i + 1}</button><button class="btn-g md-x" data-act="md-rm" data-i="${i}" title="Remover criativo ${i + 1}" aria-label="Remover criativo ${i + 1}">×</button></span>`
                : `<button class="btn-g" data-act="md-up" data-i="${lista.length}"${i > lista.length ? " disabled" : ""}>Enviar criativo ${i + 1}</button>`,
            ).join("")
          : `<button class="btn-g" data-act="md-up">${slot === "criativos" ? "Adicionar criativos" : slot === "capa" ? "Adicionar fotos do cliente" : "Adicionar posts"} (${n} de ${MIDIA_MAX[slot]})</button>`;
      (this.el.mdCtl.querySelector('[data-act="md-del"]') as HTMLElement).hidden = n === 0;
    }
    const temCards = !!this.slideEl(id)?.querySelector("[data-r]");
    this.el.revealBtn.hidden = !temCards;
    const umAUm = this.o.edicoes.revelar.includes(id);
    this.el.revealBtn.textContent = umAUm ? "Cards um a um: ligado" : "Cards um a um: desligado";
    this.el.revealBtn.classList.toggle("on", umAUm);
    const oculto = this.o.edicoes.ocultos.includes(id);
    this.el.hideBtn.textContent = oculto ? "Mostrar slide" : "Ocultar slide";
    this.el.hideBtn.classList.toggle("on", oculto);
  }

  private toast(texto: string) {
    const t = this.el.toast;
    t.textContent = texto;
    t.classList.add("show");
    window.clearTimeout(Number(t.dataset.t));
    t.dataset.t = String(window.setTimeout(() => t.classList.remove("show"), 2600));
  }

  // ── Diagnóstico e valores ────────────────────────────────────────────────
  private syncDiagInputs() {
    const d = this.o.diag;
    this.el.canvas.querySelectorAll<HTMLElement>("[data-d]").forEach((node) => {
      const campo = node.dataset.d as keyof ApDiag;
      const v = d[campo];
      if (node.classList.contains("seg")) {
        node.querySelectorAll<HTMLElement>("button").forEach((b) => b.classList.toggle("sel", b.dataset.val === v));
      } else if (node instanceof HTMLInputElement) {
        if (document.activeElement === node) return;
        if (node.type === "range") node.value = v === null ? "5" : String(v);
        else node.value = v === null ? "" : fmtNum(Number(v));
      }
    });
  }

  private recalc() {
    this.applyCond();
    this.res = diagnosticar(this.o.diag, this.o.premissas);
    this.vals = { ...tokens(this.o.dados, this.res), ...tokensAlinhamento(this.o.diag) };
    this.el.canvas.querySelectorAll<HTMLElement>(".ed").forEach((ed) => {
      if (document.activeElement === ed) return;
      if (this.raw(ed).includes("{")) ed.textContent = preencher(this.raw(ed), this.vals);
    });
    this.renderValores(false);
  }

  private setV(key: string, texto: string) {
    this.el.canvas.querySelectorAll<HTMLElement>(`[data-v="${key}"]`).forEach((n) => (n.textContent = texto));
  }

  private renderValores(animar: boolean) {
    const r = this.res;
    const d = this.o.dados;
    const din = (v: number | null) => (v === null ? "—" : brl(v));

    // Capa: logo do cliente
    const logoBox = this.el.canvas.querySelector<HTMLElement>('[data-v="logo-cli"]');
    if (logoBox) {
      const src = d.logo ? urlSegura(d.logo) : null;
      logoBox.innerHTML = src ? `<img src="${esc(src)}" alt="">` : `<span class="cli">${esc(d.cliente || "Cliente")}</span>`;
    }

    this.setV("handle", this.vals.handle ?? "");
    const av = d.avatar ? urlSegura(d.avatar) : null;
    this.el.canvas.querySelectorAll<HTMLElement>('[data-v="avatar"]').forEach((box) => {
      if (!box.dataset.padrao) box.dataset.padrao = box.innerHTML;
      box.innerHTML = av ? `<img src="${esc(av)}" alt="" draggable="false">` : box.dataset.padrao;
      box.classList.toggle("com-foto", !!av);
    });

    if (this.alinhamento) this.renderAlinhamento();

    // Diagnóstico de tráfego
    this.setV("qual", this.o.diag.qualificados === null ? "—" : String(this.o.diag.qualificados));
    this.setV("cpl", din(r.custoPorLead));
    this.setV("cplq", din(r.custoPorLeadQualificado));
    this.setV("semperfil", din(r.verbaSemPerfil));
    this.setV("semperfil2", r.verbaSemPerfil === null ? "—" : `${brl(r.verbaSemPerfil)}/mês`);

    // Saúde
    const pilares: (Pilar | "geral")[] = ["geral", "trafego", "criativos", "landing", "comercial"];
    pilares.forEach((p) => {
      const nota = p === "geral" ? r.nota : r.pilares[p].nota;
      const st = statusDaNota(nota);
      this.setV(`nota-${p}`, nota === null ? "—" : String(nota));
      this.el.canvas.querySelectorAll<HTMLElement>(`[data-v="st-${p}"]`).forEach((n) => {
        n.textContent = STATUS_ROTULO[st];
        n.className = `st c-${st}`;
      });
      if (p !== "geral") this.setV(`rs-${p}`, r.pilares[p].resumo);
      const ring = this.el.canvas.querySelector<HTMLElement>(`[data-ring="${p}"]`);
      if (ring) ring.className = `apring c-${st}`;
    });

    // Problemas
    const probs = this.el.canvas.querySelector<HTMLElement>('[data-v="probs"]');
    if (probs) {
      const lista = r.problemas.slice(0, 6);
      probs.innerHTML = lista.length
        ? lista
            .map(
              (p, i) => `<div class="pb g" data-a data-r style="--d:${i + 2}">
            <div class="tp ${p.gravidade === 3 ? "c-crit" : "c-warn"}"><i></i>${esc(PILAR_NOME[p.pilar])}</div>
            <h5>${esc(p.titulo)}</h5><p>${esc(p.custo)}</p>
            <div class="fx"><span>Como a Genesy resolve:</span> ${esc(p.servico)}</div></div>`,
            )
            .join("")
        : `<div class="nodata" data-a style="--d:2">Preencha o diagnóstico nos slides anteriores para ver os pontos encontrados.</div>`;
    }

    this.setV("probs-nota", r.problemas.length > 6 ? `Mostrando os 6 mais graves de ${r.problemas.length}.` : "");

    // Vendas na mesa: hoje × operação ajustada (média da Genesy, a partir do mês seguinte ao ajuste) × retorno de uma venda.
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    const dg = this.o.diag;
    const faixa = faixaVendas(r.vendasPossiveisMin, r.vendasPossiveisMax);
    this.setV("ritmo-hoje", r.vendasHoje === null ? "—" : cap(ritmoVendas(r.vendasHoje)));
    const desperdicio =
      dg.trafego === "nao"
        ? "Sem tráfego pago: os leads dependem de indicação e portais."
        : r.verbaDesperdicada
          ? `${brl(r.verbaDesperdicada)} por mês em anúncio ${dg.vendas === 0 ? "sem nenhuma venda" : "para leads sem perfil"}.`
          : "";
    this.setV("ritmo-hoje-vgv", [r.vgvAtual === null ? "" : `${brl(r.vgvAtual)} por mês em VGV.`, desperdicio].filter(Boolean).join(" "));
    this.setV("ritmo-ajust-rot", `A partir do ${r.mesesAjuste + 1}º mês, com a operação ajustada`);
    this.setV("ritmo-ajust", r.vendasPossiveisMin === null ? "—" : cap(faixa));
    this.setV(
      "ritmo-ajust-vgv",
      r.vgvPotencialMin === null || r.vgvPotencialMax === null
        ? ""
        : r.vgvPotencialMin === r.vgvPotencialMax
          ? `${brlCurto(r.vgvPotencialMin)} por mês em VGV.`
          : `De ${brlCurto(r.vgvPotencialMin)} a ${brlCurto(r.vgvPotencialMax)} por mês em VGV.`,
    );
    const ret = retornoVenda(d, dg.ticket, this.o.premissas);
    this.setV("retorno-rot", ret?.porComissao ? "Uma venda, só na comissão, paga" : "Uma venda paga");
    if (ret && ret.meses !== null) {
      const m = Math.floor(ret.meses);
      this.setV("retorno", m >= 1 ? `${fmtNum(m, 0)} ${m === 1 ? "mês" : "meses"} de Genesy` : `${fmtNum(ret.meses * 100, 0)}% de um mês de Genesy`);
      this.setV(
        "retorno-sub",
        ret.porComissao
          ? `Comissão de ${brl(ret.valor)} (${fmtNum(this.o.premissas.comissaoMercado, 1)}%) numa venda de ${brl(dg.ticket ?? 0)}.`
          : `Uma venda de ${brl(ret.valor)} contra ${brl(d.mensal)} por mês de investimento.`,
      );
    } else {
      this.setV("retorno", ret ? brl(ret.valor) : "—");
      this.setV("retorno-sub", ret ? (ret.porComissao ? "de comissão em cada venda." : "em VGV em cada venda.") : "Informe o ticket médio no diagnóstico.");
    }
    this.setV("ajuste-n", String(r.mesesAjuste));
    this.setV("ajuste-a-partir", `A partir do ${r.mesesAjuste + 1}º mês`);
    this.setV("rampa-faixa", r.vendasPossiveisMin === null ? "Operação ajustada" : cap(faixa));
    this.setV("vgv-pot-rot", `VGV por mês a partir do ${r.mesesAjuste + 1}º mês`);
    this.setV("vgv-atual", din(r.vgvAtual));
    this.setV("vgv-pot", r.vgvPotencial === null ? "—" : brlCurto(r.vgvPotencial));
    const maxH = 380;
    const a = r.vgvAtual ?? 1;
    const b = r.vgvPotencial ?? 1.6;
    const ha = Math.max(40, (a / Math.max(a, b)) * maxH);
    const hb = Math.max(40, (b / Math.max(a, b)) * maxH);
    const cws = this.el.canvas.querySelectorAll<HTMLElement>(".cw");
    if (cws[0]) cws[0].style.setProperty("--h", `${ha}px`);
    if (cws[1]) cws[1].style.setProperty("--h", `${hb}px`);

    // Investimento
    const inv = calcularInvestimento(d);
    this.setV("mensal", brl(inv.mensal));
    this.setV("total-mensal", `${inv.meses} meses no mensal: ${brl(inv.totalMensal)}`);
    this.setV("lb-integral", `Pagamento integral · ${inv.meses} meses`);
    this.setV("riscado", brl(inv.totalMensal));
    this.setV("integral", brl(inv.integral));
    const eco = this.el.canvas.querySelector<HTMLElement>('[data-v="eco"]');
    if (eco) {
      eco.hidden = inv.economia <= 0;
      eco.innerHTML = `Você economiza <b>${esc(brl(inv.economia))}</b> (${esc(fmtNum(inv.desconto, 1))}%)`;
    }
    const parc = this.el.canvas.querySelector<HTMLElement>('[data-v="parc"]');
    if (parc) parc.innerHTML = inv.parcelas > 1 ? `ou <b>${inv.parcelas}x de ${esc(brl(inv.parcela, true))}</b> sem juros` : "";
    const anchor = this.el.canvas.querySelector<HTMLElement>('[data-v="anchor"]');
    if (anchor) {
      anchor.hidden = r.perdaMes === null;
      anchor.innerHTML = r.perdaMes === null ? "" : `Hoje ficam cerca de <b>${esc(brlCurto(r.perdaMes))}</b> em vendas na mesa por mês.`;
    }
    const pc = d.comissao > 0 ? fmtNum(d.comissao, 1) : "";
    this.el.canvas.querySelectorAll<HTMLElement>('[data-v="comis"]').forEach((n) => {
      n.hidden = !pc;
      n.innerHTML = pc ? `<b>+ ${esc(pc)}%</b> da comissão` : "";
    });
    const nota = this.el.canvas.querySelector<HTMLElement>('[data-v="comis-nota"]');
    if (nota) {
      nota.hidden = !pc;
      nota.innerHTML = pc ? `Nos dois formatos, mais <b>${esc(pc)}% da comissão</b> das vendas fechadas com leads gerados pela Genesy.` : "";
    }
    this.setV("validade", d.validade ? `Condição válida até ${dataPorExtenso(d.validade)}.` : "");
    this.el.canvas.querySelectorAll<HTMLElement>('[data-v="cond"]').forEach((n) => (n.hidden = !d.ofertaAjustada));

    if (animar) this.enterEffects(this.current());
  }

  /** Alinhamento comercial: respostas dos corretores em barras, divisão e anel. */
  private renderAlinhamento() {
    const a = alinhamento(this.o.diag);
    const pct = (v: number | undefined) => (v === undefined ? "—" : `${v}%`);
    this.setV("al-qual", a.qualidade === null ? "—" : fmtNum(a.qualidade, 1));
    (["r5", "r30", "r2h", "rmais"] as const).forEach((k) => {
      this.setV(`al-${k}`, pct(a.tempo?.[k]));
      this.el.canvas.querySelectorAll<HTMLElement>(`[data-alb="${k}"]`).forEach((n) => n.style.setProperty("--p", `${a.tempo?.[k] ?? 0}%`));
    });
    this.setV("al-msg", pct(a.contato?.msg));
    this.setV("al-lig", pct(a.contato?.lig));
    const de = (n: number | null) => (a.contato && n !== null ? `${n} de ${a.contato.total} corretores` : "");
    this.setV("al-msg-n", de(this.o.diag.alMsg));
    this.setV("al-lig-n", de(this.o.diag.alLig));
    this.el.canvas.querySelectorAll<HTMLElement>(".al-sb").forEach((n) => {
      n.style.setProperty("--m", `${a.contato?.msg ?? 50}%`);
      n.style.setProperty("--l", `${a.contato?.lig ?? 50}%`);
      n.classList.toggle("vazio", !a.contato);
    });
    const st = a.qualidade === null ? "none" : a.qualidade >= 7.5 ? "ok" : a.qualidade >= 5 ? "warn" : "crit";
    this.el.canvas.querySelectorAll<HTMLElement>("[data-alring]").forEach((n) => (n.className = `al-ring c-${st}`));
  }

  // ── Efeitos de entrada ───────────────────────────────────────────────────
  private leaveEffects(sl: HTMLElement) {
    if (this.planta3d && sl.querySelector("[data-planta3d]")) this.planta3d.setAtivo(false);
    // Vídeos só tocam no slide atual (memória no celular).
    sl.querySelectorAll<HTMLVideoElement>("video").forEach((v) => v.pause());
    sl.querySelectorAll<SVGCircleElement>(".apring .ar, .al-ring .ar").forEach((c) => c.setAttribute("stroke-dashoffset", c.dataset.c as string));
  }

  private enterEffects(s: { id: string }) {
    const sl = this.slideEl(s.id);
    if (!sl) return;
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
    this.prepararRevelacao(sl);
    sl.dataset.ini = String(Date.now());
    const host3d = sl.querySelector<HTMLElement>("[data-planta3d]");
    if (host3d) {
      if (this.planta3d) this.planta3d.setAtivo(true);
      else if (!this.planta3dCarregando) {
        this.planta3dCarregando = true;
        void import("./planta3d").then(({ Planta3D }) => {
          if (!this.root.isConnected) return;
          this.planta3d = new Planta3D(host3d);
          this.planta3d.setAtivo(this.current().id === sl.dataset.id);
        });
      }
    }
    sl.querySelectorAll<HTMLVideoElement>("video").forEach((v) => {
      v.muted = true;
      void v.play().catch(() => undefined);
    });
    sl.querySelectorAll<HTMLElement>("[data-relogio]").forEach((el) => {
      const t = Number(el.dataset.relogio) || 0;
      el.textContent = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
    });

    // Anéis de nota
    this.timers.push(
      window.setTimeout(() => {
        sl.querySelectorAll<HTMLElement>(".apring").forEach((ring) => {
          const key = ring.dataset.ring as Pilar | "geral";
          const nota = key === "geral" ? this.res.nota : this.res.pilares[key].nota;
          const arc = ring.querySelector<SVGCircleElement>(".ar");
          if (!arc) return;
          const c = Number(arc.dataset.c);
          arc.setAttribute("stroke-dashoffset", String(c * (1 - (nota ?? 0) / 100)));
        });
        const q = this.o.diag.alQualidade;
        sl.querySelectorAll<SVGCircleElement>(".al-ring .ar").forEach((arc) => {
          const c = Number(arc.dataset.c);
          arc.setAttribute("stroke-dashoffset", String(c * (1 - Math.min(10, Math.max(0, q ?? 0)) / 10)));
        });
      }, 80),
    );

    if (this.editing) return;

    // Números que sobem
    const alvos: HTMLElement[] = [
      ...Array.from(sl.querySelectorAll<HTMLElement>(".stat .v, .huge, .al-num, .in-num, .mv-n, [data-v=\"al-qual\"], [data-v=\"al-msg\"], [data-v=\"al-lig\"]")),
      ...Array.from(sl.querySelectorAll<HTMLElement>('[data-v^="nota-"], [data-v="mensal"], [data-v="integral"], [data-v="vgv-atual"], [data-v="vgv-pot"], [data-v="perda-ano"]')),
    ];
    alvos.forEach((n, i) => {
      const final = n.textContent ?? "";
      const m = final.match(/\d[\d.,]*/);
      if (!m) return;
      const alvo = lerNumeroBR(m[0]);
      if (alvo === null || alvo === 0) return;
      const casas = m[0].includes(",") ? (m[0].split(",")[1]?.length ?? 0) : 0;
      const agrupa = m[0].includes(".") || alvo >= 1000;
      const ini = performance.now() + 380 + i * 90;
      const dur = 1500;
      const pre = final.slice(0, m.index);
      const pos = final.slice((m.index ?? 0) + m[0].length);
      const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: agrupa });
      n.textContent = pre + fmt(0) + pos;
      const tick = (t: number) => {
        if (!n.isConnected || !sl.classList.contains("on")) {
          n.textContent = final;
          return;
        }
        const p = Math.min(1, Math.max(0, (t - ini) / dur));
        n.textContent = p >= 1 ? final : pre + fmt(alvo * easeOut(p)) + pos;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
}

/** Espera a imagem enviada carregar (troca a prévia local sem piscar). */
function precarregar(url: string, ms = 8000): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    const t = window.setTimeout(resolve, ms);
    img.onload = img.onerror = () => {
      window.clearTimeout(t);
      resolve();
    };
    img.src = url;
  });
}

async function shrink(file: File, max: number, quality: number): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  (c.getContext("2d") as CanvasRenderingContext2D).drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((resolve) => c.toBlob((b) => resolve(b ?? file), "image/jpeg", quality));
}

/**
 * Faixas laterais de cor única (ex.: print de celular com fundo preto dos lados).
 * Devolve quantos px cortar à esquerda e à direita, na escala da imagem.
 */
export function bordasLaterais(px: Uint8ClampedArray, w: number, h: number, tol = 18): { esq: number; dir: number } {
  const cor = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return [px[i], px[i + 1], px[i + 2]];
  };
  const uniforme = (x: number, ref: number[]) => {
    for (let y = 0; y < h; y += 2) {
      const c = cor(x, y);
      if (Math.abs(c[0] - ref[0]) > tol || Math.abs(c[1] - ref[1]) > tol || Math.abs(c[2] - ref[2]) > tol) return false;
    }
    return true;
  };
  let esq = 0;
  const refE = cor(0, 0);
  while (esq < w / 3 && uniforme(esq, refE)) esq++;
  let dir = 0;
  const refD = cor(w - 1, 0);
  while (dir < w / 3 && uniforme(w - 1 - dir, refD)) dir++;
  // Menos de 2% de cada lado não vale cortar (é só a borda da página).
  return { esq: esq > w * 0.02 ? esq : 0, dir: dir > w * 0.02 ? dir : 0 };
}

/** Reduz pela largura (para imagens compridas, como a landing page inteira) e corta faixas laterais lisas. */
async function shrinkLargura(file: File, largura: number, quality: number): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bmp = await createImageBitmap(file);
  // Analisa numa cópia pequena para achar as faixas laterais.
  let esq = 0;
  let dir = 0;
  try {
    const aw = Math.min(360, bmp.width);
    const ah = Math.max(1, Math.round((bmp.height * aw) / bmp.width));
    const a = document.createElement("canvas");
    a.width = aw;
    a.height = ah;
    const ax = a.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
    ax.drawImage(bmp, 0, 0, aw, ah);
    const b = bordasLaterais(ax.getImageData(0, 0, aw, ah).data, aw, ah);
    const k = bmp.width / aw;
    esq = Math.floor(b.esq * k) + (b.esq ? 2 : 0);
    dir = Math.floor(b.dir * k) + (b.dir ? 2 : 0);
  } catch {
    esq = dir = 0;
  }
  const sw = Math.max(1, bmp.width - esq - dir);
  const s = Math.min(1, largura / sw, 16000 / bmp.height);
  const c = document.createElement("canvas");
  c.width = Math.round(sw * s);
  c.height = Math.round(bmp.height * s);
  (c.getContext("2d") as CanvasRenderingContext2D).drawImage(bmp, esq, 0, sw, bmp.height, 0, 0, c.width, c.height);
  return new Promise((resolve) => c.toBlob((b) => resolve(b ?? file), "image/jpeg", quality));
}
