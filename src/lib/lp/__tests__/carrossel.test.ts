import { describe, expect, it } from "vitest";
import { copiasNaRoda, lugarNaRoda, mola, passosDoArrasto, PASSO } from "@/lib/lp/carrossel";

const x = (d: number, n = 8) => Number(/translateX\((-?[\d.]+)%/.exec(lugarNaRoda(d, n).transform)![1]);

describe("carrossel: passagem das fotos", () => {
  it("arrasto curto passa uma foto, rápido ou devagar, para os dois lados", () => {
    expect(passosDoArrasto(40 / 608, 0.9, 608)).toBe(1);
    expect(passosDoArrasto(40 / 608, 0, 608)).toBe(1);
    expect(passosDoArrasto(-40 / 608, 0, 608)).toBe(-1);
    expect(passosDoArrasto(25 / 225, 0, 225)).toBe(1);
  });

  it("toque tremido ou dedo que volta não passa", () => {
    expect(passosDoArrasto(8 / 608, 0, 608)).toBe(0);
    expect(passosDoArrasto(0.2, -1.5, 300)).toBe(0);
  });

  it("arrasto longo passa várias, no máximo três", () => {
    expect(passosDoArrasto(1.9, 0, 300)).toBe(2);
    expect(passosDoArrasto(2.6, 9, 300)).toBe(3);
  });

  it("no meio da passagem as fotos ficam lado a lado, e a vizinha para onde o dedo a leva", () => {
    expect(x(0.5) - x(-0.5)).toBeGreaterThanOrEqual(100);
    expect(x(1)).toBeCloseTo(PASSO * 100);
    expect(x(0)).toBe(0);
  });

  it("toda foto some antes de dar a volta, e as vizinhas ficam inteiras", () => {
    for (const total of [2, 3, 4, 5, 6, 12]) {
      const n = total * copiasNaRoda(total);
      expect(n).toBeGreaterThanOrEqual(5);
      expect(lugarNaRoda(n / 2, n).longe).toBe(true);
      expect(lugarNaRoda(1, n).opacidade).toBe("1.00");
    }
    expect(copiasNaRoda(1)).toBe(1);
  });

  it("a mola continua da velocidade do dedo, não passa do ponto e para", () => {
    let e = { x: 0.1, v: 1.2, parou: false };
    const primeiro = mola(e.x, e.v, 1, 1 / 60);
    expect((primeiro.x - e.x) * 60).toBeGreaterThan(1);
    let quadros = 0;
    while (!e.parou && quadros++ < 200) {
      e = mola(e.x, e.v, 1, 1 / 60);
      expect(e.x).toBeLessThanOrEqual(1.0001);
    }
    expect(e.x).toBe(1);
    expect(quadros).toBeLessThan(80);
  });
});
