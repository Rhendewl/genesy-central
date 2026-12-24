import { describe, expect, it } from "vitest";
import { comVeu, lerPapel, medidaDoEnvio } from "@/lib/papel-de-parede";

describe("papel de parede", () => {
  it("só aceita endereço http(s) e preenche o que falta com nulo", () => {
    expect(lerPapel({ escuro_celular: "https://x/a.jpg", claro_celular: "javascript:1", outro: "https://y" })).toEqual({ escuro_computador: null, escuro_celular: "https://x/a.jpg", claro_computador: null, claro_celular: null });
    expect(lerPapel(null).escuro_computador).toBe(null);
  });
  it("reduz mantendo a proporção, cobrindo a tela, e nunca amplia", () => {
    expect(medidaDoEnvio(5120, 2880, "computador")).toEqual({ largura: 2560, altura: 1440 });
    expect(medidaDoEnvio(6000, 6000, "computador")).toEqual({ largura: 2560, altura: 2560 });
    expect(medidaDoEnvio(800, 600, "celular")).toEqual({ largura: 800, altura: 600 });
  });
  it("não deixa o endereço sair das aspas do CSS", () => {
    expect(comVeu('https://x/a".jpg', "escuro")).toContain("a%22.jpg");
  });
});
