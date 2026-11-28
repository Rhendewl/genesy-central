import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Lead } from "@/types";
import type { CrmStage } from "@/types/crm";
import { SaleDialog } from "../SaleDialog";

const lead = { id: "l1", name: "Construtora Alfa", deal_value: 0, product_id: null } as unknown as Lead;
const stage = { id: "won", name: "Venda realizada", is_won: true, require_note: false } as CrmStage;
const products = [{ id: "p1", name: "Serviço Genesy" }];
const clients = [{ id: "c1", name: "Construtora Alfa" }, { id: "c2", name: "Imobiliária Beta" }];

let host: HTMLDivElement;
let root: Root;

function type(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const combos = () => Array.from(document.body.querySelectorAll<HTMLInputElement>('input[role="combobox"]'));
const productFieldId = () => combos()[1].id;

const button = (label: string) =>
  Array.from(document.body.querySelectorAll("button")).find((item) => item.textContent?.trim() === label)!;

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
    await act(async () => root.render(createElement(SaleDialog, { pending: { lead, stage }, products, clients, onConfirm, onCancel: vi.fn() })));

    const productInput = document.getElementById(productFieldId())! as HTMLInputElement;
    await act(async () => type(productInput, "serviço genesy"));
    const valueInput = document.body.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
    await act(async () => type(valueInput, "2.000"));

    expect(document.body.textContent).toContain("Valor mensal");
    expect(document.body.textContent).toContain("Cria 12 receitas pendentes de R$ 2.000,00");

    await act(async () => button("Confirmar venda").click());
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: "c1", productId: "p1", value: 2000, billing: "mensal", months: 12, addToFinance: true }),
      undefined,
    );
  });

  it("cria produto novo no pagamento único sem lançar no Financeiro", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ ok: true });
    await act(async () => root.render(createElement(SaleDialog, { pending: { lead, stage }, products, clients, onConfirm, onCancel: vi.fn() })));

    await act(async () => type(document.getElementById(productFieldId())! as HTMLInputElement, "Consultoria anual"));
    await act(async () => button("Pagamento único").click());
    await act(async () => type(document.body.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!, "24.000,00"));
    expect(document.body.textContent).toContain("Valor total do contrato");
    await act(async () => document.body.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());

    await act(async () => button("Confirmar venda").click());
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: "c1", productName: "Consultoria anual", value: 24000, billing: "unico", months: null, addToFinance: false }),
      undefined,
    );
  });

  it("cadastra cliente novo quando o nome não existe e usa o portal da página", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ ok: true });
    const newLead = { ...lead, id: "l2", name: "Maria Corretora" } as unknown as Lead;
    await act(async () => root.render(createElement(SaleDialog, { pending: { lead: newLead, stage }, products, clients, onConfirm, onCancel: vi.fn() })));

    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
    expect(combos()[0].value).toBe("Maria Corretora");
    expect(document.body.textContent).toContain("Cliente novo: será cadastrado em Clientes");

    await act(async () => type(document.getElementById(productFieldId())! as HTMLInputElement, "Serviço Genesy"));
    await act(async () => type(document.body.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!, "1500"));
    await act(async () => button("Confirmar venda").click());
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ clientName: "Maria Corretora", productId: "p1" }), undefined);
  });

  it("mostra o erro do servidor e continua aberta", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ ok: false, error: "Produto não encontrado" });
    await act(async () => root.render(createElement(SaleDialog, { pending: { lead, stage }, products, clients, onConfirm, onCancel: vi.fn() })));
    await act(async () => type(document.getElementById(productFieldId())! as HTMLInputElement, "Serviço Genesy"));
    await act(async () => type(document.body.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!, "100"));
    await act(async () => button("Confirmar venda").click());
    expect(document.body.querySelector('[role="alert"]')?.textContent).toBe("Produto não encontrado");
  });
});
