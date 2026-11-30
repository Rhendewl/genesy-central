// ─────────────────────────────────────────────────────────────────────────────
// Anéis áureos do orbe do Gideon
//
// Cinco anéis prateados dentro de um cristal. A proporção áurea manda em tudo:
//   • raio de cada anel = 1/φ do anterior (100%, 62%, 38%, 24%, 15%)
//   • eixos de giro espalhados pelo ângulo áureo (137,5°)
//   • velocidade multiplica por √φ a cada anel para dentro, alternando o sentido
//
// A posição dos anéis é calculada aqui, uma vez por quadro, e vai para o shader
// como matrizes. Assim a GPU não refaz essas contas em cada ponto da imagem.
// Matrizes 3×3 em ordem de coluna (como o GLSL espera).
// ─────────────────────────────────────────────────────────────────────────────

export const PHI = (1 + Math.sqrt(5)) / 2;
export const ANG_AUREO = Math.PI * (3 - Math.sqrt(5)); // 137,5° em radianos
export const N_ANEIS = 5;
/** Quanto os anéis inclinam em direção ao mouse (radianos por unidade de distância do centro). */
export const INCLINACAO_MOUSE = 1.15;

type Mat3 = Float32Array;

/** Rotação de `ang` em torno do eixo unitário `a` (mesma fórmula do GLSL). */
export function rotEixo(a: [number, number, number], ang: number): Mat3 {
  const [x, y, z] = a;
  const c = Math.cos(ang), s = Math.sin(ang), k = 1 - c;
  return new Float32Array([
    c + x * x * k, y * x * k + z * s, z * x * k - y * s,
    x * y * k - z * s, c + y * y * k, z * y * k + x * s,
    x * z * k + y * s, y * z * k - x * s, c + z * z * k,
  ]);
}

/** A·B em ordem de coluna. */
export function mult(A: Mat3, B: Mat3): Mat3 {
  const C = new Float32Array(9);
  for (let col = 0; col < 3; col++)
    for (let lin = 0; lin < 3; lin++) {
      let soma = 0;
      for (let k = 0; k < 3; k++) soma += A[k * 3 + lin] * B[col * 3 + k];
      C[col * 3 + lin] = soma;
    }
  return C;
}

function normalizar(v: [number, number, number]): [number, number, number] {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
}

export interface EstadoAneis {
  /** Tempo da animação (acumulado, sem saltos). */
  fase: number;
  /** Relógio real em segundos, para as oscilações. */
  tempo: number;
  /** 0..1: quanto o Gideon está "pensando". */
  pensa: number;
  /** Posição do mouse no orbe, já suavizada pela mola (-1..1). */
  mouse: [number, number];
}

export interface Aneis {
  matrizes: Float32Array; // 5 × 9
  raios: Float32Array; // 5
  espessuras: Float32Array; // 5
}

/** Raio de base do anel k (sem a "respiração" do modo pensando). */
export function raioBase(k: number) {
  return 0.8 * Math.pow(1 / PHI, k);
}

export function calcularAneis({ fase, tempo, pensa, mouse }: EstadoAneis, saida?: Aneis): Aneis {
  const out = saida ?? {
    matrizes: new Float32Array(N_ANEIS * 9),
    raios: new Float32Array(N_ANEIS),
    espessuras: new Float32Array(N_ANEIS),
  };

  // Hover: o conjunto inteiro inclina na direção do mouse (até ~75° na borda do orbe)
  const mm = Math.hypot(mouse[0], mouse[1]);
  const G = mm > 1e-4 ? rotEixo(normalizar([-mouse[1], mouse[0], 0]), -Math.min(mm, 1.15) * INCLINACAO_MOUSE) : null;

  for (let k = 0; k < N_ANEIS; k++) {
    // Pensando: os anéis "respiram" um depois do outro, de dentro para fora
    const R = raioBase(k) * (1 + pensa * 0.07 * Math.sin(tempo * 1.15 - k * 0.9));
    out.raios[k] = R;
    out.espessuras[k] = 0.011 + 0.02 * R;

    const th = k * ANG_AUREO;
    const ph = Math.acos(1 - (2 * (k + 0.5)) / N_ANEIS);
    const eixo = normalizar([Math.cos(th) * Math.sin(ph), Math.cos(ph), Math.sin(th) * Math.sin(ph)]);
    const w = 0.9 * Math.pow(PHI, k * 0.5) * (k % 2 === 0 ? 1 : -1);
    const ang = fase * w + k * 1.7 + pensa * 0.8 * Math.sin(tempo * 0.7 + k * 1.3);

    let M = mult(rotEixo(normalizar([1, 0.35 * k, 0.25]), 1.1 + k * ANG_AUREO), rotEixo(eixo, ang));
    if (G) M = mult(M, G);
    out.matrizes.set(M, k * 9);
  }
  return out;
}
