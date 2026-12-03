import { describe, expect, it } from "vitest";
import { listaPalavras, temPalavraBloqueada } from "../moderacao";

describe("palavras bloqueadas", () => {
  const lista = listaPalavras("golpe, pirâmide ,  reembolso\nnão funciona, golpe");

  it("lê a lista separada por vírgula, sem repetidos", () => {
    expect(lista).toEqual(["golpe", "piramide", "reembolso", "nao funciona"]);
  });

  it("acha a palavra inteira sem ligar para maiúsculas e acentos", () => {
    expect(temPalavraBloqueada("Isso é GOLPE!", lista)).toBe(true);
    expect(temPalavraBloqueada("esquema de piramide", lista)).toBe(true);
    expect(temPalavraBloqueada("quero o REEMBOLSO.", lista)).toBe(true);
  });

  it("não bloqueia parte de outra palavra", () => {
    expect(temPalavraBloqueada("fui golpeado pela vida kkk", lista)).toBe(false);
  });

  it("bloqueia expressões com mais de uma palavra", () => {
    expect(temPalavraBloqueada("isso nao funciona pra mim", lista)).toBe(true);
  });

  it("lista vazia não bloqueia nada", () => {
    expect(temPalavraBloqueada("golpe", [])).toBe(false);
  });
});
