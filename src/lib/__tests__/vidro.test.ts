import { describe, expect, it } from "vitest";
import { campoDaForma, curvaDaBorda } from "@/lib/vidro";

describe("vidro que curva a borda", () => {
  it("não mexe no meio e cresce sem quina até a beirada", () => {
    const c = curvaDaBorda(21, 34);
    expect(c(0)).toBeCloseTo(34);
    expect(c(21)).toBe(0);
    expect(c(60)).toBe(0);
    for (let s = 1; s <= 21; s++) expect(c(s)).toBeLessThan(c(s - 1));
    expect(c(20)).toBeLessThan(0.1);
  });

  it("mede a distância até a borda e até o recorte", () => {
    const { L, dist } = campoDaForma(100, 60, 20, { x: 50, y: 30, raio: 15 }, 1, 1);
    const em = (x: number, y: number) => dist[(y + 1) * L + x + 1];
    expect(em(50, 2)).toBeCloseTo(-2.5, 0);
    expect(em(50, 30)).toBeGreaterThan(10);
    expect(em(0, 0)).toBeGreaterThan(5);
  });
});
