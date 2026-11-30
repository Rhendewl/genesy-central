import { describe, expect, it } from "vitest";
import { ANG_AUREO, calcularAneis, mult, PHI, raioBase, rotEixo } from "../orbe-cristal-aneis";

const parado = { fase: 0, tempo: 0, pensa: 0, mouse: [0, 0] as [number, number] };

describe("anéis áureos do orbe", () => {
  it("cada anel tem 1/φ do raio do anterior", () => {
    const { raios } = calcularAneis(parado);
    for (let k = 1; k < 5; k++) expect(raios[k - 1] / raios[k]).toBeCloseTo(PHI, 5);
    expect(raios[0]).toBeCloseTo(raioBase(0), 6);
  });

  it("ângulo áureo é 137,5°", () => {
    expect((ANG_AUREO * 180) / Math.PI).toBeCloseTo(137.508, 2);
  });

  it("as matrizes são rotações (ortonormais)", () => {
    const { matrizes } = calcularAneis({ ...parado, fase: 3.2, tempo: 7, pensa: 0.6, mouse: [0.4, -0.7] });
    for (let k = 0; k < 5; k++) {
      const M = matrizes.subarray(k * 9, k * 9 + 9);
      const Mt = new Float32Array([M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]]);
      const I = mult(M, Mt);
      [1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((v, i) => expect(I[i]).toBeCloseTo(v, 4));
    }
  });

  it("rotEixo gira em torno do eixo dado", () => {
    const R = rotEixo([0, 0, 1], Math.PI / 2);
    // coluna 0 = imagem de (1,0,0) → (0,1,0)
    expect(R[0]).toBeCloseTo(0, 6);
    expect(R[1]).toBeCloseTo(1, 6);
  });

  it("o mouse inclina os anéis e sem mouse nada muda", () => {
    const a = calcularAneis(parado).matrizes;
    const b = calcularAneis({ ...parado, mouse: [0, 0] }).matrizes;
    const c = calcularAneis({ ...parado, mouse: [0.8, 0.3] }).matrizes;
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
  });

  it("pensando faz os anéis respirarem", () => {
    const r0 = calcularAneis({ ...parado, tempo: 1 }).raios[0];
    const r1 = calcularAneis({ ...parado, tempo: 1, pensa: 1 }).raios[0];
    expect(r1).not.toBeCloseTo(r0, 4);
  });
});
