/**
 * Matemática do vidro que curva o fundo, no estilo da Apple: o meio fica parado e só a borda trabalha.
 * Usada pelo dock (VidroDoDock) e pelos cartões que ficam direto sobre o papel de parede (LentesDaTela).
 */
export interface Recorte { x: number; y: number; raio: number }
interface Campo { W: number; H: number; L: number; dist: Float32Array }

/** Perfil de quarto de círculo: zero até `largura` px da borda, em "S" contínuo, e `forca` px na beirada. */
export const curvaDaBorda = (largura: number, forca: number) => (s: number) => {
  const t = Math.min(1, Math.max(0, 1 - s / largura));
  return forca * (1 - Math.sqrt(1 - t * t));
};

/**
 * Distância de cada ponto até a borda (negativa dentro), com 1 ponto de margem em volta para medir a
 * direção da borda pelos vizinhos. `emenda` arredonda o encontro entre a borda e o recorte.
 */
export function campoDaForma(w: number, h: number, canto: number, recorte: Recorte | null, emenda: number, detalhe: number): Campo {
  const W = Math.round(w * detalhe), H = Math.round(h * detalhe), L = W + 2, dist = new Float32Array(L * (H + 2));
  for (let j = 0; j < H + 2; j++) for (let i = 0; i < L; i++) {
    const x = (i - 0.5) / detalhe, y = (j - 0.5) / detalhe;
    const qx = Math.abs(x - w / 2) - w / 2 + canto, qy = Math.abs(y - h / 2) - h / 2 + canto;
    let d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - canto;
    if (recorte) {
      const furo = recorte.raio - Math.hypot(x - recorte.x, y - recorte.y);
      const m = Math.max(0, emenda - Math.abs(d - furo)) / emenda;
      d = Math.max(d, furo) + (m * m * emenda) / 4;
    }
    dist[j * L + i] = d;
  }
  return { W, H, L, dist };
}

type Pintura = (s: number, nx: number, ny: number) => [number, number, number, number];
function pintar({ W, H, L, dist }: Campo, cor: Pintura, area = { x: 0, y: 0, w: W, h: H }): string {
  const canvas = document.createElement("canvas");
  canvas.width = area.w; canvas.height = area.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(area.w, area.h);
  for (let j = 0; j < area.h; j++) for (let i = 0; i < area.w; i++) {
    const c = (j + area.y + 1) * L + i + area.x + 1;
    const gx = dist[c + 1] - dist[c - 1], gy = dist[c + L] - dist[c - L], g = Math.hypot(gx, gy) || 1;
    img.data.set(cor(-dist[c], gx / g, gy / g), (j * area.w + i) * 4);
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

/** Mapa de deslocamento. Sempre puxa para dentro: do lado de fora não há imagem. */
export function mapaDaBorda(campo: Campo, curva: (s: number) => number, area?: { x: number; y: number; w: number; h: number }): string {
  const topo = curva(0);
  return pintar(campo, (s, nx, ny) => {
    const f = curva(Math.max(0, s)) / topo;
    return [128 - 127 * nx * f, 128 - 127 * ny * f, 128, 255];
  }, area);
}

/**
 * Luz da beirada, como máscara: vem de cima e de baixo, com um fio fino e um brilho que se apaga sem
 * degraus. Nas laterais quase some.
 */
export function luzDaBorda(campo: Campo): string {
  return pintar(campo, (s, _nx, ny) => {
    if (s < -0.4) return [0, 0, 0, 0];
    const fio = Math.max(0, 1 - Math.abs(s - 0.35) / 0.5) * 0.36, d = Math.max(0, s);
    const brilho = 0.085 * Math.exp(-d / 2.6) + 0.03 * Math.exp(-d / 7);
    return [0, 0, 0, 255 * Math.min(1, (fio + brilho) * (0.1 + 0.9 * Math.abs(ny) ** 1.4))];
  });
}
