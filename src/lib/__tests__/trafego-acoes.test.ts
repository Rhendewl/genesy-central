import { describe, expect, it } from "vitest";
import { acaoDeStatus, camposParaMeta, situacao, traduzirErroDaMeta, variacao } from "../trafego-acoes";

describe("ações do tráfego", () => {
  it("lê o status da Meta e o traduzido das campanhas", () => {
    expect(situacao("ACTIVE")).toBe("ligado");
    expect(situacao("ativa")).toBe("ligado");
    expect(situacao("PAUSED")).toBe("pausado");
    expect(situacao("pausada")).toBe("pausado");
    expect(situacao("finalizada")).toBe("encerrado");
    expect(situacao("ARCHIVED")).toBe("encerrado");
    expect(situacao(null)).toBe("encerrado");
  });

  it("só oferece pausar ou ativar quando faz sentido", () => {
    expect(acaoDeStatus("ACTIVE")).toBe("pausar");
    expect(acaoDeStatus("pausada")).toBe("ativar");
    expect(acaoDeStatus("DELETED")).toBeNull();
  });

  it("manda o status certo para a Meta", () => {
    expect(camposParaMeta({ nivel: "anuncio", acao: "pausar" })).toEqual({ campos: { status: "PAUSED" } });
    expect(camposParaMeta({ nivel: "campanha", acao: "ativar" })).toEqual({ campos: { status: "ACTIVE" } });
  });

  it("manda o orçamento em centavos, no campo do tipo dele", () => {
    expect(camposParaMeta({ nivel: "conjunto", acao: "orcamento", valor: 50, tipo: "dia" })).toEqual({ campos: { daily_budget: "5000" } });
    expect(camposParaMeta({ nivel: "campanha", acao: "orcamento", valor: 1234.56, tipo: "total" })).toEqual({ campos: { lifetime_budget: "123456" } });
  });

  it("recusa orçamento inválido, exagerado ou em anúncio", () => {
    expect(camposParaMeta({ nivel: "conjunto", acao: "orcamento", valor: 0, tipo: "dia" })).toHaveProperty("erro");
    expect(camposParaMeta({ nivel: "conjunto", acao: "orcamento", valor: Number.NaN, tipo: "dia" })).toHaveProperty("erro");
    expect(camposParaMeta({ nivel: "conjunto", acao: "orcamento", valor: 500_000, tipo: "dia" })).toHaveProperty("erro");
    expect(camposParaMeta({ nivel: "anuncio", acao: "orcamento", valor: 50, tipo: "dia" })).toHaveProperty("erro");
    expect(camposParaMeta({ nivel: "conjunto", acao: "orcamento", valor: 50 })).toHaveProperty("erro");
  });

  it("calcula a variação do orçamento", () => {
    expect(variacao(50, 60)).toBe(20);
    expect(variacao(100, 50)).toBe(-50);
    expect(variacao(0, 50)).toBeNull();
  });

  it("explica os erros mais comuns da Meta", () => {
    expect(traduzirErroDaMeta("Error validating access token", 190)).toContain("Reconecte");
    expect(traduzirErroDaMeta("(#200) Permissions error", 200)).toContain("permissão");
    expect(traduzirErroDaMeta("Your budget is too low", 100)).toContain("mínimo");
    expect(traduzirErroDaMeta("User request limit reached", 17)).toContain("limitou");
  });
});
