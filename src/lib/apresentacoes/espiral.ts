/**
 * Espiral infinita de fotos da capa (inspirada no InfiniteSpiral do React Bits),
 * em DOM puro porque o palco não é React. As posições saem de uma função pura
 * (`posicoesEspiral`); o engine só chama `quadro()` a cada frame.
 */

export interface EspiralOpcoes {
  /** Cards por segundo. */
  velocidade: number;
  raio: number;
  espacamento: number;
  perspectiva: number;
  cardsPorVolta: number;
  escalaCentro: number;
  /** Fração das pontas usada para esmaecer. */
  fade: number;
  /** Desfoque máximo nas pontas, em px. */
  blur: number;
}

/** Largura do card no palco (o CSS usa a mesma). */
export const ESPIRAL_CARD = { largura: 150, altura: 188 };

export const ESPIRAL_PADRAO: EspiralOpcoes = {
  velocidade: 0.38,
  // Raio que separa os dois cards que trocam de ordem (a meio card do centro),
  // mesmo com o giro do mouse: a troca de quem fica por cima nunca é vista.
  raio: 215,
  // Distância vertical entre cards = largura do card.
  espacamento: ESPIRAL_CARD.largura,
  perspectiva: 1100,
  cardsPorVolta: 7,
  escalaCentro: 1.3,
  fade: 0.44,
  blur: 6,
};

/** Mínimo de cards na espiral: com menos fotos, elas se repetem. */
export const ESPIRAL_MIN_CARDS = 7;

const limitar = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const modulo = (v: number, d: number) => ((v % d) + d) % d;
const suave = (min: number, max: number, v: number) => {
  const x = limitar((v - min) / (max - min || 1), 0, 1);
  return x * x * (3 - 2 * x);
};

export interface PosicaoCard {
  x: number;
  y: number;
  escala: number;
  opacidade: number;
  blur: number;
  z: number;
  /** 1 no centro (mais perto da tela), 0 longe dele. */
  foco: number;
}

/** Posição de cada card para um avanço (em cards) e um giro extra (graus). */
export function posicoesEspiral(total: number, avanco: number, giro: number, o: EspiralOpcoes = ESPIRAL_PADRAO): PosicaoCard[] {
  const metade = total / 2;
  const volta = Math.max(o.cardsPorVolta, 1);
  const inicioFade = limitar(1 - o.fade, 0, 0.98);
  return Array.from({ length: total }, (_, i) => {
    const off = modulo(i - avanco + metade, total) - metade;
    const dist = Math.abs(off);
    const borda = Math.min(dist / Math.max(metade, 1), 1);
    // O card se aproxima da tela ao chegar no centro e se afasta ao sair, em curva suave.
    const foco = Math.exp(-((off / 0.6) ** 2));
    const ang = ((off * (360 / volta) + giro) * Math.PI) / 180;
    const x = Math.sin(ang) * o.raio;
    const frente = (Math.cos(ang) + 1) / 2;
    return {
      x,
      y: off * o.espacamento,
      escala: (1 + (o.escalaCentro - 1) * foco) * (0.84 + 0.16 * frente),
      opacidade: 1 - suave(inicioFade, 1, borda),
      blur: o.blur * suave(0.35, 1, borda),
      // Mais perto do centro = por cima. Só troca entre cards simétricos ao centro,
      // que nesse momento estão separados (raio acima).
      z: Math.round((metade - dist) * 1000) + 1,
      foco,
    };
  });
}

/** Lista de fotos com repetição até o mínimo de cards. */
export function fotosEspiral(fotos: string[]): string[] {
  if (!fotos.length) return [];
  const out = [...fotos];
  while (out.length < ESPIRAL_MIN_CARDS) out.push(fotos[out.length % fotos.length]);
  return out;
}

export function aplicarPosicoes(cards: HTMLElement[], pos: PosicaoCard[]) {
  cards.forEach((card, i) => {
    const p = pos[i];
    if (!p) return;
    card.style.transform = `translate(-50%, -50%) translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${p.escala.toFixed(4)})`;
    card.style.opacity = p.opacidade.toFixed(3);
    card.style.filter = p.blur > 0.01 ? `blur(${p.blur.toFixed(2)}px)` : "none";
    card.style.zIndex = String(p.z);
    card.style.setProperty("--foco", p.foco.toFixed(3));
  });
}

/** Estado da animação: avanço contínuo e giro que segue o mouse. */
export class Espiral {
  private avanco = 0;
  private vel = 0;
  private giro = 0;
  private ultimo = 0;

  constructor(private o: EspiralOpcoes = ESPIRAL_PADRAO) {}

  quadro(cards: HTMLElement[], tempo: number, mouseX: number, mover: boolean) {
    const dt = this.ultimo ? Math.min((tempo - this.ultimo) / 1000, 0.05) : 0;
    this.ultimo = tempo;
    this.vel += ((mover ? this.o.velocidade : 0) - this.vel) * (1 - Math.exp(-dt * 7));
    this.avanco += this.vel * dt;
    // O mouse gira a hélice (até ±12°) com atraso suave.
    this.giro += (mouseX * 6.7 - this.giro) * (1 - Math.exp(-dt * 5));
    aplicarPosicoes(cards, posicoesEspiral(cards.length, this.avanco, this.giro, this.o));
  }

  /** Pausa a contagem de tempo (slide fora da tela) sem dar salto na volta. */
  parar() {
    this.ultimo = 0;
  }
}
