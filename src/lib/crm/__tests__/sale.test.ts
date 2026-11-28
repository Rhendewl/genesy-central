import { describe, expect, it, vi } from "vitest";
import {
  addMonthsIso,
  buildRevenueSchedule,
  findProductByName,
  formatBrl,
  normalizeProductName,
  parseBrlInput,
  validateSaleInput,
} from "@/lib/crm/sale";
import { LeadService } from "@/lib/crm/lead-service";

describe("parseBrlInput", () => {
  it.each([
    ["2000", 2000],
    ["2.000", 2000],
    ["2.000,50", 2000.5],
    ["2000,5", 2000.5],
    ["R$ 2.000,00", 2000],
    ["2000.50", 2000.5],
    ["1.250.000", 1250000],
    ["0,99", 0.99],
  ])("entende %s", (raw, expected) => {
    expect(parseBrlInput(raw)).toBe(expected);
  });

  it.each(["", "abc", "2,000,00", "-10", "R$"])("recusa %s", (raw) => {
    expect(parseBrlInput(raw)).toBeNull();
  });
});

describe("produtos", () => {
  it("normaliza espaços do nome", () => {
    expect(normalizeProductName("  Serviço   Genesy ")).toBe("Serviço Genesy");
  });

  it("acha produto sem diferenciar maiúsculas", () => {
    const products = [{ id: "p1", name: "Serviço Genesy" }];
    expect(findProductByName(products, "serviço genesy ")?.id).toBe("p1");
    expect(findProductByName(products, "Outro")).toBeUndefined();
  });

  it("formata valor em reais", () => {
    expect(formatBrl(2000)).toBe("2.000,00");
  });
});

describe("validateSaleInput", () => {
  it("aceita ausência de venda", () => {
    expect(validateSaleInput(undefined)).toEqual({ sale: null, error: null });
  });

  it("exige valor positivo", () => {
    expect(validateSaleInput({ productName: "X", clientName: "C", value: 0 }).error).toBe("Informe o valor da venda");
  });

  it("exige produto", () => {
    expect(validateSaleInput({ clientName: "C", value: 10 }).error).toBe("Informe o que foi vendido");
    expect(validateSaleInput({ productName: "X", value: 10 }).error).toBe("Informe o cliente");
  });

  it("prefere o id quando vem id e nome", () => {
    expect(validateSaleInput({ productId: "p1", productName: "X", clientId: "c1", clientName: "Y", value: 10.005 }).sale)
      .toMatchObject({ productId: "p1", productName: null, clientId: "c1", clientName: null, value: 10.01, billing: "unico", months: null });
  });

  it("usa 12 meses por padrão no mensal e recusa duração fora do limite", () => {
    expect(validateSaleInput({ productName: "X", clientName: "C", value: 10, billing: "mensal" }).sale?.months).toBe(12);
    expect(validateSaleInput({ productName: "X", clientName: "C", value: 10, billing: "mensal", months: 0 }).error).toMatch(/1 a 60/);
    expect(validateSaleInput({ productName: "X", clientName: "C", value: 10, billing: "anual" }).error).toBe("Forma de pagamento inválida");
  });

  it("recusa data de vencimento inválida", () => {
    expect(validateSaleInput({ productName: "X", clientName: "C", value: 10, firstDueDate: "30/11/2026" }).error).toMatch(/vencimento/);
  });
});

describe("receitas da venda", () => {
  it("mantém o dia e usa o último dia nos meses curtos", () => {
    expect(addMonthsIso("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsIso("2026-11-28", 2)).toBe("2027-01-28");
  });

  it("gera uma receita por mês no contrato mensal", () => {
    const schedule = buildRevenueSchedule({ value: 2000, billing: "mensal", months: 3, firstDueDate: "2026-12-10" }, "2026-11-28");
    expect(schedule.map((item) => item.dueDate)).toEqual(["2026-12-10", "2027-01-10", "2027-02-10"]);
    expect(schedule.every((item) => item.amount === 2000 && item.total === 3)).toBe(true);
  });

  it("gera uma receita só no pagamento único, vencendo hoje por padrão", () => {
    expect(buildRevenueSchedule({ value: 24000, billing: "unico" }, "2026-11-28"))
      .toEqual([{ dueDate: "2026-11-28", amount: 24000, index: 1, total: 1 }]);
  });
});

// ── LeadService.moveLead com venda ───────────────────────────────────────────

type Row = Record<string, unknown>;

function fakeDb(state: { stage: Row; products: Row[]; lead: Row | null; revenues?: Row[]; clients?: Row[] }) {
  state.revenues ??= [];
  state.clients ??= [];
  const writes: { table: string; op: string }[] = [];

  function query(table: string) {
    let op = "select";
    let payload: Row | Row[] | undefined;
    const filters: Record<string, unknown> = {};
    let ilike: string | null = null;

    const resolveRows = (): Row[] => {
      if (table === "crm_stages") return [state.stage];
      if (table === "crm_products") {
        if (op === "insert") {
          const created = { id: `p${state.products.length + 1}`, name: (payload as Row)?.name };
          state.products.push(created);
          return [created];
        }
        return state.products.filter((p) =>
          (filters.id === undefined || p.id === filters.id) &&
          (ilike === null || String(p.name).toLowerCase() === ilike.toLowerCase()));
      }
      if (table === "agency_clients") {
        if (op === "insert") {
          const created = { id: `c${state.clients!.length + 1}`, ...(payload as Row) };
          state.clients!.push(created);
          return [created];
        }
        return state.clients!.filter((c) =>
          (filters.id === undefined || c.id === filters.id) &&
          (ilike === null || String(c.name).toLowerCase() === ilike.toLowerCase()));
      }
      if (table === "revenues") {
        if (op === "insert") {
          const rows = (payload as Row[]).map((row, i) => ({ id: `r${state.revenues!.length + i + 1}`, ...row }));
          state.revenues!.push(...rows);
          return rows;
        }
        return state.revenues!.filter((r) => r.lead_id === filters.lead_id && r.status !== filters.neq_status);
      }
      if (table === "leads") {
        if (op === "update" && state.lead && state.lead.id === filters.id) {
          Object.assign(state.lead, payload as Row);
          return [state.lead];
        }
        return state.lead ? [state.lead] : [];
      }
      return [];
    };

    const builder = {
      select: () => builder,
      eq: (column: string, value: unknown) => { filters[column] = value; return builder; },
      neq: (column: string, value: unknown) => { filters[`neq_${column}`] = value; return builder; },
      ilike: (_column: string, value: string) => { ilike = value; return builder; },
      limit: () => Promise.resolve({ data: resolveRows(), error: null }),
      insert: (row: Row | Row[]) => { op = "insert"; payload = row; writes.push({ table, op }); return builder; },
      update: (row: Row) => { op = "update"; payload = row; writes.push({ table, op }); return builder; },
      single: () => Promise.resolve({ data: resolveRows()[0] ?? null, error: null }),
      maybeSingle: () => Promise.resolve({ data: resolveRows()[0] ?? null, error: null }),
      then: (resolve: (value: { data: Row[]; error: null; count: number }) => unknown) =>
        resolve({ data: resolveRows(), error: null, count: 3 }),
    };
    return builder;
  }

  const db = {
    from: (table: string) => query(table),
    rpc: vi.fn(() => Promise.resolve({ data: [{ from_stage_id: "s1", pipeline_id: "pl1" }], error: null })),
  };
  return { db, writes };
}

function wonStage(overrides: Row = {}): Row {
  return { id: "s-won", pipeline_id: "pl1", user_id: "u1", require_note: false, allow_free_move: true, legacy_column: null, order_index: 3, is_won: true, is_lost: false, ...overrides };
}

describe("LeadService.moveLead com venda", () => {
  const bus = { publish: vi.fn(() => Promise.resolve()) };

  it("cria o produto no primeiro uso e grava valor e produto no lead", async () => {
    const state = { stage: wonStage(), products: [] as Row[], lead: { id: "l1", deal_value: 0, product_id: null } as Row };
    const { db } = fakeDb(state);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = new LeadService(db as any, bus as any);

    const result = await service.moveLead("l1", "s-won", { movedBy: "u1", sale: { productName: "Serviço Genesy", clientName: "Construtora Alfa", value: 2000 } });

    expect(result.ok).toBe(true);
    expect(result.productCreated).toBe(true);
    expect(result.product?.name).toBe("Serviço Genesy");
    expect(state.lead).toMatchObject({ deal_value: 2000, product_id: result.product?.id });
    expect(bus.publish).toHaveBeenCalledWith("lead.deal.won", expect.objectContaining({ dealValue: 2000 }));
  });

  it("reaproveita o produto existente pelo nome", async () => {
    const state = { stage: wonStage(), products: [{ id: "p9", name: "Serviço Genesy" }] as Row[], lead: { id: "l1" } as Row };
    const { db, writes } = fakeDb(state);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = new LeadService(db as any, bus as any);

    const result = await service.moveLead("l1", "s-won", { sale: { productName: "serviço genesy", clientName: "Alfa", value: 1500 } });

    expect(result.ok).toBe(true);
    expect(result.productCreated).toBe(false);
    expect(result.product?.id).toBe("p9");
    expect(writes.some((w) => w.table === "crm_products" && w.op === "insert")).toBe(false);
  });

  it("não move quando o produto escolhido não existe", async () => {
    const state = { stage: wonStage(), products: [] as Row[], lead: { id: "l1" } as Row };
    const { db } = fakeDb(state);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = new LeadService(db as any, bus as any);

    const result = await service.moveLead("l1", "s-won", { sale: { productId: "nao-existe", clientName: "Alfa", value: 100 } });

    expect(result).toMatchObject({ ok: false, error: "Produto não encontrado" });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("lança uma receita pendente por mês no Financeiro", async () => {
    const state = { stage: wonStage(), products: [] as Row[], lead: { id: "l1", name: "Construtora Alfa", contact: "85999990000", perfil: "construtora" } as Row, revenues: [] as Row[], clients: [] as Row[] };
    const { db } = fakeDb(state);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = new LeadService(db as any, bus as any);

    const result = await service.moveLead("l1", "s-won", {
      sale: { productName: "Serviço Genesy", clientName: "Construtora Alfa", value: 2000, billing: "mensal", months: 3, addToFinance: true, firstDueDate: "2026-12-10" },
    });

    expect(result.finance).toEqual({ created: 3, alreadyLaunched: false, error: null });
    expect(state.revenues).toHaveLength(3);
    expect(state.revenues[0]).toMatchObject({
      type: "mensalidade", is_recurring: true, status: "pendente", amount: 2000,
      date: "2026-12-10", lead_id: "l1", description: "Serviço Genesy · Construtora Alfa (1/3)",
    });
    expect(state.lead).toMatchObject({ sale_billing: "mensal", agency_client_id: "c1" });
    expect(result.clientCreated).toBe(true);
    expect(state.clients[0]).toMatchObject({
      name: "Construtora Alfa", monthly_fee: 2000, payment_day: 10,
      contract_start: "2026-12-10", contract_end: "2027-02-10", company_type: "construtora",
    });
    expect(state.revenues[0]).toMatchObject({ client_id: "c1" });
  });

  it("reaproveita o cliente existente pelo nome", async () => {
    const state = { stage: wonStage(), products: [] as Row[], lead: { id: "l1", name: "Maria" } as Row, revenues: [] as Row[], clients: [{ id: "c7", name: "Imobiliária Beta" }] as Row[] };
    const { db } = fakeDb(state);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = new LeadService(db as any, bus as any);

    const result = await service.moveLead("l1", "s-won", { sale: { productName: "X", clientName: "imobiliária beta", value: 900, billing: "unico", addToFinance: true } });

    expect(result).toMatchObject({ ok: true, clientCreated: false, client: { id: "c7" } });
    expect(state.clients).toHaveLength(1);
    expect(state.revenues[0]).toMatchObject({ client_id: "c7", description: "X · Imobiliária Beta" });
  });

  it("não lança de novo uma venda que já está no Financeiro", async () => {
    const state = {
      stage: wonStage(), products: [{ id: "p1", name: "Serviço Genesy" }] as Row[], lead: { id: "l1", name: "Alfa" } as Row,
      revenues: [{ id: "r1", lead_id: "l1", status: "pendente" }] as Row[],
    };
    const { db } = fakeDb(state);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = new LeadService(db as any, bus as any);

    const result = await service.moveLead("l1", "s-won", { sale: { productId: "p1", clientName: "Alfa", value: 24000, billing: "unico", addToFinance: true } });

    expect(result.finance).toEqual({ created: 0, alreadyLaunched: true, error: null });
    expect(state.revenues).toHaveLength(1);
  });

  it("não mexe no Financeiro quando a opção vem desmarcada", async () => {
    const state = { stage: wonStage(), products: [] as Row[], lead: { id: "l1" } as Row, revenues: [] as Row[] };
    const { db } = fakeDb(state);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = new LeadService(db as any, bus as any);

    const result = await service.moveLead("l1", "s-won", { sale: { productName: "X", clientName: "Alfa", value: 500, billing: "unico", addToFinance: false } });

    expect(result.finance).toBeNull();
    expect(state.revenues).toHaveLength(0);
  });

  it("ignora a venda quando a etapa não é de venda ganha", async () => {
    const state = { stage: wonStage({ is_won: false }), products: [] as Row[], lead: { id: "l1", deal_value: 0 } as Row };
    const { db, writes } = fakeDb(state);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = new LeadService(db as any, bus as any);

    const result = await service.moveLead("l1", "s-won", { sale: { productName: "X", clientName: "Alfa", value: 100 } });

    expect(result.ok).toBe(true);
    expect(writes.some((w) => w.table === "crm_products")).toBe(false);
    expect(state.lead?.deal_value).toBe(0);
  });
});
