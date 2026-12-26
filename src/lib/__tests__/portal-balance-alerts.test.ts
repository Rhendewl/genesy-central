import { describe, expect, it } from "vitest";
import { computePortalAccountBalance, parseFundingDisplayBalance } from "../portal-account-balances";
import { decideLowBalanceAlert } from "../portal-balance-alerts";
import type { PortalAccountBalance } from "@/types";

function balance(overrides: Partial<PortalAccountBalance> = {}): PortalAccountBalance {
  return {
    account_id: "act_1",
    account_name: "Conta Cliente",
    account_status: 1,
    currency: "BRL",
    balance_gross: 200,
    balance_net: 199.99,
    amount_spent: 0,
    funding_type: "Crédito pré-pago",
    funding_display: null,
    is_prepay: true,
    fetched_at: "2026-09-01T12:00:00.000Z",
    ...overrides,
  };
}

describe("decideLowBalanceAlert", () => {
  it("avisa quando a conta está gastando e cai abaixo de R$ 200", () => {
    expect(decideLowBalanceAlert(balance({ balance_net: 150 }), { alerted: false, lastBalance: 260 })).toEqual({ alert: true, alerted: true });
  });
  it("conta parada abaixo de R$ 200 não avisa", () => {
    expect(decideLowBalanceAlert(balance({ balance_net: 0 }), { alerted: false, lastBalance: 0 })).toEqual({ alert: false, alerted: false });
    expect(decideLowBalanceAlert(balance({ balance_net: 80 }), null)).toEqual({ alert: false, alerted: false });
  });
  it("não repete enquanto o saldo continua baixo, nem quando chega a zero", () => {
    expect(decideLowBalanceAlert(balance({ balance_net: 40 }), { alerted: true, lastBalance: 150 })).toEqual({ alert: false, alerted: true });
    expect(decideLowBalanceAlert(balance({ balance_net: 0 }), { alerted: true, lastBalance: 0 })).toEqual({ alert: false, alerted: true });
  });
  it("rearma com recarga: acima de R$ 200 ou recarga pequena que volta a gastar", () => {
    expect(decideLowBalanceAlert(balance({ balance_net: 500 }), { alerted: true, lastBalance: 0 })).toEqual({ alert: false, alerted: false });
    expect(decideLowBalanceAlert(balance({ balance_net: 150 }), { alerted: true, lastBalance: 0 })).toEqual({ alert: false, alerted: false });
    expect(decideLowBalanceAlert(balance({ balance_net: 120 }), { alerted: false, lastBalance: 150 })).toEqual({ alert: true, alerted: true });
  });
  it("ignora conta com erro, moeda estrangeira ou pós-paga", () => {
    expect(decideLowBalanceAlert(balance({ account_status: 0, balance_net: 10 }), { alerted: false, lastBalance: 300 }).alert).toBe(false);
    expect(decideLowBalanceAlert(balance({ currency: "USD", balance_net: 10 }), { alerted: false, lastBalance: 300 }).alert).toBe(false);
    expect(decideLowBalanceAlert(balance({ is_prepay: false, balance_net: 10 }), { alerted: false, lastBalance: 300 }).alert).toBe(false);
  });
});

describe("computePortalAccountBalance", () => {
  it("usa o saldo líquido informado pela Meta para contas pré-pagas", () => {
    const result = computePortalAccountBalance("19999", "0", "0", 4, "BRL");
    expect(result.balance_net).toBe(199.99);
    expect(result.balance_gross).toBeGreaterThan(199.99);
    expect(result.is_prepay).toBe(true);
  });

  it("mantém uma conta pré-paga identificável mesmo quando chega a zero", () => {
    expect(computePortalAccountBalance("0", "0", "0", "PREPAY", "BRL"))
      .toMatchObject({ balance_net: 0, is_prepay: true });
  });

  it("lê o saldo disponível das contas de pagamento manual tipo 20", () => {
    expect(computePortalAccountBalance(
      "347",
      "0",
      "1880697",
      20,
      "BRL",
      "Saldo disponível (R$882,81 BRL)",
    )).toMatchObject({ balance_net: 882.81, is_prepay: true });
  });

  it("não classifica saldo de cartão como crédito pré-pago", () => {
    expect(computePortalAccountBalance("23733", "3040918", "0", 1, "BRL"))
      .toMatchObject({ balance_net: 0, is_prepay: false });
  });
});

describe("parseFundingDisplayBalance", () => {
  it("converte o formato monetário brasileiro retornado pela Meta", () => {
    expect(parseFundingDisplayBalance("Saldo disponível (R$1.234,56 BRL)")).toBe(1234.56);
  });
});

describe("balance storage compatibility", () => {
  it("preserves portal state and deduplication while the account migration is missing", async () => {
    const { processPortalBalanceAlerts } = await import("../portal-balance-alerts");
    const writes: Array<{ table: string; payload: Record<string, unknown>; conflict: string }> = [];
    const db = { from(table: string) {
      const builder = {
        select: () => builder, eq: () => builder,
        in: async () => table === "account_balance_alert_states"
          ? { data: null, error: { code: "PGRST205", message: "Missing migration" } }
          : { data: [{ ad_account_id: "act_1", is_below_threshold: true, alert_sequence: 4, last_alerted_at: new Date().toISOString() }], error: null },
        upsert: async (payload: Record<string, unknown>, options: { onConflict: string }) => { writes.push({ table, payload, conflict: options.onConflict }); return { error: null }; },
      }; return builder;
    } };
    const result = await processPortalBalanceAlerts(db as never, { ownerUserId: "owner", portalId: "portal", balances: [balance({ balance_net: 250 })] });
    expect(result.alertsCreated).toBe(0);
    expect(writes[0]).toMatchObject({ table: "portal_balance_alert_states", payload: { portal_id: "portal", alert_sequence: 4, is_below_threshold: false }, conflict: "portal_id,ad_account_id" });
    expect(writes[0].payload).not.toHaveProperty("owner_user_id");
  });
  it("does not hide database permission errors as a migration fallback", async () => {
    const { processPortalBalanceAlerts } = await import("../portal-balance-alerts");
    const db = { from() { const b = { select: () => b, eq: () => b, in: async () => ({ error: { code: "42501", message: "Permission denied" } }) }; return b; } };
    await expect(processPortalBalanceAlerts(db as never, { ownerUserId: "owner", portalId: "portal", balances: [balance()] })).rejects.toThrow("Permission denied");
  });
});
