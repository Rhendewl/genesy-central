import { describe, expect, it } from "vitest";
import { faixaDoReel, montarPauta, partesDaPauta, prontaPraFila, segundosFalados } from "../prancheta";
import type { Pauta } from "../regras";

const base = { id: "x", titulo: "t", abertura: 0, porque: null, observacao: null, fontes: [], segundos: null, publicar_em: null, status: "sugerida", gravada_em: null, publicada_em: null, ig_media_id: null, ig_permalink: null, ig_ignorar: [] } as unknown as Pauta;

describe("Prancheta", () => {
  it("estima o tempo de fala", () => {
    expect(segundosFalados(["um dois três quatro cinco", "seis sete oito nove dez"])).toBe(4);
    expect(faixaDoReel(0)).toBe("vazio");
    expect(faixaDoReel(20)).toBe("curto");
    expect(faixaDoReel(40)).toBe("ok");
    expect(faixaDoReel(70)).toBe("longo");
  });
  it("divide o carrossel do canteiro em capa e slides", () => {
    const p = { ...base, tipo: "carrossel", aberturas: ["Capa"], roteiro: "1. Primeiro\n\n2. Segundo\n\n3. Comenta ICEBERG" } as Pauta;
    const partes = partesDaPauta(p);
    expect(partes.map((x) => x.antes)).toEqual(["Capa", "Primeiro", "Segundo", "Comenta ICEBERG"]);
    expect(partes.at(-1)?.sub).toContain("CTA");
  });
  it("monta a pauta com o que ele escreveu", () => {
    expect(montarPauta("carrossel", ["Capa", "Um", "", "Dois"])).toEqual({ aberturas: ["Capa"], roteiro: "1. Um\n\n2. Dois", segundos: null });
    const reel = montarPauta("reel", ["Gancho forte aqui", "Fala um", "Fala dois"]);
    expect(reel.aberturas).toEqual(["Gancho forte aqui"]);
    expect(reel.roteiro).toBe("Fala um\n\nFala dois");
    expect(prontaPraFila("reel", ["Gancho", ""])).toBe(false);
    expect(prontaPraFila("frase", ["Frase", ""])).toBe(true);
  });
});
