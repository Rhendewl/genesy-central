"use client";

import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown, Search, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// SearchPicker
//
// Seletor com busca e itens grandes (mínimo 48 px), no lugar do <select>
// nativo — que no tema escuro abre uma lista fina e difícil de clicar.
// Funciona dentro de diálogos (o popup é um Popover do Base UI, que respeita
// a pilha de camadas) e participa da validação nativa do formulário quando
// `required` é passado.
// ─────────────────────────────────────────────────────────────────────────────

export interface PickerItem {
  id: string;
  label: string;
  description?: string;
  /** Texto curto à direita do item (ex.: "Inativo", "R$ 2 mil"). */
  badge?: string;
  /** Grupo para separar a lista (ex.: "Ativos" / "Inativos"). */
  group?: string;
  /** Mostra as iniciais coloridas antes do nome. */
  avatar?: boolean;
  icon?: ReactNode;
}

interface SearchPickerProps {
  id?: string;
  items: PickerItem[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Opção extra no topo (ex.: "Todos os clientes"), com o valor `allValue`. */
  allOption?: { label: string; description?: string; value?: string; icon?: ReactNode };
  /** Rótulo pequeno acima do valor dentro do botão (ex.: "Cliente"). */
  eyebrow?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  required?: boolean;
  disabled?: boolean;
  size?: "md" | "lg";
  className?: string;
  /** Mostra a busca a partir deste número de itens (padrão 7). */
  searchThreshold?: number;
  "aria-label"?: string;
}

const AVATAR_COLORS = ["#27a3ff", "#22c55e", "#a78bfa", "#f59e0b", "#fb7185", "#14b8a6", "#38bdf8", "#e879f9"];

export function initialsOf(name: string) {
  const parts = name.replace(/[^A-Za-zÀ-ÿ0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[parts.length - 1][0]}`).toUpperCase();
}

export function avatarColor(seed: string) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const color = avatarColor(name);
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-[10px] font-semibold"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36), color, background: `${color}1f`, border: `1px solid ${color}33` }}
    >
      {initialsOf(name)}
    </span>
  );
}

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR").trim();

export function SearchPicker({
  id,
  items,
  value,
  onChange,
  placeholder = "Selecionar",
  allOption,
  eyebrow,
  searchPlaceholder = "Buscar…",
  emptyText = "Nada encontrado",
  required,
  disabled,
  size = "md",
  className,
  searchThreshold = 7,
  "aria-label": ariaLabel,
}: SearchPickerProps) {
  const generatedId = useId();
  const listId = `${id ?? generatedId}-lista`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const allValue = allOption?.value ?? "all";

  const options = useMemo(() => {
    const key = normalize(query);
    const filtered = key ? items.filter((item) => normalize(`${item.label} ${item.description ?? ""}`).includes(key)) : items;
    const rows: Array<PickerItem & { isAll?: boolean }> = [];
    if (allOption && !key) rows.push({ id: allValue, label: allOption.label, description: allOption.description, icon: allOption.icon, isAll: true });
    rows.push(...filtered);
    return rows;
  }, [allOption, allValue, items, query]);

  const selected = value === allValue && allOption ? { id: allValue, label: allOption.label, description: allOption.description, icon: allOption.icon } as PickerItem : items.find((item) => item.id === value);
  const showSearch = items.length >= searchThreshold;

  function choose(next: string) {
    onChange(next);
    setOpen(false);
    setQuery("");
  }

  function move(delta: number) {
    setHighlight((current) => {
      const next = Math.max(0, Math.min(options.length - 1, current + delta));
      requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" }));
      return next;
    });
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
    else if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
    else if (event.key === "Enter") {
      event.preventDefault();
      const option = options[highlight];
      if (option) choose(option.id);
    }
  }

  let lastGroup: string | undefined;

  return (
    <div className={cn("relative min-w-0", className)}>
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setQuery("");
            const index = options.findIndex((option) => option.id === value);
            setHighlight(index >= 0 ? index : 0);
          }
        }}
      >
        <Popover.Trigger
          id={id}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          className={cn(
            "lc-form-control group flex w-full items-center gap-3 rounded-xl text-left transition-colors",
            size === "lg" ? "min-h-14 px-3 py-2" : "min-h-11 px-3 py-1.5",
            open && "!border-sky-500/60",
          )}
        >
          {selected?.avatar ? <Avatar name={selected.label} size={size === "lg" ? 36 : 28} /> : selected?.icon ? <span className={cn("grid shrink-0 place-items-center rounded-[10px] bg-sky-500/10 text-sky-400", size === "lg" ? "h-9 w-9" : "h-7 w-7")}>{selected.icon}</span> : null}
          <span className="min-w-0 flex-1">
            {eyebrow && <span className="block text-[9px] font-semibold uppercase tracking-[.14em] text-[var(--muted-foreground)]">{eyebrow}</span>}
            <span className={cn("block truncate", size === "lg" ? "text-sm font-semibold" : "text-sm", selected ? "text-[var(--text-title)]" : "text-[var(--text-placeholder)]")}>
              {selected?.label ?? placeholder}
            </span>
          </span>
          <ChevronDown size={16} className={cn("shrink-0 text-[var(--muted-foreground)] transition-transform", open && "rotate-180")} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner sideOffset={6} align="start" className="z-[10050]" collisionPadding={12} collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}>
            <Popover.Popup
              initialFocus={showSearch ? searchRef : undefined}
              onKeyDown={onKeyDown}
              className="flex w-[max(var(--anchor-width),300px)] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border shadow-[0_22px_60px_rgba(0,0,0,.45)] outline-none"
              style={{ background: "var(--popover)", borderColor: "var(--glass-border)", maxHeight: "min(420px, var(--available-height))" }}
            >
              {showSearch && (
                <div className="flex items-center gap-2 border-b px-3" style={{ borderColor: "var(--border)" }}>
                  <Search size={15} className="shrink-0 text-[var(--muted-foreground)]" />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={(event) => { setQuery(event.target.value); setHighlight(0); }}
                    placeholder={searchPlaceholder}
                    aria-controls={listId}
                    aria-label={searchPlaceholder}
                    className="min-h-12 min-w-0 flex-1 bg-transparent text-sm text-[var(--text-title)] outline-none placeholder:text-[var(--text-placeholder)]"
                  />
                </div>
              )}
              <div ref={listRef} id={listId} role="listbox" aria-label={ariaLabel ?? eyebrow ?? placeholder} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
                {options.length ? options.map((option, index) => {
                  const isSelected = option.id === value;
                  const header = option.group && option.group !== lastGroup && !query ? option.group : null;
                  lastGroup = option.group;
                  return (
                    <div key={option.id}>
                      {header && <p className="px-3 pb-1 pt-3 text-[9px] font-semibold uppercase tracking-[.16em] text-[var(--muted-foreground)]">{header}</p>}
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-index={index}
                        onMouseEnter={() => setHighlight(index)}
                        onClick={() => choose(option.id)}
                        className={cn(
                          "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors",
                          index === highlight ? "bg-[var(--hover)]" : "bg-transparent",
                          option.isAll && "mb-1",
                        )}
                      >
                        {option.avatar ? <Avatar name={option.label} /> : option.icon ? <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-sky-500/10 text-sky-400">{option.icon}</span> : null}
                        <span className="min-w-0 flex-1">
                          <span className={cn("block truncate text-sm", isSelected ? "font-semibold text-[var(--text-title)]" : "text-[var(--text-title)]")}>{option.label}</span>
                          {option.description && <span className="mt-0.5 block truncate text-[11px] text-[var(--muted-foreground)]">{option.description}</span>}
                        </span>
                        {option.badge && <span className="shrink-0 rounded-full bg-[var(--hover)] px-2 py-0.5 text-[10px] text-[var(--muted-foreground)]">{option.badge}</span>}
                        {isSelected && <Check size={16} className="shrink-0 text-sky-400" />}
                      </button>
                    </div>
                  );
                }) : <p className="px-3 py-8 text-center text-xs text-[var(--muted-foreground)]">{emptyText}</p>}
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value === allValue && allOption ? "" : value}
          onChange={() => undefined}
          onFocus={() => setOpen(true)}
          className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0"
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ClientPicker — SearchPicker já preparado para a carteira de clientes:
// iniciais coloridas, busca sem acento e ativos antes dos demais.
// ─────────────────────────────────────────────────────────────────────────────

const COMPANY_LABEL: Record<string, string> = { imobiliaria: "Imobiliária", construtora: "Construtora", corretor: "Corretor", outro: "Cliente" };

export function ClientPicker({
  clients,
  allLabel,
  ...props
}: Omit<SearchPickerProps, "items" | "allOption" | "searchPlaceholder" | "emptyText"> & {
  clients: Array<{ id: string; name: string; status?: string; company_type?: string }>;
  /** Quando informado, adiciona a opção "todos" com o valor "all". */
  allLabel?: string;
}) {
  const items = useMemo<PickerItem[]>(() => {
    const hasInactive = clients.some((client) => client.status && client.status !== "ativo");
    return clients
      .slice()
      .sort((a, b) => Number(b.status === "ativo") - Number(a.status === "ativo") || a.name.localeCompare(b.name, "pt-BR"))
      .map((client) => ({
        id: client.id,
        label: client.name,
        description: client.company_type ? COMPANY_LABEL[client.company_type] ?? undefined : undefined,
        badge: client.status && client.status !== "ativo" ? (client.status === "inativo" ? "Inativo" : "Encerrado") : undefined,
        group: hasInactive ? (client.status === "ativo" ? "Ativos" : "Outros") : undefined,
        avatar: true,
      }));
  }, [clients]);
  return (
    <SearchPicker
      {...props}
      items={items}
      allOption={allLabel ? { label: allLabel, description: `${clients.length} cliente${clients.length === 1 ? "" : "s"}`, icon: <UsersRound size={16} /> } : undefined}
      searchPlaceholder="Buscar cliente…"
      emptyText="Nenhum cliente com esse nome"
      searchThreshold={props.searchThreshold ?? 6}
    />
  );
}
