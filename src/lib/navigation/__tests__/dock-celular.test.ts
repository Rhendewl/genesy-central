import { describe, expect, it } from "vitest";
import { NAV_AREAS, tituloDaTela } from "../areas";
import { ladosDoDock } from "../dock-celular";
import { contornoDoDock, contornoLateral } from "../dock-contorno";

const ids = (lados: ReturnType<typeof ladosDoDock>) => lados.map(l => l.map(a => a.id));

describe("ladosDoDock", () => {
  it("põe três áreas de cada lado para quem vê tudo, sem Configurações", () => {
    expect(ids(ladosDoDock(NAV_AREAS))).toEqual([["inicio", "equipe", "comercial"], ["marketing", "clientes", "financeiro"]]);
  });
  it("completa o par com Configurações quando o número de áreas é ímpar", () => {
    const poucas = NAV_AREAS.filter(a => ["inicio", "equipe", "comercial", "config"].includes(a.id));
    expect(ids(ladosDoDock(poucas))).toEqual([["inicio", "equipe"], ["comercial", "config"]]);
  });
  it("aceita só o Início", () => {
    expect(ids(ladosDoDock(NAV_AREAS.filter(a => a.id === "inicio")))).toEqual([["inicio"], []]);
  });
});

describe("contornos do dock", () => {
  const pedacos = (d: string) => d.match(/M/g)?.length;
  it("celular: duas metades, com ou sem painel, em qualquer largura", () => {
    for (const largura of [296, 336, 366, 460]) for (const abertura of [0, 0.05, 0.5, 1, 1.06]) {
      const passo = (largura - 102) / 6;
      for (const icone of [9 + passo * 1.5, 9 + passo * 2.5, largura - 9 - passo * 2.5]) {
        const d = contornoDoDock(largura, 66, 38, { icone, alto: 190, abertura });
        expect(d).not.toContain("NaN");
        expect(pedacos(d)).toBe(2);
      }
    }
    expect(pedacos(contornoDoDock(366, 66, 38, null))).toBe(2);
  });
  it("computador: o recorte do Gideon divide a barra; sem ele, é uma forma só", () => {
    expect(pedacos(contornoLateral(58, 836, { y: 550, raio: 38 }, { y: 232, ate: 300 }))).toBe(2);
    expect(pedacos(contornoLateral(58, 836, null, null))).toBe(1);
    expect(contornoLateral(58, 836, { y: 550, raio: 38 }, { y: 232, ate: 20 })).not.toContain("NaN");
  });
});

describe("tituloDaTela", () => {
  it("usa o nome do módulo, inclusive em telas internas", () => {
    expect(tituloDaTela("/")).toBeNull();
    expect(tituloDaTela("/crm")).toBe("CRM");
    expect(tituloDaTela("/trafego")).toBe("Tráfego pago");
    expect(tituloDaTela("/formularios/abc/editor")).toBe("Formulários");
    expect(tituloDaTela("/configuracoes/meu-perfil")).toBe("Configurações");
  });
  it("usa o nome da área quando os módulos são abas da mesma página", () => {
    expect(tituloDaTela("/clientes")).toBe("Clientes");
  });
});
