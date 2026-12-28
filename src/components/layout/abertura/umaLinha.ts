// "Uma linha": a abertura da plataforma, em Canvas 2D.
// Um traço desenha o retângulo áureo; a proporção se dobra para dentro do próprio primeiro quadrado
// (o 3º quadrado vira o vazio do G e os losangos que cortam os cantos, o 4º vira o ponto, o 7º os raios);
// o traço percorre o contorno real do G, que é preenchido; depois as letras de "genesy", do mesmo jeito.
import { G_PATH, LETRAS, VIEWBOX } from "./marca";

export type TemaAbertura = "light" | "dark";
export const DURACAO_ABERTURA = 4.0;

const PHI = (1 + Math.sqrt(5)) / 2;
// Pontos de referência do símbolo, em coordenadas do guia da marca (−1..1), e a escala para o SVG.
const K = 149.4, CX = 141.5, CY = 149.1;
const CIRC: [number, number][] = [[-0.414, 0.993], [-0.943, 0.46], [-0.943, -0.454], [-0.403, -0.992], [0.407, -0.969], [0.859, -0.35], [0.854, 0.046], [0.456, 0.042], [-0.309, -0.356], [-0.31, 0.36], [0.427, 0.392], [0.926, 0.952]];
const g2w = (gx: number, gy: number): [number, number] => [CX + gx * K, CY - gy * K];

const cl = (u: number) => (u < 0 ? 0 : u > 1 ? 1 : u);
const quint = (u: number) => { u = cl(u); return u < 0.5 ? 16 * u * u * u * u * u : 1 - Math.pow(-2 * u + 2, 5) / 2; };
const seg = (t: number, a: number, b: number) => quint((t - a) / (b - a));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const ap = (f: number) => Math.max(0, 1 - f);

type Pt = [number, number];
type Traco = { pts: Pt[]; cum: number[]; total: number };

function tracoDe(pts: Pt[], fecha: boolean): Traco {
  const p = fecha ? [...pts, pts[0]] : pts;
  const cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { pts: p, cum, total: cum[cum.length - 1] };
}

/** Desenha o traço até a fração u, com a ponta deslizando entre os vértices. */
function desenhaTraco(ctx: CanvasRenderingContext2D, tr: Traco, u: number) {
  if (u <= 0) return;
  const L = Math.min(1, u) * tr.total;
  ctx.beginPath();
  ctx.moveTo(tr.pts[0][0], tr.pts[0][1]);
  for (let i = 1; i < tr.pts.length; i++) {
    if (tr.cum[i] <= L) { ctx.lineTo(tr.pts[i][0], tr.pts[i][1]); continue; }
    const f = (L - tr.cum[i - 1]) / Math.max(1e-9, tr.cum[i] - tr.cum[i - 1]);
    ctx.lineTo(lerp(tr.pts[i - 1][0], tr.pts[i][0], f), lerp(tr.pts[i - 1][1], tr.pts[i][1], f));
    break;
  }
  ctx.stroke();
}

/** Amostra um path SVG (cada subcaminho separado) em polilinhas, usando o próprio navegador para medir. */
function amostraPath(svg: SVGSVGElement, d: string, passo = 3): Traco[] {
  const subs = d.split(/(?=M)/).map(s => s.trim()).filter(Boolean);
  return subs.map(sub => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
    el.setAttribute("d", sub);
    svg.appendChild(el);
    const L = el.getTotalLength();
    const n = Math.max(24, Math.ceil(L / passo));
    const pts: Pt[] = [];
    for (let i = 0; i <= n; i++) { const p = el.getPointAtLength((i / n) * L); pts.push([p.x, p.y]); }
    svg.removeChild(el);
    return tracoDe(pts, false);
  });
}

type Quadrado = { s: number; c: Pt; arco: Pt[] };
type Voo = { s: number; src: Pt; dst: Pt; rot: number; t0: number; circulo: number | null };

export function montarAbertura(canvas: HTMLCanvasElement, temaAtual: () => TemaAbertura) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const paleta = () => {
    const claro = temaAtual() === "light";
    return { linha: claro ? "17,19,22" : "255,255,255", corLetra: claro ? "#15181b" : "#f2f2f2", gradG: (claro ? ["#4a545c", "#1d2429"] : ["#b0b8c0", "#7b868d"]) as [string, string] };
  };

  // Medição dos contornos reais da marca.
  const svgMed = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svgMed.setAttribute("width", "0"); svgMed.setAttribute("height", "0");
  svgMed.style.position = "absolute"; svgMed.style.opacity = "0"; svgMed.style.pointerEvents = "none";
  document.body.appendChild(svgMed);
  const tracosG = amostraPath(svgMed, G_PATH);
  const letras = LETRAS.map(paths => paths.flatMap(d => amostraPath(svgMed, d)));
  document.body.removeChild(svgMed);
  const fillG = new Path2D(G_PATH);
  const fillLetras = LETRAS.map(paths => paths.map(d => new Path2D(d)));

  // O retângulo áureo: o 1º quadrado tem o lado do G e fica onde o G vai ficar.
  const S1 = 2 * K, RX = CX - K, RY = CY - K;
  const quads: Quadrado[] = [];
  { let x = RX, y = RY, w = S1 * PHI, h = S1, dir = 0;
    for (let i = 0; i < 9; i++) {
      const s = Math.min(w, h); let qx = 0, qy = 0, cx = 0, cy = 0, a0 = 0, a1 = 0;
      // y cresce para baixo na tela, então os arcos espelham os da construção clássica.
      if (dir === 0) { qx = x; qy = y + h - s; cx = x + s; cy = y + h; a0 = Math.PI; a1 = Math.PI * 1.5; x += s; w -= s; }
      else if (dir === 1) { qx = x; qy = y; cx = x; cy = y + s; a0 = Math.PI * 1.5; a1 = Math.PI * 2; y += s; h -= s; }
      else if (dir === 2) { qx = x + w - s; qy = y; cx = x + w - s; cy = y; a0 = 0; a1 = Math.PI * 0.5; w -= s; }
      else { qx = x; qy = y + h - s; cx = x + s; cy = y + h - s; a0 = Math.PI * 0.5; a1 = Math.PI; h -= s; }
      const arco: Pt[] = []; for (let k = 0; k <= 24; k++) { const a = lerp(a0, a1, k / 24); arco.push([cx + s * Math.cos(a), cy + s * Math.sin(a)]); }
      quads.push({ s, c: [qx + s / 2, qy + s / 2], arco });
      dir = (dir + 1) % 4;
    } }
  const tracoQuad = (q: Quadrado) => tracoDe([[q.c[0] - q.s / 2, q.c[1] - q.s / 2], [q.c[0] + q.s / 2, q.c[1] - q.s / 2], [q.c[0] + q.s / 2, q.c[1] + q.s / 2], [q.c[0] - q.s / 2, q.c[1] + q.s / 2]], true);
  const fig = quads.map(tracoQuad);
  const esp = quads.map(q => tracoDe(q.arco, false));

  // A dobra: de onde cada quadrado sai e onde pousa no G (sem mudar de tamanho).
  const voos: Voo[] = [];
  const voo = (i: number, dst: Pt, rot: number, t0: number, circulo: number | null = null) => voos.push({ s: quads[i].s, src: quads[i].c, dst, rot, t0, circulo });
  voo(2, g2w(0.0476, 0.0027), 0, 0.65);
  voo(2, g2w(-0.9497, 1.0), Math.PI / 4, 0.69);
  voo(2, g2w(-0.9497, -0.9973), Math.PI / 4, 0.73);
  voo(2, g2w(0.9442, 1.0), Math.PI / 4, 0.77);
  voo(3, g2w(0.6558, -0.1538), 0, 0.71);
  CIRC.forEach((c, j) => voo(6, g2w(c[0], c[1]), 0, 0.75 + j * 0.012, 0.072 * K));

  const T = { fig0: 0, fig1: 0.55, voo: 0.9, org0: 0.65, tr0: 1.6, tr1: 2.45, fill0: 2.3, fill1: 2.75, cam0: 0.75, cam1: 1.6, nome0: 2.55, letra: 0.42, passo: 0.13, nfill0: 3.45, nfill1: 3.9 };
  // Câmera 2D: centro (unidades do SVG) e altura do G em fração da tela.
  const A0: Pt = [RX + (S1 * PHI) / 2, CY], A1: Pt = [CX, CY], A2: Pt = [VIEWBOX.w / 2, CY];
  // Altura do 1º quadrado em fração da tela: a proporção e o G ficam no mesmo tamanho; recua só para o nome caber.
  const F0 = 0.17, F2 = 0.15;
  const LARG_RET = S1 * PHI, LARG_LOCKUP = VIEWBOX.w + 24;

  let W = 0, H = 0, dpr = 1;
  function dimensiona() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  dimensiona();

  function quadro(t: number) {
    if (!ctx) return;
    const z1 = seg(t, T.cam0, T.cam1), z2 = seg(t, T.nome0 - 0.2, T.nome0 + 0.7);
    const cx = lerp(lerp(A0[0], A1[0], z1), A2[0], z2), cy = lerp(lerp(A0[1], A1[1], z1), A2[1], z2);
    const { linha, corLetra, gradG } = paleta();
    const esc0 = Math.min((F0 * H) / S1, (0.62 * W) / LARG_RET);          // a proporção (e o G) cabem com folga
    const esc2 = Math.min((F2 * H) / S1, (0.84 * W) / LARG_LOCKUP);        // o lockup com o nome cabe na largura
    const esc = lerp(esc0, esc2, z2); // px por unidade do SVG
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2); ctx.scale(esc, esc); ctx.translate(-cx, -cy);
    ctx.lineWidth = 1 / esc; ctx.lineJoin = "round"; ctx.lineCap = "round";
    const cor = (a: number) => `rgba(${linha},${a.toFixed(3)})`;

    // 1. a proporção se desenha; depois se apaga, menos o 1º quadrado (que é o quadrado externo do G)
    const some = seg(t, T.org0 + 0.1, T.org0 + 0.75);
    const vaiEmbora = ap(seg(t, T.tr0 + 0.15, T.tr1 + 0.05));
    fig.forEach((tr, i) => {
      const u = seg(t, T.fig0 + i * 0.045, T.fig1 + i * 0.045);
      const a = 0.55 * seg(t, T.fig0 + i * 0.045, T.fig0 + i * 0.045 + 0.3) * (i === 0 ? vaiEmbora : ap(some));
      if (a <= 0.002) return; ctx.strokeStyle = cor(a); desenhaTraco(ctx, tr, u);
    });
    esp.forEach((tr, i) => {
      const u = seg(t, T.fig0 + 0.1 + i * 0.045, T.fig1 + 0.1 + i * 0.045);
      const a = 0.4 * seg(t, T.fig0 + 0.1 + i * 0.045, T.fig0 + 0.4 + i * 0.045) * ap(some);
      if (a <= 0.002) return; ctx.strokeStyle = cor(a); desenhaTraco(ctx, tr, u);
    });
    // 2. a dobra: os quadrados deslizam para o lugar que ocupam no G
    voos.forEach(v => {
      const u = seg(t, v.t0, v.t0 + T.voo); if (u <= 0) return;
      const x = lerp(v.src[0], v.dst[0], u), y = lerp(v.src[1], v.dst[1], u) - Math.sin(u * Math.PI) * 0.03 * K;
      const ch = v.circulo != null ? seg(u, 0.8, 1) : 0;
      const aq = 0.55 * vaiEmbora * (1 - ch) * seg(u, 0, 0.2);
      if (aq > 0.002) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(v.rot * u); ctx.strokeStyle = cor(aq);
        ctx.strokeRect(-v.s / 2, -v.s / 2, v.s, v.s); ctx.restore();
      }
      if (v.circulo != null && ch > 0.002) {
        ctx.strokeStyle = cor(0.55 * ch * vaiEmbora); ctx.beginPath(); ctx.arc(v.dst[0], v.dst[1], v.circulo, 0, Math.PI * 2); ctx.stroke();
      }
    });
    // 3. o traço percorre o contorno real do G, que então é preenchido com a arte da marca
    const ut = seg(t, T.tr0, T.tr1);
    const aG = seg(t, T.tr0, T.tr0 + 0.25) * ap(seg(t, T.fill1 - 0.1, T.fill1 + 0.45));
    if (aG > 0.002) { ctx.strokeStyle = cor(aG); tracosG.forEach(tr => desenhaTraco(ctx, tr, ut)); }
    const fG = seg(t, T.fill0, T.fill1 + 0.15);
    if (fG > 0.002) {
      const gr = ctx.createLinearGradient(0, CY, 283.06, CY); gr.addColorStop(0, gradG[0]); gr.addColorStop(1, gradG[1]);
      ctx.globalAlpha = fG; ctx.fillStyle = gr; ctx.fill(fillG); ctx.globalAlpha = 1;
    }
    // 4. o nome: letra a letra, o mesmo traço; depois o preenchimento
    letras.forEach((trs, i) => {
      const ta = T.nome0 + i * T.passo;
      trs.forEach((tr, k) => {
        const u = seg(t, ta + k * 0.1, ta + T.letra + k * 0.1);
        const a = seg(t, ta + k * 0.1, ta + k * 0.1 + 0.2) * ap(seg(t, T.nfill1 - 0.1, T.nfill1 + 0.45));
        if (a <= 0.002) return; ctx.strokeStyle = cor(a); desenhaTraco(ctx, tr, u);
      });
    });
    const fN = seg(t, T.nfill0, T.nfill1 + 0.1);
    if (fN > 0.002) { ctx.globalAlpha = fN; ctx.fillStyle = corLetra; fillLetras.forEach(ps => ps.forEach(p => ctx.fill(p))); ctx.globalAlpha = 1; }
  }

  return { quadro, dimensiona };
}
