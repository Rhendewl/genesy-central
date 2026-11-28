"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Building2, Loader2, Package, Wallet } from "lucide-react";
import type { Lead } from "@/types";
import type { CrmStage } from "@/types/crm";
import {
  CLIENT_NAME_MAX,
  CONTRACT_MONTHS_DEFAULT,
  CONTRACT_MONTHS_MAX,
  PRODUCT_NAME_MAX,
  SALE_VALUE_MAX,
  buildRevenueSchedule,
  formatBrl,
  normalizeName,
  parseBrlInput,
  todayInFortaleza,
  type CrmProduct,
  type SaleBilling,
  type SaleInput,
} from "@/lib/crm/sale";
import { CreatableCombobox, type ComboItem } from "./CreatableCombobox";

// ─────────────────────────────────────────────────────────────────────────────
// SaleDialog
//
// Abre quando um lead entra numa etapa de venda ganha (arrastando no Kanban,
// pela lista ou pelo "Mover lead" do modal). Pergunta o cliente, o que foi
// vendido, se o pagamento é mensal ou único, o valor e, se marcado, lança as
// receitas pendentes no Financeiro (uma por mês do contrato, ou uma só).
// Cliente e produto funcionam como as etiquetas: nome novo é cadastrado ao
// confirmar e aparece para selecionar nas próximas vendas.
//
// Renderizada em portal no <body>: dentro do quadro do CRM o backdrop-filter
// não desfoca a página, porque o quadro já cria seu próprio contexto de blur.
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
  clients: ComboItem[];
  productsLoading?: boolean;
  onConfirm: (sale: SaleInput, note?: string) => Promise<{ ok: boolean; error?: string | null }>;
  onCancel: () => void;
}

const BILLING_OPTIONS: { id: SaleBilling; label: string }[] = [
  { id: "mensal", label: "Mensal" },
  { id: "unico", label: "Pagamento único" },
];

const isoToBr = (iso: string) => iso.split("-").reverse().join("/");
const sameName = (a: string, b: string) =>
  normalizeName(a, CLIENT_NAME_MAX).toLocaleLowerCase("pt-BR") === normalizeName(b, CLIENT_NAME_MAX).toLocaleLowerCase("pt-BR");

const fieldStyle = { background: "var(--hover)", border: "1px solid var(--glass-border)" };

export function SaleDialog({ pending, products, clients, productsLoading = false, onConfirm, onCancel }: SaleDialogProps) {
  const { lead, stage } = pending;
  const ids = useId();
  const titleId = `${ids}-titulo`;

  const currentClient = lead.agency_client_id
    ? clients.find((c) => c.id === lead.agency_client_id) ?? null
    : clients.find((c) => sameName(c.name, lead.name ?? "")) ?? null;
  const currentProduct = lead.product_id ? products.find((p) => p.id === lead.product_id) ?? null : null;

  const [clientText, setClientText] = useState(currentClient?.name ?? lead.name ?? "");
  const [clientId, setClientId] = useState<string | null>(currentClient?.id ?? null);
  const [productText, setProductText] = useState(currentProduct?.name ?? "");
  const [productId, setProductId] = useState<string | null>(currentProduct?.id ?? null);
  const [valueText, setValueText] = useState(lead.deal_value > 0 ? formatBrl(lead.deal_value) : "");
  const [note, setNote] = useState(pending.note ?? "");
  const [billing, setBilling] = useState<SaleBilling>(lead.sale_billing ?? "mensal");
  const [monthsText, setMonthsText] = useState(String(CONTRACT_MONTHS_DEFAULT));
  const [addToFinance, setAddToFinance] = useState(true);
  const [firstDueDate, setFirstDueDate] = useState(() => todayInFortaleza());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const productInputRef = useRef<HTMLInputElement>(null);
  const valueInputRef = useRef<HTMLInputElement>(null);

  // Os catálogos podem chegar depois da abertura: aplica o que o lead já tem.
  useEffect(() => {
    if (!productId && !productText && lead.product_id) {
      const current = products.find((p) => p.id === lead.product_id);
      if (current) { setProductText(current.name); setProductId(current.id); }
    }
  }, [products, lead.product_id, productId, productText]);

  useEffect(() => {
    if (clientId) return;
    const match = lead.agency_client_id
      ? clients.find((c) => c.id === lead.agency_client_id)
      : clients.find((c) => sameName(c.name, clientText));
    if (match) { setClientText(match.name); setClientId(match.id); }
    // Só reage à chegada do catálogo de clientes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (productId) valueInputRef.current?.focus();
      else productInputRef.current?.focus();
    }, 80);
    return () => clearTimeout(timer);
    // Só no momento em que a janela abre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cleanProduct = normalizeName(productText, PRODUCT_NAME_MAX);
  const cleanClient = normalizeName(clientText, CLIENT_NAME_MAX);
  const parsedValue = parseBrlInput(valueText);
  const valueValid = parsedValue !== null && parsedValue > 0 && parsedValue <= SALE_VALUE_MAX;
  const months = Number(monthsText);
  const monthsValid = billing !== "mensal" || (Number.isInteger(months) && months >= 1 && months <= CONTRACT_MONTHS_MAX);
  const dueDateValid = !addToFinance || /^\d{4}-\d{2}-\d{2}$/.test(firstDueDate);
  const noteValid = !stage.require_note || note.trim().length > 0;
  const canSubmit = Boolean(productId || cleanProduct) && Boolean(clientId || cleanClient)
    && valueValid && monthsValid && dueDateValid && noteValid && !busy;

  const schedule = valueValid && monthsValid && dueDateValid && parsedValue !== null
    ? buildRevenueSchedule({ value: parsedValue, billing, months, firstDueDate }, firstDueDate)
    : [];
  const financeSummary = schedule.length === 0
    ? null
    : billing === "mensal"
      ? `Cria ${schedule.length} ${schedule.length === 1 ? "receita pendente" : "receitas pendentes"} de R$ ${formatBrl(schedule[0].amount)}, de ${isoToBr(schedule[0].dueDate)} a ${isoToBr(schedule[schedule.length - 1].dueDate)}.`
      : `Cria 1 receita pendente de R$ ${formatBrl(schedule[0].amount)} com vencimento em ${isoToBr(schedule[0].dueDate)}.`;

  async function submit() {
    if (!canSubmit || parsedValue === null) return;
    const sale: SaleInput = {
      ...(productId ? { productId } : { productName: cleanProduct }),
      ...(clientId ? { clientId } : { clientName: cleanClient }),
      value: parsedValue,
      billing,
      months: billing === "mensal" ? months : null,
      addToFinance,
      firstDueDate: addToFinance ? firstDueDate : null,
    };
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

  const dialog = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4"
      onKeyDown={(event) => { if (event.key === "Escape") cancel(); }}
    >
      {/* Backdrop: o mesmo vidro desfocado do modal do lead */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.22 }}
        className="lc-modal-backdrop absolute inset-0"
        style={{
          background: "var(--dock-bg)",
          backdropFilter: "blur(12px) saturate(140%)",
          WebkitBackdropFilter: "blur(12px) saturate(140%)",
        }}
        onClick={cancel}
        aria-hidden="true"
      />

      <motion.form
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 34 }}
        onSubmit={(event) => { event.preventDefault(); void submit(); }}
        className="relative w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl"
        style={{
          background: "var(--bg-modal)",
          backdropFilter: "blur(24px) saturate(160%)",
          WebkitBackdropFilter: "blur(24px) saturate(160%)",
          border: "1px solid var(--border-modal)",
          boxShadow: "0 24px 64px var(--shadow-modal), 0 1px 0 var(--hover) inset",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <div className="flex max-h-[75dvh] flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-4 pt-5">
          <div>
            <p id={titleId} className="text-base font-semibold" style={{ color: "var(--text-title)" }}>
              Registrar venda
            </p>
            <p className="mt-0.5 truncate text-xs" style={{ color: "var(--muted-foreground)" }}>
              {lead.name} → {stage.name}
            </p>
          </div>

          <CreatableCombobox
            id={`${ids}-cliente`}
            label="Cliente"
            icon={<Building2 size={16} />}
            items={clients}
            text={clientText}
            selectedId={clientId}
            onChange={(text, id) => { setClientText(text); setClientId(id); setError(null); }}
            onPicked={() => setTimeout(() => productInputRef.current?.focus(), 0)}
            maxLength={CLIENT_NAME_MAX}
            placeholder="Ex.: Construtora Alfa"
            disabled={busy}
            createHint="Cliente novo: será cadastrado em Clientes com o contato do lead."
            hint="Escolha um cliente ou digite um nome novo."
          />

          <CreatableCombobox
            id={`${ids}-produto`}
            label="O que foi vendido?"
            icon={<Package size={16} />}
            items={products}
            text={productText}
            selectedId={productId}
            onChange={(text, id) => { setProductText(text); setProductId(id); setError(null); }}
            onPicked={() => setTimeout(() => valueInputRef.current?.focus(), 0)}
            inputRef={productInputRef}
            maxLength={PRODUCT_NAME_MAX}
            placeholder={productsLoading ? "Carregando produtos…" : "Ex.: Serviço Genesy"}
            disabled={busy}
            createHint="Novo produto: fica salvo para as próximas vendas."
            hint={products.length === 0 && !productsLoading ? "Digite o nome. Ele fica salvo para as próximas vendas." : "Escolha um produto ou digite um nome novo."}
          />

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
            <div className="flex min-h-11 items-center gap-2 rounded-xl px-3 focus-within:ring-2 focus-within:ring-sky-500/40" style={fieldStyle}>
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
              <div className="flex min-h-11 items-center gap-2 rounded-xl px-3 focus-within:ring-2 focus-within:ring-sky-500/40" style={fieldStyle}>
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
                    style={{ ...fieldStyle, color: "var(--text-title)" }}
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
                style={{ ...fieldStyle, color: "var(--text-title)" }}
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

  if (typeof document === "undefined") return null;
  return createPortal(dialog, document.body);
}
