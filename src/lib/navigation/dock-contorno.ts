/**
 * Contornos do dock. O Gideon fica num recorte redondo que atravessa a barra, e os
 * módulos nascem do ícone tocado, numa forma só com ela (fusão).
 */
const n = (v: number) => Math.round(v * 100) / 100;
const CANTO = 7;

/** Onde o canto arredondado do recorte encosta na barra e no círculo. `meia` é metade da espessura. */
function encaixe(meia: number, raio: number) {
  const d = Math.sqrt((raio + CANTO) ** 2 - (meia - CANTO) ** 2);
  return { d, ao: d * (1 - CANTO / (raio + CANTO)), dentro: CANTO + ((meia - CANTO) * CANTO) / (raio + CANTO) };
}

export interface FusaoLateral { y: number; ate: number }

/** Dock do computador, em pé. `recorte` é o do Gideon; `fusao`, a cápsula que sai para a direita. */
export function contornoLateral(largura: number, altura: number, recorte: { y: number; raio: number } | null, fusao: FusaoLateral | null): string {
  const w = largura, h = altura, r = 22, f = CANTO;
  const capsula = (de: number, ate: number) => {
    if (!fusao || fusao.ate <= 1 || fusao.y < de || fusao.y > ate) return "";
    const k = Math.min(1, fusao.ate / 40), m = 23 * k, g = 16 * k, x = w + fusao.ate, y = fusao.y;
    return `V${n(y - m - g)} A${n(g)},${n(g)} 0 0 0 ${n(w + g)},${n(y - m)} H${n(x - m)} A${n(m)},${n(m)} 0 0 1 ${n(x - m)},${n(y + m)} H${n(w + g)} A${n(g)},${n(g)} 0 0 0 ${w},${n(y + m + g)} `;
  };
  const topo = `M0,${r} A${r},${r} 0 0 1 ${r},0 H${w - r} A${r},${r} 0 0 1 ${w},${r} `;
  const base = `V${h - r} A${r},${r} 0 0 1 ${w - r},${h} H${r} A${r},${r} 0 0 1 0,${h - r} Z`;
  if (!recorte) return topo + capsula(0, h) + base;
  const { y, raio: R } = recorte, e = encaixe(w / 2, R);
  return topo + capsula(0, y)
    + `V${n(y - e.d)} A${f},${f} 0 0 1 ${n(w - e.dentro)},${n(y - e.ao)} A${R},${R} 0 0 0 ${n(e.dentro)},${n(y - e.ao)} A${f},${f} 0 0 1 0,${n(y - e.d)} Z `
    + `M0,${n(y + e.d)} A${f},${f} 0 0 1 ${n(e.dentro)},${n(y + e.ao)} A${R},${R} 0 0 0 ${n(w - e.dentro)},${n(y + e.ao)} A${f},${f} 0 0 1 ${w},${n(y + e.d)} `
    + capsula(y, h) + base;
}

/** Distância entre a barra do celular e o painel que nasce dela. */
export const VAO_DO_PAINEL = 13;
export interface Painel { icone: number; alto: number; abertura: number }

/** Dock do celular, deitado. O painel sobe do ícone por um pescoço e se abre na largura da barra. */
export function contornoDoDock(largura: number, altura: number, raio: number, painel: Painel | null, dy = 0): string {
  const w = largura, h = altura, r = h / 2, c = w / 2, f = CANTO, R = raio, e = encaixe(h / 2, R);
  const P = (x: number, y: number) => `${n(x)},${n(y + dy)}`;
  let ramo = "";
  if (painel && painel.abertura > 0.01) {
    const k = painel.abertura, inicio = Math.min(1, k * 2.6), g = (VAO_DO_PAINEL / 2) * inicio, vao = VAO_DO_PAINEL * inicio;
    const alto = Math.max(0, painel.alto * k), pr = Math.min(26, alto / 2), x = painel.icone;
    // O pescoço cabe entre a ponta redonda da barra e o recorte, mesmo em tela estreita.
    const folga = x < c ? Math.min(x - r, c - e.d - x) : Math.min(w - r - x, x - c - e.d);
    const m = Math.max(8, Math.min(19, folga - g)), a = x - m, b = x + m;
    const t = Math.max(0, Math.min(1, (k - 0.08) / 0.55)), s = 1 - (1 - t) ** 3;
    const x0 = (a - g - pr) * (1 - s), x1 = (b + g + pr) + (w - (b + g + pr)) * s;
    ramo = `L${P(a - g, 0)} A${n(g)},${n(g)} 0 0 0 ${P(a, -g)} A${n(g)},${n(g)} 0 0 0 ${P(a - g, -vao)} L${P(x0 + pr, -vao)} A${n(pr)},${n(pr)} 0 0 1 ${P(x0, -vao - pr)} L${P(x0, -vao - alto + pr)} A${n(pr)},${n(pr)} 0 0 1 ${P(x0 + pr, -vao - alto)} `
      + `L${P(x1 - pr, -vao - alto)} A${n(pr)},${n(pr)} 0 0 1 ${P(x1, -vao - alto + pr)} L${P(x1, -vao - pr)} A${n(pr)},${n(pr)} 0 0 1 ${P(x1 - pr, -vao)} L${P(b + g, -vao)} A${n(g)},${n(g)} 0 0 0 ${P(b, -g)} A${n(g)},${n(g)} 0 0 0 ${P(b + g, 0)} `;
  }
  const naEsquerda = !!painel && painel.icone < c;
  return `M${P(r, 0)} ${naEsquerda ? ramo : ""}L${P(c - e.d, 0)} A${f},${f} 0 0 1 ${P(c - e.ao, e.dentro)} A${R},${R} 0 0 0 ${P(c - e.ao, h - e.dentro)} A${f},${f} 0 0 1 ${P(c - e.d, h)} L${P(r, h)} A${r},${r} 0 0 1 ${P(r, 0)} Z `
    + `M${P(c + e.d, 0)} ${naEsquerda ? "" : ramo}L${P(w - r, 0)} A${r},${r} 0 0 1 ${P(w - r, h)} L${P(c + e.d, h)} A${f},${f} 0 0 1 ${P(c + e.ao, h - e.dentro)} A${R},${R} 0 0 0 ${P(c + e.ao, e.dentro)} A${f},${f} 0 0 1 ${P(c + e.d, 0)} Z`;
}
