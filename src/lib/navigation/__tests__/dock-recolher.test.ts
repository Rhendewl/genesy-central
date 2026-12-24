import { describe, expect, it } from "vitest";
import { contornoDoDock, contornoRecolhendo } from "@/lib/navigation/dock-contorno";
import { lerRolagem } from "@/hooks/useRecolherAoRolar";

const pontaEsquerda = (d: string) => Math.min(...[...d.matchAll(/[ML](-?[\d.]+),/g)].map(m => Number(m[1])));

describe("dock que recolhe no orbe", () => {
  it("aberto é o contorno normal e recolhido não tem barra", () => {
    expect(contornoRecolhendo(366, 66, 38, 0)).toBe(contornoDoDock(366, 66, 38, null));
    expect(contornoRecolhendo(366, 66, 38, 1)).toBe("");
  });

  it("encurta sempre na direção do orbe, sem número inválido", () => {
    let antes = 0;
    for (let k = 0.02; k < 0.98; k += 0.02) {
      const d = contornoRecolhendo(336, 66, 38, k);
      expect(d).not.toContain("NaN");
      if (!d) break;
      const x = pontaEsquerda(d);
      // Depois de 0,6 a ponta afina: o início da reta recua, mas a barra só diminui.
      if (k < 0.6) expect(x).toBeGreaterThanOrEqual(antes);
      expect(x).toBeLessThan(168 - 38);
      antes = x;
    }
  });

  const rolar = (ys: number[]) => {
    let estado = { y: ys[0], soma: 0 }, fim: boolean | null = null;
    for (const y of ys.slice(1)) { const r = lerRolagem(estado, y); estado = r.depois; if (r.recolher !== null) fim = r.recolher; }
    return fim;
  };

  it("recolhe ao descer, abre ao subir e ignora tremidas", () => {
    expect(rolar([0, 20, 45, 80])).toBe(true);
    expect(rolar([200, 210, 225, 235])).toBe(true);
    expect(rolar([300, 290, 280])).toBe(false);
    expect(rolar([300, 310, 302, 311, 304])).toBe(null);
  });

  it("perto do topo fica sempre aberto", () => {
    expect(rolar([60, 55, 38])).toBe(false);
    expect(rolar([0, 15, 35])).toBe(null);
  });
});
