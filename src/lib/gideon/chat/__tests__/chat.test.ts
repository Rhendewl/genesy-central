import { describe, expect, it } from "vitest";
import { FERRAMENTAS_CHAT, ferramentaPorNome } from "@/lib/gideon/chat/ferramentas";
import { custoUsd, mesAtual } from "@/lib/gideon/chat/uso";
import { promptGideon } from "@/lib/gideon/chat/prompt";
import { mensagemDeErro } from "@/lib/gideon/chat/erros";

describe("ferramentas do chat", () => {
  it("lançamentos financeiros sempre pedem confirmação", () => {
    for (const nome of ["registrar_receita", "registrar_despesa", "marcar_receita_paga"]) {
      expect(ferramentaPorNome(nome)?.tipo).toBe("confirmar");
    }
  });

  it("só tarefa e nota gravam direto", () => {
    expect(FERRAMENTAS_CHAT.filter(f => f.tipo === "direta").map(f => f.name).sort()).toEqual(["criar_nota", "criar_tarefa"]);
  });

  it("não expõe ferramentas que mexem em criativos ou na esteira", () => {
    const nomes = FERRAMENTAS_CHAT.map(f => f.name);
    expect(nomes).not.toContain("salvar_criativo");
    expect(nomes).not.toContain("atualizar_criativo");
    expect(nomes).not.toContain("esteira_registrar");
  });

  it("todas têm schema de objeto e nomes únicos", () => {
    const nomes = new Set<string>();
    for (const f of FERRAMENTAS_CHAT) {
      expect(f.input_schema.type).toBe("object");
      expect(nomes.has(f.name)).toBe(false);
      nomes.add(f.name);
    }
  });

  it("o resumo do cartão mostra valor e data", () => {
    const resumo = ferramentaPorNome("registrar_despesa")!.resumo!({ valor: 300, descricao: "Canva", categoria: "ferramentas", data: "2026-11-29" });
    expect(resumo).toContain("300,00");
    expect(resumo).toContain("29/11/2026");
    expect(resumo).toContain("ferramentas");
  });
});

describe("uso e prompt", () => {
  it("calcula o custo pela tabela do Sonnet", () => {
    expect(custoUsd({ input_tokens: 1_000_000, output_tokens: 100_000 })).toBeCloseTo(3);
    expect(custoUsd({ input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000 })).toBeCloseTo(0.1);
  });

  it("mês no horário de Fortaleza", () => {
    expect(mesAtual(new Date("2026-12-01T02:00:00Z"))).toBe("2026-11");
  });

  it("o prompt traz nome, data e as regras de confirmação", () => {
    const p = promptGideon({ nome: "Lancaster", hoje: "domingo, 29 de novembro de 2026" });
    expect(p).toContain("Lancaster");
    expect(p).toContain("29 de novembro");
    expect(p).toContain("cartão de confirmação");
  });
});

describe("erros da IA", () => {
  it("explica falta de crédito, chave recusada e limite", () => {
    expect(mensagemDeErro(Object.assign(new Error("400 Your credit balance is too low to access the Anthropic API"), { status: 400 }))).toContain("sem créditos");
    expect(mensagemDeErro(Object.assign(new Error("invalid x-api-key"), { status: 401 }))).toContain("chave da IA foi recusada");
    expect(mensagemDeErro(Object.assign(new Error("rate"), { status: 429 }))).toContain("limite");
    expect(mensagemDeErro(new Error("x"))).toContain("não conseguiu responder");
  });
});
