"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Filter, Search, X } from "lucide-react";
import { useUsers } from "@/hooks/useUsers";
import { useTags } from "@/hooks/useTags";
import { useLeadOrigins } from "@/hooks/useLeadOrigins";
import type { Lead } from "@/types";
import { LEAD_PERFIS, SEM_PERFIL_LABEL } from "@/lib/crm/lead-perfil";
import {
  EMPTY_LEAD_FILTERS, NONE, countActiveFilters, filterOptionCounts,
  type LeadFilterKey, type LeadFilters,
} from "@/lib/crm/lead-filters";

interface LeadFiltersPanelProps {
  /** Leads da pipeline antes de busca e filtros — de onde saem as opções. */
  leads: Lead[];
  pipelineId: string | null;
  filters: LeadFilters;
  onChange: (filters: LeadFilters) => void;
}

interface Option { value: string; label: string; count: number; color?: string }

/** Quantas opções cada grupo mostra antes do "Ver todas". */
const VISIBLE_OPTIONS = 5;
/** A busca só aparece quando há opções demais para achar no olho. */
const SEARCH_FROM = 12;
const ACCENT = "#38bdf8";
const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const SECTIONS: { key: LeadFilterKey; title: string; none: string }[] = [
  { key: "perfis", title: "Perfil", none: SEM_PERFIL_LABEL },
  { key: "responsaveis", title: "Responsável", none: "Sem responsável" },
  { key: "origens", title: "Origem", none: "Sem origem" },
  { key: "formularios", title: "Formulário", none: "Sem formulário" },
  { key: "campanhas", title: "Campanha", none: "Sem campanha" },
  { key: "tags", title: "Etiquetas", none: "Sem etiqueta" },
];

export function LeadFiltersPanel({ leads, pipelineId, filters, onChange }: LeadFiltersPanelProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // O painel vai para o <body>: dentro do .module-shell-bg (que já tem blur) o
  // navegador não desfoca o que está atrás, e o vidro ficava transparente.
  const [position, setPosition] = useState<{ top: number; right: number } | null>(null);
  const { profiles } = useUsers();
  const { origins } = useLeadOrigins();
  const { tags } = useTags("crm", pipelineId);
  const active = countActiveFilters(filters);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Partial<Record<LeadFilterKey, boolean>>>({});

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !rootRef.current?.contains(event.target as Node) && !panelRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  const options = useMemo(() => {
    const label = (key: LeadFilterKey, value: string): Pick<Option, "label" | "color"> => {
      switch (key) {
        case "perfis": { const perfil = LEAD_PERFIS.find(item => item.value === value); return { label: perfil?.label ?? value, color: perfil?.color }; }
        case "responsaveis": return { label: profiles.find(profile => profile.id === value)?.full_name ?? "Responsável removido" };
        case "origens": {
          const separator = value.indexOf(":");
          const kind = value.slice(0, separator), id = value.slice(separator + 1);
          const origin = kind === "origin" ? origins.find(item => item.id === id) : origins.find(item => item.slug === id);
          return { label: origin?.name ?? id.replaceAll("_", " "), color: origin?.color };
        }
        case "tags": { const tag = tags.find(item => item.id === value); return { label: tag?.name ?? "Etiqueta removida", color: tag?.color }; }
        default: return { label: value };
      }
    };
    return Object.fromEntries(SECTIONS.map(({ key, none }) => {
      const counts = filterOptionCounts(leads, key);
      const list: Option[] = counts.map(({ value, count }) => value === NONE ? { value, count, label: none } : { value, count, ...label(key, value) });
      if (key === "perfis") {
        // Os três perfis sempre aparecem, na ordem fixa; "Sem perfil" por último.
        const byValue = new Map(list.map(option => [option.value, option]));
        const fixed = LEAD_PERFIS.map(perfil => byValue.get(perfil.value) ?? { value: perfil.value, label: perfil.label, color: perfil.color, count: 0 });
        return [key, byValue.has(NONE) ? [...fixed, byValue.get(NONE)!] : fixed];
      }
      return [key, list.sort((a, b) => Number(a.value === NONE) - Number(b.value === NONE) || b.count - a.count || a.label.localeCompare(b.label, "pt-BR"))];
    })) as Record<LeadFilterKey, Option[]>;
  }, [leads, profiles, origins, tags]);

  function toggle(key: LeadFilterKey, value: string) {
    const selected = filters[key];
    onChange({ ...filters, [key]: selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value] });
  }

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (rect) setPosition({ top: rect.bottom + 8, right: Math.max(8, window.innerWidth - rect.right) });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open]);

  // Campanha/formulário/etiqueta só aparecem quando algum lead da pipeline tem esse dado.
  const visibleSections = SECTIONS.filter(({ key }) =>
    key === "perfis" || key === "responsaveis" || options[key].some(option => option.value !== NONE) || filters[key].length > 0);

  const totalOptions = visibleSections.reduce((sum, { key }) => sum + options[key].length, 0);
  const term = normalize(query.trim());
  const searching = term.length > 0 && totalOptions >= SEARCH_FROM;
  const shownSections = visibleSections
    .map(section => ({ ...section, list: searching ? options[section.key].filter(option => normalize(option.label).includes(term)) : options[section.key] }))
    .filter(section => section.list.length > 0);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(value => !value)}
        className={`flex min-h-11 items-center gap-2 rounded-2xl border px-3 text-sm transition-colors hover:bg-[var(--hover)] ${active ? "border-sky-400/60 bg-sky-400/10 text-[var(--text-title)]" : "border-[var(--glass-border)] bg-[var(--glass-bg-soft)] text-[var(--muted-foreground)]"}`}
      >
        <Filter size={16} aria-hidden="true" />
        <span className="hidden sm:inline">Filtros</span>
        {active > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-sky-500 px-1 text-[10px] font-bold text-white" aria-label={`${active} filtros ativos`}>{active}</span>}
      </button>
      {open && position && createPortal(
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Filtros de leads"
          className="lc-glass-popover fixed z-[60] flex max-h-[min(76vh,640px)] w-[min(92vw,360px)] flex-col overflow-hidden rounded-2xl"
          style={{ top: position.top, right: position.right }}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[var(--text-title)]">Filtrar leads</h3>
              <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{active > 0 ? `${active} ${active === 1 ? "filtro ativo" : "filtros ativos"}` : `${leads.length} ${leads.length === 1 ? "lead" : "leads"} nesta pipeline`}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {active > 0 && <button type="button" onClick={() => onChange(EMPTY_LEAD_FILTERS)} className="min-h-8 rounded-lg px-2 text-xs font-medium text-sky-400 hover:bg-[var(--hover)]">Limpar tudo</button>}
              <button type="button" aria-label="Fechar filtros" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]"><X size={15} /></button>
            </div>
          </div>

          {totalOptions >= SEARCH_FROM && (
            <div className="border-b border-[var(--border)] px-4 py-2.5">
              <label className="flex h-9 items-center gap-2 rounded-xl px-3 text-[var(--muted-foreground)] focus-within:ring-1 focus-within:ring-sky-400/60" style={{ background: "color-mix(in srgb, var(--text-title) 6%, transparent)" }}>
                <Search size={14} aria-hidden="true" className="shrink-0" />
                <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar origem, etiqueta, responsável" aria-label="Buscar nos filtros" className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-title)] outline-none placeholder:text-[var(--muted-foreground)]" />
                {query && <button type="button" aria-label="Limpar busca" onClick={() => setQuery("")} className="grid h-5 w-5 shrink-0 place-items-center rounded-full hover:bg-[var(--hover)]"><X size={12} /></button>}
              </label>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {shownSections.length === 0 && <p className="px-2 py-6 text-center text-xs text-[var(--muted-foreground)]">Nenhum filtro com &ldquo;{query.trim()}&rdquo;.</p>}
            {shownSections.map(({ key, title, list }, index) => {
              const selected = filters[key].length;
              const showAll = searching || expanded[key] === true || list.length <= VISIBLE_OPTIONS + 1;
              // As marcadas nunca ficam escondidas atrás do "Ver todas".
              const rows = showAll ? list : list.filter((option, position) => position < VISIBLE_OPTIONS || filters[key].includes(option.value));
              const hidden = list.length - rows.length;
              const top = Math.max(1, ...list.map(option => option.count));
              return (
                <div key={key} role="group" aria-labelledby={`${panelId}-${key}`} className={index > 0 ? "mt-1 border-t border-[var(--border)] pt-1" : ""}>
                  <div className="flex h-8 items-center justify-between gap-2 px-2">
                    <span id={`${panelId}-${key}`} className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted-foreground)]">
                      {title}
                      {selected > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-sky-500 px-1 text-[10px] font-bold normal-case tracking-normal text-white" aria-label={`${selected} marcados`}>{selected}</span>}
                    </span>
                    {selected > 0 && <button type="button" onClick={() => onChange({ ...filters, [key]: [] })} className="rounded-md px-1.5 py-0.5 text-[11px] text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]">Limpar</button>}
                  </div>
                  <div>
                    {rows.map(option => {
                      const checked = filters[key].includes(option.value);
                      const color = option.color ?? ACCENT;
                      return (
                        <label
                          key={option.value}
                          className={`group relative flex min-h-10 cursor-pointer items-center gap-2.5 overflow-hidden rounded-lg px-2 pb-1.5 text-[13px] transition-colors focus-within:ring-1 focus-within:ring-sky-400/60 text-[var(--text-title)] ${checked ? "" : "hover:bg-[var(--hover)]"}`}
                          style={checked ? { background: `color-mix(in srgb, ${color} 13%, transparent)` } : undefined}
                        >
                          <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggle(key, option.value)} />
                          <span
                            aria-hidden="true"
                            className="grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border transition-colors"
                            style={checked ? { background: color, borderColor: color } : { borderColor: "color-mix(in srgb, var(--text-title) 26%, transparent)" }}
                          >
                            {checked && <Check size={11} strokeWidth={3.5} color="#04121c" />}
                          </span>
                          {option.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: option.color }} aria-hidden="true" />}
                          <span className={`min-w-0 flex-1 truncate ${checked ? "font-semibold" : ""}`} title={option.label}>{option.label}</span>
                          <span className="shrink-0 text-[11px] tabular-nums text-[var(--muted-foreground)]">{option.count}</span>
                          {/* Barra de proporção: quanto este valor pesa dentro do grupo. Gradiente na cor da
                              opção; as cores saem de color-mix com a própria cor, então vale nos dois temas. */}
                          <span aria-hidden="true" className="pointer-events-none absolute bottom-[3px] left-2 right-2 h-[3px] overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, var(--text-title) 8%, transparent)" }}>
                            <span
                              className="block h-full rounded-full transition-[width,opacity] duration-300"
                              style={{
                                width: option.count > 0 ? `max(6px, ${Math.round((option.count / top) * 100)}%)` : 0,
                                opacity: checked ? 1 : 0.75,
                                background: `linear-gradient(90deg, color-mix(in srgb, ${color} 30%, transparent) 0%, ${color} 100%)`,
                              }}
                            />
                          </span>
                        </label>
                      );
                    })}
                    {!searching && list.length > VISIBLE_OPTIONS + 1 && (
                      <button type="button" aria-expanded={showAll} onClick={() => setExpanded(current => ({ ...current, [key]: !showAll }))} className="mt-0.5 flex min-h-8 w-full items-center gap-1.5 rounded-lg px-2 text-xs text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]">
                        <ChevronDown size={13} aria-hidden="true" className={`transition-transform ${showAll ? "rotate-180" : ""}`} />
                        {showAll ? "Ver menos" : `Ver todas (${hidden} a mais)`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
