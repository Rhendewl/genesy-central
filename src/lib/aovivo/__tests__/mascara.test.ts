import { describe, expect, it } from "vitest";
import { mascaraTelefone } from "../mascara";

describe("mascaraTelefone", () => {
  it("formata enquanto digita", () => {
    expect(mascaraTelefone("8")).toBe("(8");
    expect(mascaraTelefone("85")).toBe("(85");
    expect(mascaraTelefone("859")).toBe("(85) 9");
    expect(mascaraTelefone("8599999")).toBe("(85) 9999-9");
    expect(mascaraTelefone("85999998888")).toBe("(85) 99999-8888");
  });
  it("fixo com 10 números", () => {
    expect(mascaraTelefone("8532221111")).toBe("(85) 3222-1111");
  });
  it("limita a 11 números e tira o +55 colado", () => {
    expect(mascaraTelefone("859999988889999")).toBe("(85) 99999-8888");
    expect(mascaraTelefone("+55 85 99999-8888")).toBe("(85) 99999-8888");
  });
  it("apagar volta sem travar", () => {
    expect(mascaraTelefone("(85")).toBe("(85");
    expect(mascaraTelefone("(85) ")).toBe("(85");
    expect(mascaraTelefone("")).toBe("");
  });
});
