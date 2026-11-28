"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2, Package, Plus, Wallet } from "lucide-react";
import type { Lead } from "@/types";
import type { CrmStage } from "@/types/crm";
import {
  CONTRACT_MONTHS_DEFAULT,
  CONTRACT_MONTHS_MAX,
  PRODUCT_NAME_MAX,
  SALE_VALUE_MAX,
  buildRevenueSchedule,
  findProductByName,
  formatBrl,
  normalizeProductName,
  parseBrlInput,
  productKey,
  todayInFortaleza,
  type CrmProduct,
  type SaleBilling,
  type SaleInput,
} from "@/lib/crm/sale";

// ─────────────────────────────────────────────────────────────────────────────
// SaleDialog
//
// Abre quando um lead entra numa etapa de venda ganha (arrastando no Kanban,
// pela lista ou pelo "Mover lead" do modal). Pergunta o que foi vendido e o
// valor. O produto funciona como as etiquetas: digitar um nome novo cria o
// produto ao confirmar; nas próximas vendas ele aparece para selecionar.
// Também pergunta se o pagamento é mensal ou único e, se marcado, lança as
// receitas pendentes no Financeiro (uma por mês do contrato, ou uma só).
// ─────────────────────────────────────────────────────────────────────────────

export interface PendingSale {
  lead: Lead;
  stage: CrmStage;
  /** Observação já digitada em outro passo (ex.: "Mover lead" do modal). */
  note?: string;
}

interface SaleDialogProps {
  pending: PendingSale;
  products: CrmProduct[];
  productsLoading?: boolean;
  onConfirm: (sale: SaleInput, note?: string) => Promise<{ ok: boolean; error?: string | null }>;
  onCancel: () => void;
}

const MAX_VISIBLE_OPTIONS = 6;

type Option = { kind: "product"; product: CrmProduct } | { kind: "create"; name: string };

const BILLING_OPTIONS: { id: SaleBilling; label: string }[] = [
  { id: "mensal", label: "Mensal" },
  { id: "unico", label: "Pagamento único" },
];

function isoToBr(iso: string): string {
  return iso.split("-").reverse().join("/");
}

export function SaleDialog({ pending, products, productsLoading = false, onConfirm, onCancel }: SaleDialogProps) {
  const { lead, stage } = pending;
  const ids = useId();
  const listId = `${ids}-produtos`;
  const titleId = `${ids}-titulo`;

  const initialProduct = lead.product_id ? products.find((p) => p.id === lead.product_id) ?? null : null;
  const [query, setQuery] = useState(initialProduct?.name ?? "");
  const [selectedId, setSelectedId] = useState<string | null>(initialProduct?.id ?? null);
  const [valueText, setValueText] = useState(lead.deal_value > 0 ? formatBrl(lead.deal_value) : "");
  const [note, setNote] = useState(pending.note ?? "");
  const [billing, setBilling] = useState<SaleBilling>(lead.sale_billing ?? "mensal");
  const [monthsText, setMonthsText] = useState(String(CONTRACT_MONTHS_DEFAULT));
  const [addToFinance, setAddToFinance] = useState(true);
  const [firstDueDate, setFirstDueDate] = useState(() => todayInFortaleza());
  const [listOpen, setListOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const productInputRef = useRef<HTMLInputElement>(null);
  const valueInputRef = useRef<HTMLInputElement>(null);

  // O catálogo pode chegar depois da abertura: aplica o produto atual do lead.
  useEffect(() => {
    if (!selectedId && !query && lead.product_id) {
      const current = products.find((p) => p.id === lead.product_id);
      if (current) { setQuery(current.name); setSelectedId(current.id); }
    }
  }, [products, lead.product_id, selectedId, query]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (selectedId) valueInputRef.current?.focus();
      else productInputRef.current?.focus();
    }, 80);
    return () => clearTimeout(timer);
    // Só no momento em que a janela abre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cleanQuery = normalizeProductName(query);
  const exactMatch = cleanQuery ? findProductByName(products, cleanQuery) : undefined;

  const options: Option[] = useMemo(() => {
    const key = productKey(query);
    const matches = (key ? products.filter((p) => productKey(p.name).includes(key)) : products)
      .slice(0, MAX_VISIBLE_OPTIONS)
      .map((product) => ({ kind: "product", product }) as Option);
    if (cleanQuery && !exactMatch) matches.push({ kind: "create", name: cleanQuery });
    return matches;
  }, [products, query, cleanQuery, exactMatch]);

  const parsedValue = parseBrlInput(valueText);
  const valueValid = parsedValue !== null && parsedValue > 0 && parsedValue <= SALE_VALUE_MAX;
  const productValid = Boolean(selectedId || cleanQuery);
  const noteValid = !stage.require_note || note.trim().length > 0;
  const months = Number(monthsText);
  const monthsValid = billing !== "mensal" || (Number.isInteger(months) && months >= 1 && months <= CONTRACT_MONTHS_MAX);
  const dueDateValid = !addToFinance || /^\d{4}-\d{2}-\d{2}$/.test(firstDueDate);
  const canSubmit = productValid && valueValid && noteValid && monthsValid && dueDateValid && !busy;

  const schedule = valueValid && monthsValid && dueDateValid && parsedValue !== null
    ? buildRevenueSchedule({ value: parsedValue, billing, months, firstDueDate }, firstDueDate)
    : [];
  const financeSummary = schedule.length === 0
    ? null
    : billing === "mensal"
      ? `Cria ${schedule.length} ${schedule.length === 1 ? "receita pendente" : "receitas pendentes"} de R$ ${formatBrl(schedule[0].amount)}, de ${isoToBr(schedule[0].dueDate)} a ${isoToBr(schedule[schedule.length - 1].dueDate)}.`
      : `Cria 1 receita pendente de R$ ${formatBrl(schedule[0].amount)} com vencimento em ${isoToBr(schedule[0].dueDate)}.`;

  function choose(option: Option) {
    if (option.kind === "product") {
      setQuery(option.product.name);
      setSelectedId(option.product.id);
    } else {
      setQuery(option.name);
      setSelectedId(null);
    }
    setListOpen(false);
    setError(null);
    setTimeout(() => valueInputRef.current?.focus(), 0);
  }

  function handleQueryChange(text: string) {
    setQuery(text);
    setListOpen(true);
    setHighlight(0);
    setError(null);
    const match = findProductByName(products, text);
    setSelectedId(match?.id ?? null);
  }

  async function submit() {
    if (!canSubmit || parsedValue === null) return;
    const product = selectedId ? products.find((p) => p.id === selectedId) : exactMatch;
    const terms = {
      value: parsedValue,
      billing,
      months: billing === "mensal" ? months : null,
      addToFinance,
      firstDueDate: addToFinance ? firstDueDate : null,
    };
    const sale: SaleInput = product
      ? { productId: product.id, ...terms }
      : { productName: cleanQuery, ...terms };
    setBusy(true);
    setError(null);
    try {
      const result = await onConfirm(sale, stage.require_note ? note.trim() : pending.note);
      if (!result.ok) setError(result.error || "Não foi possível registrar a venda. Tente novamente.");
    } catch {
      setError("Não foi possível registrar a venda. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    if (!busy) onCancel();
  }

  const activeOption = listOpen ? options[highlight] : undefined;
  const willCreate = Boolean(cleanQuery && !selectedId && !exactMatch);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="lc-modal-backdrop fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ background: "rgba(0,0,0,0.60)", backdropFilter: "blur(6px)" }}
      onKeyDown={(event) => { if (event.key === "Escape" && !listOpen) cancel(); }}
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 440, damping: 34 }}
        onSubmit={(event) => { event.preventDefault(); void submit(); }}
        className="w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-2xl"
        style={{
          background: "var(--bg-modal)",
          border: "1px solid var(--border-modal)",
          boxShadow: "0 24px 64px var(--shadow-modal)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <div className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-4 pt-5">
          <div>
            <p id={titleId} className="text-base font-semibold" style={{ color: "var(--text-title)" }}>
              Registrar venda
            </p>
            <p className="mt-0.5 truncate text-xs" style={{ color: "var(--muted-foreground)" }}>
              {lead.name} → {stage.name}
            </p>
          </div>

          {/* Produto */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${ids}-produto`} className="text-xs font-medium" style={{ color: "var(--text-title)" }}>
              O que foi vendido?
            </label>
            <div
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 focus-within:ring-2 focus-within:ring-sky-500/40"
              style={{ background: "var(--hover)", border: "1px solid var(--glass-border)" }}
            >
              <Package size={16} className="shrink-0" style={{ color: "var(--muted-foreground)" }} aria-hidden="true" />
              <input
                id={`${ids}-produto`}
                ref={productInputRef}
                role="combobox"
                aria-expanded={listOpen && options.length > 0}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={activeOption ? `${listId}-${highlight}` : undefined}
                autoComplete="off"
                value={query}
                maxLength={PRODUCT_NAME_MAX}
                disabled={busy}
                placeholder={productsLoading ? "Carregando produtos…" : "Ex.: Serviço Genesy"}
                onChange={(event) => handleQueryChange(event.target.value)}
                onFocus={() => setListOpen(true)}
                onBlur={() => setTimeout(() => setListOpen(false), 120)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setListOpen(true);
                    setHighlight((h) => Math.min(h + 1, Math.max(options.length - 1, 0)));
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setHighlight((h) => Math.max(h - 1, 0));
                  } else if (event.key === "Enter" && listOpen && activeOption) {
                    event.preventDefault();
                    choose(activeOption);
                  } else if (event.key === "Escape" && listOpen) {
                    event.preventDefault();
                    setListOpen(false);
                  }
                }}
                className="min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"
                style={{ color: "var(--text-title)" }}
              />
              {selectedId && <Check size={16} className="shrink-0 text-emerald-500" aria-label="Produto selecionado" />}
            </div>

            {listOpen && options.length > 0 && (
              <ul
                id={listId}
                role="listbox"
                aria-label="Produtos"
                className="max-h-56 overflow-y-auto overscroll-contain rounded-xl p-1"
                style={{ background: "var(--bg-modal)", border: "1px solid var(--glass-border)" }}
              >
                {options.map((option, index) => {
                  const active = index === highlight;
                  const isSelected = option.kind === "product" && option.product.id === selectedId;
                  return (
                    <li
                      key={option.kind === "product" ? option.product.id : `criar-${option.name}`}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={isSelected}
                      onMouseDown={(event) => { event.preventDefault(); choose(option); }}
                      onMouseEnter={() => setHighlight(index)}
                      className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm"
                      style={{ background: active ? "var(--hover)" : "transparent", color: "var(--text-title)" }}
                    >
                      {option.kind === "product" ? (
                        <>
                          <span className="min-w-0 flex-1 truncate">{option.product.name}</span>
                          {isSelected && <Check size={14} aria-hidden="true" />}
                        </>
                      ) : (
                        <>
                          <Plus size={14} className="shrink-0 text-sky-500" aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate">
                            Criar <strong>“{option.name}”</strong>
                          </span>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>
              {willCreate
                ? "Novo produto: fica salvo para as próximas vendas."
                : products.length === 0 && !productsLoading
                  ? "Digite o nome. Ele fica salvo para as próximas vendas."
                  : "Escolha um produto ou digite um nome novo."}
            </p>
          </div>

          {/* Forma de pagamento */}
          <div className="flex flex-col gap-1.5">
            <p id={`${ids}-cobranca`} className="text-xs font-medium" style={{ color: "var(--text-title)" }}>
              Como será pago?
            </p>
            <div role="radiogroup" aria-labelledby={`${ids}-cobranca`} className="grid grid-cols-2 gap-2">
              {BILLING_OPTIONS.map((option) => {
                const active = billing === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={busy}
                    onClick={() => setBilling(option.id)}
                    className="min-h-11 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                    style={{
                      background: active ? "var(--segment-active-bg, var(--hover))" : "transparent",
                      border: `1px solid ${active ? "var(--accent-blue, #4a8fd4)" : "var(--glass-border)"}`,
                      color: active ? "var(--text-title)" : "var(--muted-foreground)",
                    }}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Valor */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${ids}-valor`} className="text-xs font-medium" style={{ color: "var(--text-title)" }}>
              {billing === "mensal" ? "Valor mensal" : "Valor total do contrato"}
            </label>
            <div
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 focus-within:ring-2 focus-within:ring-sky-500/40"
              style={{ background: "var(--hover)", border: "1px solid var(--glass-border)" }}
            >
              <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>R$</span>
              <input
                id={`${ids}-valor`}
                ref={valueInputRef}
                inputMode="decimal"
                autoComplete="off"
                value={valueText}
                disabled={busy}
                placeholder="0,00"
                aria-invalid={valueText !== "" && !valueValid}
                onChange={(event) => { setValueText(event.target.value); setError(null); }}
                onBlur={() => { if (parsedValue !== null && parsedValue > 0) setValueText(formatBrl(parsedValue)); }}
                className="min-h-11 min-w-0 flex-1 bg-transparent text-sm tabular-nums outline-none"
                style={{ color: "var(--text-title)" }}
              />
            </div>
            {valueText !== "" && !valueValid && (
              <p className="text-[11px] text-red-500">Digite um valor maior que zero, por exemplo 2.000,00.</p>
            )}
          </div>

          {/* Duração, para mensal */}
          {billing === "mensal" && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${ids}-meses`} className="text-xs font-medium" style={{ color: "var(--text-title)" }}>
                Duração do contrato
              </label>
              <div
                className="flex min-h-11 items-center gap-2 rounded-xl px-3 focus-within:ring-2 focus-within:ring-sky-500/40"
                style={{ background: "var(--hover)", border: "1px solid var(--glass-border)" }}
              >
                <input
                  id={`${ids}-meses`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={CONTRACT_MONTHS_MAX}
                  value={monthsText}
                  disabled={busy}
                  aria-invalid={!monthsValid}
                  onChange={(event) => setMonthsText(event.target.value)}
                  className="min-h-11 w-16 bg-transparent text-sm tabular-nums outline-none"
                  style={{ color: "var(--text-title)" }}
                />
                <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>meses</span>
              </div>
              {!monthsValid && <p className="text-[11px] text-red-500">Use de 1 a {CONTRACT_MONTHS_MAX} meses.</p>}
            </div>
          )}

          {/* Financeiro */}
          <div className="flex flex-col gap-2 rounded-xl p-3" style={{ border: "1px solid var(--glass-border)" }}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={addToFinance}
                disabled={busy}
                onChange={(event) => setAddToFinance(event.target.checked)}
                className="h-5 w-5 shrink-0 accent-sky-500"
              />
              <Wallet size={16} className="shrink-0" style={{ color: "var(--muted-foreground)" }} aria-hidden="true" />
              <span className="text-sm font-medium" style={{ color: "var(--text-title)" }}>Lançar no Financeiro</span>
            </label>
            {addToFinance && (
              <>
                <label htmlFor={`${ids}-vencimento`} className="flex items-center justify-between gap-3 text-xs" style={{ color: "var(--muted-foreground)" }}>
                  {billing === "mensal" ? "Primeiro vencimento" : "Vencimento"}
                  <input
                    id={`${ids}-vencimento`}
                    type="date"
                    value={firstDueDate}
                    disabled={busy}
                    onChange={(event) => setFirstDueDate(event.target.value)}
                    className="min-h-11 rounded-lg px-2 text-sm outline-none"
                    style={{ background: "var(--hover)", border: "1px solid var(--glass-border)", color: "var(--text-title)" }}
                  />
                </label>
                {financeSummary && <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{financeSummary}</p>}
                <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>
                  Se a cobrança vai pelo Asaas, desmarque para não lançar duas vezes.
                </p>
              </>
            )}
          </div>

          {/* Observação, quando a etapa exige */}
          {stage.require_note && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${ids}-nota`} className="text-xs font-medium" style={{ color: "var(--text-title)" }}>
                Observação obrigatória
              </label>
              <textarea
                id={`${ids}-nota`}
                value={note}
                disabled={busy}
                rows={3}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Descreva a venda…"
                className="w-full resize-none rounded-xl px-3 py-2.5 text-sm outline-none"
                style={{ background: "var(--hover)", border: "1px solid var(--glass-border)", color: "var(--text-title)" }}
              />
            </div>
          )}

          {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
        </div>

        <div className="flex gap-2 px-5 py-4" style={{ borderTop: "1px solid var(--glass-border)" }}>
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="min-h-11 flex-1 rounded-full px-4 text-sm transition-colors disabled:opacity-40 sm:flex-none sm:text-xs"
            style={{ background: "var(--hover)", color: "var(--muted-foreground)", border: "1px solid var(--glass-border)" }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="lc-btn flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold disabled:opacity-40 sm:ml-auto sm:flex-none sm:text-xs"
          >
            {busy && <Loader2 size={14} className="animate-spin" />}
            Confirmar venda
          </button>
        </div>
      </motion.form>
    </div>
  );
}
