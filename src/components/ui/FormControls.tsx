"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// Controles de formulário usados no VGV e na Análise Comercial.
// Substituem <select> e <input type="checkbox"> nativos em escolhas curtas:
// tudo fica visível, com área de clique de pelo menos 40 px.
// ─────────────────────────────────────────────────────────────────────────────

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  icon?: ReactNode;
  hint?: string;
}

/** Escolha única entre poucas opções, todas visíveis (substitui <select> curto). */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  size = "md",
  className,
  columns,
  "aria-label": ariaLabel,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
  className?: string;
  /** Força uma grade de N colunas (padrão: linha flexível). */
  columns?: number;
  "aria-label"?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(columns ? "grid gap-1.5" : "flex flex-wrap gap-1.5", className)}
      style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            title={option.hint}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-xl border font-medium transition-colors",
              size === "sm" ? "min-h-9 px-3 text-[11px]" : "min-h-10 px-3.5 text-xs",
              active
                ? "border-[var(--choice-active-border)] bg-[var(--choice-active-bg)] text-[var(--text-title)]"
                : "border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]",
            )}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Interruptor com título e descrição numa linha inteira clicável. */
export function ToggleRow({
  checked,
  onChange,
  title,
  description,
  className,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  title: string;
  description?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div
      onClick={() => { if (!disabled) onChange(!checked); }}
      className={cn(
        "flex w-full cursor-pointer select-none items-center justify-between gap-4 rounded-xl border px-3.5 py-3 text-left transition-colors",
        checked ? "border-emerald-500/25 bg-emerald-500/[.05]" : "border-[var(--border)] hover:bg-[var(--hover)]",
        disabled && "pointer-events-none opacity-50",
        className,
      )}
    >
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-[var(--text-title)]">{title}</span>
        {description && <span className="mt-0.5 block text-[11px] leading-4 text-[var(--muted-foreground)]">{description}</span>}
      </span>
      <SwitchButton checked={checked} onChange={onChange} label={title} disabled={disabled} />
    </div>
  );
}

/** Interruptor no estilo global do app (globals.css → button[role="switch"]). */
export function SwitchButton({ checked, onChange, label, disabled }: { checked: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(event) => { event.stopPropagation(); onChange(!checked); }}
      className="relative h-[22px] w-10 shrink-0 rounded-full"
    >
      <span className="absolute top-[3px] h-4 w-4 rounded-full transition-all duration-200" style={{ left: checked ? 21 : 3 }} />
    </button>
  );
}

/** Pequena etiqueta liga/desliga (ex.: "Obrigatória"). */
export function ChipToggle({ checked, onChange, children, disabled }: { checked: boolean; onChange: (value: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors disabled:opacity-40",
        checked ? "border-[var(--choice-active-border)] bg-[var(--choice-active-bg)] text-[var(--text-title)]" : "border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--hover)]",
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", checked ? "bg-[#b0b8c1]" : "bg-[var(--muted-foreground)]/50")} />
      {children}
    </button>
  );
}

const parsePercent = (raw: string) => {
  const cleaned = raw.replace(/[^\d,.]/g, "").replace(",", ".");
  if (!cleaned) return 0;
  const value = Number.parseFloat(cleaned);
  return Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value * 100) / 100)) : 0;
};
const formatPercent = (value: number) => (value ? value.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "");

/** Campo de percentual que aceita vírgula, com atalhos de valores comuns. */
export function PercentInput({
  id,
  value,
  onChange,
  presets = [],
  placeholder = "0",
  required,
  className,
}: {
  id?: string;
  value: number;
  onChange: (value: number) => void;
  presets?: number[];
  placeholder?: string;
  required?: boolean;
  className?: string;
}) {
  const [text, setText] = useState(formatPercent(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(formatPercent(value)); }, [focused, value]);
  return (
    <div className={cn("flex flex-col gap-2 sm:flex-row sm:items-center", className)}>
      <div className="relative sm:w-32">
        <input
          id={id}
          inputMode="decimal"
          required={required}
          value={text}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(event) => {
            const next = event.target.value.replace(/[^\d,.]/g, "");
            setText(next);
            onChange(parsePercent(next));
          }}
          className="lc-form-control min-h-11 rounded-xl pl-3 pr-8 text-sm tabular-nums"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--muted-foreground)]">%</span>
      </div>
      {presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => { onChange(preset); setText(formatPercent(preset)); }}
              className={cn(
                "min-h-9 rounded-lg border px-2.5 text-[11px] font-medium tabular-nums transition-colors",
                value === preset ? "border-[var(--choice-active-border)] bg-[var(--choice-active-bg)] text-[var(--text-title)]" : "border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]",
              )}
            >
              {preset.toLocaleString("pt-BR")}%
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Número inteiro com botões de − e +. */
export function NumberStepper({
  id,
  value,
  onChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  suffix,
  className,
}: {
  id?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  className?: string;
}) {
  const clamp = (next: number) => Math.min(max, Math.max(min, Number.isFinite(next) ? Math.round(next) : min));
  return (
    <div className={cn("lc-form-control flex min-h-11 items-center rounded-xl p-1", className)}>
      <button type="button" aria-label="Diminuir" disabled={value <= min} onClick={() => onChange(clamp(value - step))} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)] disabled:opacity-30"><Minus size={14} /></button>
      <input
        id={id}
        inputMode="numeric"
        value={String(value)}
        onChange={(event) => onChange(clamp(Number(event.target.value.replace(/\D/g, "") || min)))}
        className="min-w-0 flex-1 bg-transparent text-center text-sm font-semibold tabular-nums text-[var(--text-title)] outline-none"
      />
      {suffix && <span className="pr-1 text-[11px] text-[var(--muted-foreground)]">{suffix}</span>}
      <button type="button" aria-label="Aumentar" disabled={value >= max} onClick={() => onChange(clamp(value + step))} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)] disabled:opacity-30"><Plus size={14} /></button>
    </div>
  );
}

/** Rótulo + campo + ajuda, no padrão dos formulários dos módulos. */
export function FormField({ label, htmlFor, hint, className, children, optional }: { label: string; htmlFor?: string; hint?: string; className?: string; children: ReactNode; optional?: boolean }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-title)]">
        {label}
        {optional && <span className="font-normal text-[var(--muted-foreground)]">· opcional</span>}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-[11px] leading-4 text-[var(--muted-foreground)]">{hint}</p>}
    </div>
  );
}

/** Bloco numerado dentro de um diálogo longo (1 · Origem, 2 · Venda…). */
export function FormSection({ step, title, description, children, className }: { step?: number; title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border p-4", className)} style={{ borderColor: "var(--glass-border)", background: "var(--glass-bg-soft)" }}>
      <div className="mb-3.5 flex items-start gap-2.5">
        {step !== undefined && <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--choice-active-bg)] text-[11px] font-semibold text-[var(--text-title)]">{step}</span>}
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-title)]">{title}</h3>
          {description && <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}
