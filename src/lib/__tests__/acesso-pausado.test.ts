import { describe, expect, it } from "vitest";
import { lerPausa, MOTIVOS_DE_PAUSA, situacaoDeAcesso } from "@/lib/acesso-pausado";

describe("acesso pausado", () => {
  it("separa pausado de desativado e deixa passar quem tem perfil ativo", () => {
    expect(situacaoDeAcesso([{ is_active: false, pausado_em: "2026-12-31" }])).toBe("pausado");
    expect(situacaoDeAcesso([{ is_active: false, pausado_em: null }])).toBe("sem_acesso");
    expect(situacaoDeAcesso([{ is_active: true }, { is_active: false, pausado_em: "2026-12-31" }])).toBe("ativo");
    expect(situacaoDeAcesso(null)).toBe("sem_acesso");
  });

  it("aceita todos os motivos prontos e exige texto no motivo livre", () => {
    for (const { key, titulo, mensagem } of MOTIVOS_DE_PAUSA.filter((m) => m.key !== "outro")) {
      expect(lerPausa({ motivo: key, titulo, mensagem })).toEqual({ motivo: key, titulo, mensagem });
    }
    expect(lerPausa({ motivo: "outro", titulo: " ", mensagem: "" })).toHaveProperty("erro");
    expect(lerPausa({ motivo: "inventado", titulo: "a", mensagem: "b" })).toHaveProperty("erro");
  });
});
