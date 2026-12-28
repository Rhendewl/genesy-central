import { describe, expect, it, vi } from "vitest";
import { CLIENTE_CAMPOS, comMensalidade, lerMensalidades } from "@/lib/clientes/mensalidade";

type Banco = Parameters<typeof lerMensalidades>[0];

describe("mensalidade dos clientes", () => {
  it("não pede o valor junto com o cadastro", () => expect(CLIENTE_CAMPOS).not.toContain("monthly_fee"));
  it("lê pela função do banco e junta ao cadastro", async () => {
    const db = { rpc: async () => ({ data: [{ client_id: "a", monthly_fee: "1500.00" }], error: null }), from: vi.fn() } as unknown as Banco;
    expect(comMensalidade([{ id: "a" }, { id: "b" }], await lerMensalidades(db))).toEqual([{ id: "a", monthly_fee: 1500 }, { id: "b", monthly_fee: 0 }]);
  });
  it("lê da tabela enquanto o banco não tem a função", async () => {
    const db = { rpc: async () => ({ data: null, error: { code: "PGRST202", message: "" } }), from: () => ({ select: async () => ({ data: [{ id: "a", monthly_fee: 9 }], error: null }) }) } as unknown as Banco;
    expect((await lerMensalidades(db)).get("a")).toBe(9);
  });
  it("não esconde outros erros", async () => {
    const db = { rpc: async () => ({ data: null, error: { code: "500", message: "caiu" } }) } as unknown as Banco;
    await expect(lerMensalidades(db)).rejects.toThrow("caiu");
  });
});
