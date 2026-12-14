/**
 * Planta 3D interativa do pavimento tipo do Mova (slide "Planta" da
 * apresentação do Mova). Cada unidade é um volume de paredes sólidas sobre
 * um piso na cor da tipologia, com o número, a metragem e a tipologia
 * escritos no chão. O mouse gira
 * (arrastar), aproxima (rolar) e desloca (botão direito ou Shift). Clicar numa
 * unidade enquadra a câmera nela e mostra a ficha; "Visão geral" volta.
 *
 * Carregado sob demanda pelo engine (import dinâmico), só quando o slide da
 * planta entra, para não pesar as outras apresentações.
 *
 * Coordenadas das unidades: retângulos medidos sobre public/brand/mova/
 * planta-tipo.webp (2000 x 594 px). 1 unidade do mundo = 100 px da planta.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type Tipo = "studio" | "1q" | "2q";

interface Unidade {
  n: string;
  area: string;
  tipo: Tipo;
  /** x, y, largura, altura em px da planta. */
  r: [number, number, number, number];
}

const PW = 2000;
const PH = 594;
const ESC = 100;

const TIPO_NOME: Record<Tipo, string> = { studio: "Studio", "1q": "1 quarto", "2q": "2 quartos" };
const TIPO_COR: Record<Tipo, number> = { studio: 0xd8c2a0, "1q": 0xa4b49a, "2q": 0xc48a73 };
const COR_PAREDE = 0xf4f0e9;

const UNIDADES: Unidade[] = [
  { n: "06", area: "37,78", tipo: "2q", r: [45, 55, 205, 170] },
  { n: "07", area: "24,34", tipo: "1q", r: [350, 55, 195, 170] },
  { n: "08", area: "24,34", tipo: "1q", r: [545, 55, 195, 170] },
  { n: "09", area: "26,90", tipo: "studio", r: [745, 55, 100, 375] },
  { n: "10", area: "26,90", tipo: "studio", r: [845, 55, 100, 375] },
  { n: "11", area: "26,90", tipo: "studio", r: [950, 55, 100, 375] },
  { n: "12", area: "26,90", tipo: "studio", r: [1050, 55, 100, 375] },
  { n: "13", area: "27,73", tipo: "studio", r: [1150, 55, 100, 375] },
  { n: "14", area: "24,34", tipo: "1q", r: [1255, 55, 195, 170] },
  { n: "15", area: "24,34", tipo: "1q", r: [1455, 55, 195, 170] },
  { n: "16", area: "37,78", tipo: "2q", r: [1655, 55, 300, 170] },
  { n: "05", area: "24,14", tipo: "1q", r: [45, 225, 175, 195] },
  { n: "17", area: "24,14", tipo: "1q", r: [1780, 225, 175, 195] },
  { n: "04", area: "25,92", tipo: "1q", r: [45, 420, 240, 105] },
  { n: "03", area: "23,52", tipo: "studio", r: [285, 270, 145, 255] },
  { n: "02", area: "22,53", tipo: "studio", r: [430, 270, 130, 255] },
  { n: "01", area: "23,13", tipo: "studio", r: [560, 270, 125, 255] },
  { n: "21", area: "23,13", tipo: "studio", r: [1310, 270, 125, 255] },
  { n: "20", area: "22,53", tipo: "studio", r: [1435, 270, 130, 255] },
  { n: "19", area: "23,52", tipo: "studio", r: [1565, 270, 145, 255] },
  { n: "18", area: "25,92", tipo: "1q", r: [1715, 420, 240, 105] },
];

const ALTURA = 0.5;
const PAREDE = 0.05;

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/** Textura do piso da unidade: cor sólida da tipologia com o rótulo escrito. */
function rotulo(u: Unidade, w: number, h: number) {
  const D = 220;
  const c = document.createElement("canvas");
  c.width = Math.max(64, Math.round(w * D));
  c.height = Math.max(64, Math.round(h * D));
  const x = c.getContext("2d")!;
  x.fillStyle = `#${TIPO_COR[u.tipo].toString(16).padStart(6, "0")}`;
  x.fillRect(0, 0, c.width, c.height);
  // Unidades estreitas e compridas levam o texto na vertical.
  const vert = h > w * 1.4;
  x.translate(c.width / 2, c.height / 2);
  if (vert) x.rotate(-Math.PI / 2);
  const larg = vert ? c.height : c.width;
  const base = Math.min(larg / 7, (vert ? c.width : c.height) / 4.2);
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillStyle = "rgba(26,24,22,.92)";
  x.font = `400 ${base * 1.5}px "Instrument Serif", "Times New Roman", serif`;
  x.fillText(`Apto ${u.n}`, 0, -base * 0.95);
  x.font = `300 ${base * 0.82}px Jost, system-ui, sans-serif`;
  x.fillStyle = "rgba(26,24,22,.8)";
  x.fillText(`${u.area} m²`, 0, base * 0.45);
  x.font = `400 ${base * 0.5}px Jost, system-ui, sans-serif`;
  x.fillText(TIPO_NOME[u.tipo].toUpperCase().split("").join(String.fromCharCode(8202)), 0, base * 1.3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Planta3D {
  private host: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private ray = new THREE.Raycaster();
  private blocos: { u: Unidade; grupo: THREE.Group; mat: THREE.MeshStandardMaterial; piso: THREE.MeshStandardMaterial; centro: THREE.Vector3; tam: number }[] = [];
  private sel: number = -1;
  private hover: number = -1;
  private raf = 0;
  private ativo = false;
  private tween: { t0: number; dur: number; p0: THREE.Vector3; p1: THREE.Vector3; a0: THREE.Vector3; a1: THREE.Vector3 } | null = null;
  private ficha: HTMLElement;
  private ro: ResizeObserver;
  private off: (() => void)[] = [];
  private centro = new THREE.Vector3(PW / ESC / 2, 0, PH / ESC / 2);
  private down: { x: number; y: number } | null = null;
  private leve = typeof window !== "undefined" && window.matchMedia("(hover: none), (max-width: 900px)").matches;

  constructor(host: HTMLElement) {
    this.host = host;
    host.classList.add("p3d");
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    // Celular: menos pixels e sombra menor, para não estourar a memória da GPU.
    this.renderer.setPixelRatio(Math.min(this.leve ? 1.5 : 2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = "p3d-c";

    this.cam = new THREE.PerspectiveCamera(36, 2, 0.1, 200);
    this.controls = new OrbitControls(this.cam, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2.15;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 40;
    this.controls.zoomSpeed = 0.8;
    this.controls.rotateSpeed = 0.7;

    this.ficha = document.createElement("div");
    this.ficha.className = "p3d-ficha";
    this.ficha.hidden = true;
    host.appendChild(this.ficha);

    const ui = document.createElement("div");
    ui.className = "p3d-ui";
    ui.innerHTML = `<button type="button" class="p3d-b" data-p3d="geral">Visão geral</button><button type="button" class="p3d-b" data-p3d="topo">Vista de cima</button>
      <span class="p3d-leg">${(Object.keys(TIPO_COR) as Tipo[]).map((t) => `<i style="--c:#${TIPO_COR[t].toString(16).padStart(6, "0")}"></i>${TIPO_NOME[t]}`).join("")}</span>
      <span class="p3d-dica">Arraste para girar · role para aproximar · clique numa unidade</span>`;
    host.appendChild(ui);

    this.montar();
    this.bind(ui);
    this.ro = new ResizeObserver(() => this.redimensionar());
    this.ro.observe(host);
    this.redimensionar();
    this.geral(true);
  }

  private montar() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xfff6ea, 0xcbbfae, 1.15));
    const sol = new THREE.DirectionalLight(0xffffff, 1.6);
    sol.position.set(6, 14, 8);
    sol.castShadow = true;
    sol.shadow.mapSize.set(this.leve ? 1024 : 2048, this.leve ? 1024 : 2048);
    const sc = sol.shadow.camera as THREE.OrthographicCamera;
    sc.left = -14;
    sc.right = 14;
    sc.top = 8;
    sc.bottom = -8;
    sc.far = 60;
    sol.shadow.bias = -0.0005;
    s.add(sol);

    // Laje do pavimento (corredores e áreas comuns ficam neste tom).
    const laje = new THREE.Mesh(new THREE.BoxGeometry(PW / ESC + 0.6, 0.12, PH / ESC + 0.6), new THREE.MeshStandardMaterial({ color: 0xe9e2d6, roughness: 1 }));
    laje.position.set(this.centro.x, -0.061, this.centro.z);
    laje.receiveShadow = true;
    s.add(laje);

    UNIDADES.forEach((u, i) => {
      const [x, y, w, h] = u.r.map((v) => v / ESC);
      const grupo = new THREE.Group();
      grupo.userData.i = i;
      // Paredes: contorno extrudado com furo.
      const forma = new THREE.Shape();
      forma.moveTo(0, 0);
      forma.lineTo(w, 0);
      forma.lineTo(w, h);
      forma.lineTo(0, h);
      forma.closePath();
      const furo = new THREE.Path();
      furo.moveTo(PAREDE, PAREDE);
      furo.lineTo(w - PAREDE, PAREDE);
      furo.lineTo(w - PAREDE, h - PAREDE);
      furo.lineTo(PAREDE, h - PAREDE);
      furo.closePath();
      forma.holes.push(furo);
      const geo = new THREE.ExtrudeGeometry(forma, { depth: ALTURA, bevelEnabled: false });
      const mat = new THREE.MeshStandardMaterial({ color: COR_PAREDE, roughness: 0.85, metalness: 0 });
      const paredes = new THREE.Mesh(geo, mat);
      paredes.rotation.x = -Math.PI / 2;
      paredes.position.set(x, 0, y + h);
      paredes.castShadow = true;
      paredes.receiveShadow = true;
      paredes.userData.i = i;
      grupo.add(paredes);
      // Piso sólido na cor da tipologia, com número, metragem e descritivo escritos no chão.
      const pisoMat = new THREE.MeshStandardMaterial({ map: rotulo(u, w, h), roughness: 0.9 });
      const pisoU = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pisoMat);
      pisoU.receiveShadow = true;
      pisoU.rotation.x = -Math.PI / 2;
      pisoU.position.set(x + w / 2, 0.004, y + h / 2);
      pisoU.userData.i = i;
      grupo.add(pisoU);
      // Tampa invisível para o clique pegar a área inteira da unidade.
      const tampa = new THREE.Mesh(new THREE.BoxGeometry(w, ALTURA, h), new THREE.MeshBasicMaterial({ visible: false }));
      tampa.position.set(x + w / 2, ALTURA / 2, y + h / 2);
      tampa.userData.i = i;
      grupo.add(tampa);
      s.add(grupo);
      this.blocos.push({ u, grupo, mat, piso: pisoMat, centro: new THREE.Vector3(x + w / 2, ALTURA / 2, y + h / 2), tam: Math.max(w, h) });
    });

    // Núcleo (elevadores e escada).
    const nucleo = new THREE.Mesh(new THREE.BoxGeometry(5.1, ALTURA * 0.9, 1.45), new THREE.MeshStandardMaterial({ color: 0xe2dbcf, roughness: 1 }));
    nucleo.position.set(745 / ESC + 2.55, (ALTURA * 0.9) / 2, 435 / ESC + 0.725);
    nucleo.castShadow = true;
    s.add(nucleo);
  }

  private bind(ui: HTMLElement) {
    const c = this.renderer.domElement;
    const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement, ev: K, fn: (e: HTMLElementEventMap[K]) => void, opt?: AddEventListenerOptions) => {
      t.addEventListener(ev, fn, opt);
      this.off.push(() => t.removeEventListener(ev, fn, opt));
    };
    on(c, "pointerdown", (e) => (this.down = { x: e.clientX, y: e.clientY }));
    on(c, "pointerup", (e) => {
      if (!this.down) return;
      const moveu = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 6;
      this.down = null;
      if (moveu || e.button !== 0) return;
      const i = this.sob(e);
      if (i >= 0) this.selecionar(i);
    });
    on(c, "pointermove", (e) => {
      const i = this.down ? -1 : this.sob(e);
      if (i !== this.hover) {
        this.hover = i;
        c.style.cursor = i >= 0 ? "pointer" : "grab";
      }
    });
    on(c, "pointerleave", () => (this.hover = -1));
    // Rolar aproxima a planta, não a página.
    on(c, "wheel", (e) => e.preventDefault(), { passive: false });
    on(ui, "click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-p3d]");
      if (!b) return;
      if (b.dataset.p3d === "geral") this.geral();
      if (b.dataset.p3d === "topo") this.topo();
    });
  }

  private sob(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(p, this.cam);
    const hits = this.ray.intersectObjects(
      this.blocos.map((b) => b.grupo),
      true,
    );
    for (const h of hits) {
      const i = h.object.userData.i;
      if (typeof i === "number") return i;
    }
    return -1;
  }

  /** Enquadra a câmera na unidade e mostra a ficha. */
  selecionar(i: number) {
    this.sel = i;
    const b = this.blocos[i];
    const dist = b.tam * 1.5 + 2.6;
    // Câmera vinda da frente (sul) e um pouco de cima, para ver dentro da unidade.
    const pos = b.centro.clone().add(new THREE.Vector3(0.15 * dist, 1.05 * dist, 0.95 * dist));
    this.voar(pos, b.centro.clone().setY(0.1), 1100);
    this.ficha.innerHTML = `<b>Apto ${b.u.n}</b><span>${b.u.area} m²</span><span>${TIPO_NOME[b.u.tipo]}</span>`;
    this.ficha.hidden = false;
  }

  geral(instant = false) {
    this.sel = -1;
    this.ficha.hidden = true;
    const pos = this.centro.clone().add(new THREE.Vector3(0, 10.5, 9.5));
    if (instant) {
      this.cam.position.copy(pos);
      this.controls.target.copy(this.centro);
      this.controls.update();
    } else this.voar(pos, this.centro.clone(), 1200);
  }

  topo() {
    this.sel = -1;
    this.ficha.hidden = true;
    this.voar(this.centro.clone().add(new THREE.Vector3(0, 16.5, 0.01)), this.centro.clone(), 1200);
  }

  private voar(p1: THREE.Vector3, a1: THREE.Vector3, dur: number) {
    this.tween = { t0: performance.now(), dur, p0: this.cam.position.clone(), p1, a0: this.controls.target.clone(), a1 };
    this.controls.enabled = false;
  }

  private redimensionar() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  private quadro = (t: number) => {
    if (!this.ativo) return;
    this.raf = requestAnimationFrame(this.quadro);
    if (this.tween) {
      const k = Math.min(1, (t - this.tween.t0) / this.tween.dur);
      const e = ease(k);
      this.cam.position.lerpVectors(this.tween.p0, this.tween.p1, e);
      this.controls.target.lerpVectors(this.tween.a0, this.tween.a1, e);
      if (k >= 1) {
        this.tween = null;
        this.controls.enabled = true;
      }
    }
    this.controls.update();
    // Destaque: o piso e as paredes da unidade sob o mouse ou selecionada clareiam.
    this.blocos.forEach((b, i) => {
      const alvo = i === this.sel ? 0.1 : i === this.hover ? 0.06 : 0;
      b.piso.emissive.setScalar(b.piso.emissive.r + (alvo - b.piso.emissive.r) * 0.15);
      b.mat.emissive.setScalar(b.mat.emissive.r + (alvo * 0.5 - b.mat.emissive.r) * 0.15);
    });
    // Ficha acompanha a unidade selecionada na tela.
    if (this.sel >= 0 && !this.ficha.hidden) {
      const p = this.blocos[this.sel].centro.clone().setY(ALTURA + 0.15).project(this.cam);
      const r = this.host.getBoundingClientRect();
      const s = r.width / (this.host.clientWidth || 1);
      this.ficha.style.left = `${((p.x + 1) / 2) * (r.width / s)}px`;
      this.ficha.style.top = `${((1 - p.y) / 2) * (r.height / s)}px`;
    }
    this.renderer.render(this.scene, this.cam);
  };

  /** Liga/desliga o laço de render (só o slide atual renderiza). */
  setAtivo(v: boolean) {
    if (v === this.ativo) return;
    this.ativo = v;
    if (v) {
      this.redimensionar();
      this.raf = requestAnimationFrame(this.quadro);
    } else cancelAnimationFrame(this.raf);
  }

  destroy() {
    this.setAtivo(false);
    this.ro.disconnect();
    this.off.forEach((f) => f());
    this.controls.dispose();
    this.renderer.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    this.host.innerHTML = "";
    this.host.classList.remove("p3d");
  }
}
