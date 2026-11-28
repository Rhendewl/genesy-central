import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Lead } from "@/types";
import type { CrmStage } from "@/types/crm";
import { SaleDialog } from "../SaleDialog";

const lead = { id: "l1", name: "Construtora Alfa", deal_value: 0, product_id: null } as unknown as Lead;
const stage = { id: "won", name: "Venda realizada", is_won: true, require_note: false } as CrmStage;
const products = [{ id: "p1", name: "Serviço Genesy" }];

let host: HTMLDivElement;
let root: Root;

function type(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const button = (label: string) =>
  Array.from(host.querySelectorAll("button")).find((item) => item.textContent?.trim() === label)!;

describe("janela de venda", () => {
  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  it("seleciona produto existente e envia mensal com lançamento no Financeiro", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ ok: true });
    await act(async () => root.render(createElement(SaleDialog, { pending: { lead, stage }, products, onConfirm, onCancel: vi.fn() })));

    const productInput = host.querySelector<HTMLInputElement>('input[role="combobox"]')!;
    await act(async () => type(productInput, "serviço genesy"));
    const valueInput = host.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
    await act(async () => type(valueInput, "2.000"));

    expect(host.textContent).toContain("Valor mensal");
    expect(host.textContent).toContain("Cria 12 receitas pendentes de R$ 2.000,00");

    await act(async () => button("Confirmar venda").click());
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ productId: "p1", value: 2000, billing: "mensal", months: 12, addToFinance: true }),
      undefined,
    );
  });

  it("cria produto novo no pagamento único sem lançar no Financeiro", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ ok: true });
    await act(async () => root.render(createElement(SaleDialog, { pending: { lead, stage }, products, onConfirm, onCancel: vi.fn() })));

    await act(async () => type(host.querySelector<HTMLInputElement>('input[role="combobox"]')!, "Consultoria anual"));
    await act(async () => button("Pagamento único").click());
    await act(async () => type(host.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!, "24.000,00"));
    expect(host.textContent).toContain("Valor total do contrato");
    await act(async () => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());

    await act(async () => button("Confirmar venda").click());
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ productName: "Consultoria anual", value: 24000, billing: "unico", months: null, addToFinance: false }),
      undefined,
    );
  });

  it("mostra o erro do servidor e continua aberta", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ ok: false, error: "Produto não encontrado" });
    await act(async () => root.render(createElement(SaleDialog, { pending: { lead, stage }, products, onConfirm, onCancel: vi.fn() })));
    await act(async () => type(host.querySelector<HTMLInputElement>('input[role="combobox"]')!, "Serviço Genesy"));
    await act(async () => type(host.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!, "100"));
    await act(async () => button("Confirmar venda").click());
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Produto não encontrado");
  });
});
