"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Check, Plus } from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// CreatableCombobox
//
// Campo de texto com lista de sugestões que também aceita um nome novo, no
// mesmo jeito das etiquetas: escolher um item existente devolve o id; digitar
// um nome que não existe oferece "Criar “nome”" e devolve só o texto.
// Usado na janela de venda para o produto e para o cliente.
// ─────────────────────────────────────────────────────────────────────────────

export interface ComboItem {
  id: string;
  name: string;
}

interface CreatableComboboxProps {
  id: string;
  label: string;
  icon: ReactNode;
  items: ComboItem[];
  text: string;
  selectedId: string | null;
  onChange: (text: string, selectedId: string | null) => void;
  /** Chamado depois de escolher uma opção (para levar o foco adiante). */
  onPicked?: () => void;
  inputRef?: React.Ref<HTMLInputElement>;
  maxLength: number;
  placeholder: string;
  disabled?: boolean;
  /** Ajuda mostrada quando o nome digitado será criado. */
  createHint: string;
  /** Ajuda mostrada nos demais casos. */
  hint: string;
  maxVisible?: number;
}

const keyOf = (value: string) => value.replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-BR");

export function CreatableCombobox({
  id, label, icon, items, text, selectedId, onChange, onPicked, inputRef, maxLength,
  placeholder, disabled = false, createHint, hint, maxVisible = 6,
}: CreatableComboboxProps) {
  const listId = `${id}-lista`;
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);

  const clean = text.replace(/\s+/g, " ").trim();
  const exact = clean ? items.find((item) => keyOf(item.name) === keyOf(clean)) : undefined;
  const willCreate = Boolean(clean && !selectedId && !exact);

  type Option = { kind: "item"; item: ComboItem } | { kind: "create"; name: string };
  const options: Option[] = useMemo(() => {
    const key = keyOf(text);
    const list: Option[] = (key ? items.filter((item) => keyOf(item.name).includes(key)) : items)
      .slice(0, maxVisible)
      .map((item) => ({ kind: "item", item }));
    if (clean && !exact) list.push({ kind: "create", name: clean });
    return list;
  }, [items, text, clean, exact, maxVisible]);

  const active = open ? options[highlight] : undefined;

  function choose(option: Option) {
    if (option.kind === "item") onChange(option.item.name, option.item.id);
    else onChange(option.name, null);
    setOpen(false);
    onPicked?.();
  }

  function type(value: string) {
    const match = items.find((item) => keyOf(item.name) === keyOf(value));
    onChange(value, match?.id ?? null);
    setOpen(true);
    setHighlight(0);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium" style={{ color: "var(--text-title)" }}>
        {label}
      </label>
      <div
        className="flex min-h-11 items-center gap-2 rounded-xl px-3 focus-within:ring-2 focus-within:ring-sky-500/40"
        style={{ background: "var(--hover)", border: "1px solid var(--glass-border)" }}
      >
        <span className="shrink-0" style={{ color: "var(--muted-foreground)" }} aria-hidden="true">{icon}</span>
        <input
          id={id}
          ref={inputRef}
          role="combobox"
          aria-expanded={open && options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active ? `${listId}-${highlight}` : undefined}
          autoComplete="off"
          value={text}
          maxLength={maxLength}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(event) => type(event.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setHighlight((h) => Math.min(h + 1, Math.max(options.length - 1, 0)));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setHighlight((h) => Math.max(h - 1, 0));
            } else if (event.key === "Enter" && open && active) {
              event.preventDefault();
              choose(active);
            } else if (event.key === "Escape" && open) {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            }
          }}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"
          style={{ color: "var(--text-title)" }}
        />
        {selectedId && <Check size={16} className="shrink-0 text-emerald-500" aria-label="Selecionado" />}
      </div>

      {open && options.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="max-h-56 overflow-y-auto overscroll-contain rounded-xl p-1"
          style={{ background: "var(--bg-modal)", border: "1px solid var(--glass-border)" }}
        >
          {options.map((option, index) => {
            const isSelected = option.kind === "item" && option.item.id === selectedId;
            return (
              <li
                key={option.kind === "item" ? option.item.id : `criar-${option.name}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={isSelected}
                onMouseDown={(event) => { event.preventDefault(); choose(option); }}
                onMouseEnter={() => setHighlight(index)}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm"
                style={{ background: index === highlight ? "var(--hover)" : "transparent", color: "var(--text-title)" }}
              >
                {option.kind === "item" ? (
                  <>
                    <span className="min-w-0 flex-1 truncate">{option.item.name}</span>
                    {isSelected && <Check size={14} aria-hidden="true" />}
                  </>
                ) : (
                  <>
                    <Plus size={14} className="shrink-0 text-sky-500" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">Criar <strong>“{option.name}”</strong></span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>
        {willCreate ? createHint : hint}
      </p>
    </div>
  );
}
