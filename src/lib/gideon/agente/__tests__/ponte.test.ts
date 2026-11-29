import { afterEach, describe, expect, it } from "vitest";
import { historicoCurto, lerRespostaAgente, modoGideon } from "../ponte";

describe("resposta da sessão do Gideon", () => {
  it("aceita texto, propostas de lançamento e ações", () => {
    const r = lerRespostaAgente({
      texto: "Pronto.",
      propostas: [{ tool: "registrar_despesa", args: { valor: 120, descricao: "Canva" } }],
      acoes: [{ tool: "criar_tarefa", resumo: "Tarefa \"Revisar CPL\"" }],
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.propostas[0].tool).toBe("registrar_despesa");
  });

  it("recusa texto vazio e proposta de ferramenta que não pede confirmação", () => {
    expect(lerRespostaAgente({ texto: " " }).ok).toBe(false);
    const r = lerRespostaAgente({ texto: "ok", propostas: [{ tool: "criar_tarefa", args: {} }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("registrar_receita");
  });

  it("corta o histórico", () => {
    const turnos = Array.from({ length: 15 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: "x".repeat(2000) }));
    const h = historicoCurto(turnos);
    expect(h).toHaveLength(10);
    expect(h[0].content).toHaveLength(1500);
  });
});

describe("modo do Gideon", () => {
  const antes = { ...process.env };
  afterEach(() => { process.env = { ...antes }; });
  it("usa o agente por padrão e a API só quando pedido e com chave", () => {
    delete process.env.GIDEON_MODO;
    process.env.ANTHROPIC_API_KEY = "k";
    expect(modoGideon()).toBe("agente");
    process.env.GIDEON_MODO = "api";
    expect(modoGideon()).toBe("api");
    delete process.env.ANTHROPIC_API_KEY;
    expect(modoGideon()).toBe("agente");
  });
});
