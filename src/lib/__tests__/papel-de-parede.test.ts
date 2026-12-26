import { describe, expect, it } from "vitest";
import { medidaDoVideo } from "@/lib/video-de-fundo";
import { comVeu, ehVideo, imagemDe, lerPapel, medidaDoEnvio } from "@/lib/papel-de-parede";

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
  it("no vídeo, usa a capa como imagem", () => {
    expect(ehVideo("https://x/a.mp4")).toBe(true);
    expect(ehVideo("https://x/a.jpg")).toBe(false);
    expect(imagemDe("https://x/a.mp4")).toBe("https://x/a.jpg");
    expect(comVeu("https://x/a.mp4", "escuro")).toContain('url("https://x/a.jpg")');
  });
  it("reduz o vídeo para a tela, em medidas pares, e recorta em pé no celular", () => {
    expect(medidaDoVideo(3840, 2160, "computador")).toEqual({ largura: 1920, altura: 1080 });
    expect(medidaDoVideo(1280, 720, "computador")).toEqual({ largura: 1280, altura: 720 });
    expect(medidaDoVideo(1920, 1080, "celular")).toEqual({ largura: 498, altura: 1080 });
    expect(medidaDoVideo(2160, 3840, "celular")).toEqual({ largura: 738, altura: 1600 });
  });
});
