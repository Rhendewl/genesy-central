import { describe, expect, it } from "vitest";
import { NAV_AREAS, tituloDaTela } from "../areas";
import { contornoDoDock, ladosDoDock } from "../dock-celular";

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

describe("contornoDoDock", () => {
  it("desenha duas metades espelhadas", () => {
    const d = contornoDoDock(366, 66, 38);
    expect(d.match(/M/g)).toHaveLength(2);
    expect(d).not.toContain("NaN");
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
