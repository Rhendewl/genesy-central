/**
 * Contas do carrossel em perspectiva das landing pages (sem React, para testar
 * à parte): onde cada foto fica, quantas fotos um arrasto passa e a mola que
 * leva o movimento até o fim.
 */

/** Distância circular de `i` até `pos` numa roda de `n` fotos (entre -n/2 e n/2). */
export function distanciaCircular(i: number, pos: number, n: number): number {
  let d = (i - pos) % n;
  if (d > n / 2) d -= n;
  if (d <= -n / 2) d += n;
  return d + 0; // evita o -0
}

/** Quanto o dedo anda, em larguras de foto, para passar uma. É a distância entre o centro e a vizinha: a foto fica presa ao dedo. */
export const PASSO = 0.8;

/**
 * Quantas vezes a lista se repete na roda. Com menos de 5 fotos, a que dá a volta
 * trocaria de lado à vista; repetida, ela já está nos dois lados.
 */
export function copiasNaRoda(total: number): number {
  return total < 2 ? 1 : Math.ceil(5 / total);
}

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Lugar de uma foto a uma distância `d` do centro (pode ser fração) numa roda de `n`.
 * No meio da passagem (d = 0,5) as duas fotos ficam lado a lado, sem se cobrir:
 * é ali que trocam de ordem, e por isso nenhuma pula na frente da outra.
 */
export function lugarNaRoda(d: number, n: number) {
  const a = Math.abs(d);
  const s = Math.sign(d);
  const perto = Math.min(a, 1);
  const alem = Math.max(0, a - 1);
  const x = 1.2 * perto - 0.4 * perto * perto + 0.4 * alem;
  const giro = 30 * perto * perto * (3 - 2 * perto);
  // Some antes de dar a volta (em n/2) e nunca passa da terceira posição.
  const visivel = n < 2 ? 1 : entre((Math.min(3, n / 2) - a) * 2, 0, 1);
  return {
    transform: `translateX(${(s * x * 100).toFixed(2)}%) translateZ(${(-170 * perto - 120 * alem).toFixed(1)}px) rotateY(${(-s * giro).toFixed(2)}deg)`,
    /** Intensidade do véu: 0 no centro, 1 nas vizinhas, 2 nas seguintes. */
    veu: Math.min(a, 2).toFixed(3),
    z: String(30 - Math.round(a * 10)),
    opacidade: visivel.toFixed(2),
    longe: visivel <= 0.01,
  };
}

/**
 * Fotos a passar quando o dedo solta. `andou` e `vel` em fotos (positivo = próximas);
 * `px` = quantos pixels valem uma foto. Arrasto curto, rápido ou devagar, sempre passa
 * uma; voltar o dedo antes de soltar desiste. Conta o que o dedo andou, não onde a foto
 * estava, para dois arrastos seguidos somarem.
 */
export function passosDoArrasto(andou: number, vel: number, px: number): number {
  const desistiu = Math.abs(vel) > 0.35 && Math.sign(vel) !== Math.sign(andou) && Math.abs(andou) < 0.5;
  if (desistiu) return 0;
  const passos = Math.round(andou + vel * 0.16);
  if (!passos && Math.abs(andou) * px > 18) return Math.sign(andou);
  return entre(passos, -3, 3) + 0;
}

/** Firmeza da mola: quanto maior, mais rápido assenta. */
const FIRMEZA = 10.5;

/** Um quadro da mola (sem balanço): sai da velocidade em que o dedo soltou e assenta macio no alvo. */
export function mola(x: number, v: number, alvo: number, dt: number): { x: number; v: number; parou: boolean } {
  const falta = x - alvo;
  const c = v + FIRMEZA * falta;
  const k = Math.exp(-FIRMEZA * dt);
  const nx = alvo + (falta + c * dt) * k;
  const nv = (v - FIRMEZA * c * dt) * k;
  const parou = Math.abs(nx - alvo) < 0.0008 && Math.abs(nv) < 0.01;
  return parou ? { x: alvo, v: 0, parou } : { x: nx, v: nv, parou };
}
