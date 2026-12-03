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

describe("palavras disfarçadas", () => {
  const lista = listaPalavras("fake, viado, golpe, 171, filho da puta, cu");

  it("pega números e símbolos no lugar de letras", () => {
    expect(temPalavraBloqueada("isso é f4ke", lista)).toBe(true);
    expect(temPalavraBloqueada("f@ke total", lista)).toBe(true);
    expect(temPalavraBloqueada("seu v1ad0", lista)).toBe(true);
    expect(temPalavraBloqueada("vi4ad0", lista)).toBe(true);
    expect(temPalavraBloqueada("g0lp3", lista)).toBe(true);
    expect(temPalavraBloqueada("isso é 171", lista)).toBe(true);
  });

  it("pega letras repetidas e separadas", () => {
    expect(temPalavraBloqueada("FAAAKEEE", lista)).toBe(true);
    expect(temPalavraBloqueada("f a k e", lista)).toBe(true);
    expect(temPalavraBloqueada("f.a.k.e", lista)).toBe(true);
    expect(temPalavraBloqueada("filho da pvta", lista)).toBe(false);
    expect(temPalavraBloqueada("filho da put4", lista)).toBe(true);
  });

  it("não bloqueia mensagens normais com números", () => {
    expect(temPalavraBloqueada("tenho 10 anos de mercado", lista)).toBe(false);
    expect(temPalavraBloqueada("comecei em 2017", lista)).toBe(false);
    expect(temPalavraBloqueada("o curso é bom", lista)).toBe(false);
  });
});
