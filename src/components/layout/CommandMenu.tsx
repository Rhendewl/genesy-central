"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CornerDownLeft, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGlobalStore } from "@/store";
import { useCurrentMember } from "@/context/CurrentMemberContext";
import { searchModules, visibleAreas } from "@/lib/navigation/areas";

// ─────────────────────────────────────────────────────────────────────────────
// Busca de módulos (⌘K / Ctrl+K)
//
// Abre pelo atalho, pelo botão de lupa do Dock ou do menu do celular
// (openCommandMenu). Lista só o que a pessoa tem permissão para ver.
// ─────────────────────────────────────────────────────────────────────────────

const OPEN_EVENT = "genesy:open-command-menu";

export function openCommandMenu() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function CommandMenu() {
  const router = useRouter();
  const canvasMode = useGlobalStore((s) => s.canvasMode);
  const { member, isOwner } = useCurrentMember();
  const areas = useMemo(() => visibleAreas({ isOwner, member }), [isOwner, member]);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const results = useMemo(() => searchModules(query, areas), [areas, query]);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const show = () => { setQuery(""); setHighlight(0); setOpen(true); };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => { if (!current) { setQuery(""); setHighlight(0); } return !current; });
      }
    };
    window.addEventListener(OPEN_EVENT, show);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener(OPEN_EVENT, show); window.removeEventListener("keydown", onKey); };
  }, []);

  useEffect(() => { if (open) requestAnimationFrame(() => inputRef.current?.focus()); }, [open]);

  function go(index: number) {
    const entry = results[index];
    if (!entry) return;
    setOpen(false);
    router.push(entry.mod.href);
  }

  function move(delta: number) {
    setHighlight((current) => {
      const next = Math.max(0, Math.min(results.length - 1, current + delta));
      requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" }));
      return next;
    });
  }

  if (canvasMode || !mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[10060] flex items-start justify-center px-4 pt-[12vh]"
          style={{ background: "rgba(0,0,0,.35)", backdropFilter: "blur(4px)" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Buscar módulo"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="lc-glass-popover flex max-h-[min(560px,76dvh)] w-full max-w-xl flex-col overflow-hidden rounded-[22px]"
            onKeyDown={(event) => {
              if (event.key === "Escape") { event.preventDefault(); setOpen(false); }
              else if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
              else if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
              else if (event.key === "Enter") { event.preventDefault(); go(highlight); }
            }}
          >
            <div className="flex items-center gap-3 border-b px-4" style={{ borderColor: "var(--glass-border)" }}>
              <Search size={17} className="shrink-0 text-[var(--icon)]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => { setQuery(event.target.value); setHighlight(0); }}
                placeholder="Buscar módulo… (ex.: VGV, roletas, notas)"
                aria-label="Buscar módulo"
                aria-controls="command-menu-list"
                className="min-h-14 min-w-0 flex-1 bg-transparent text-[15px] text-[var(--text-title)] outline-none placeholder:text-[var(--text-placeholder)]"
              />
              <kbd className="hidden rounded-md border px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] sm:block" style={{ borderColor: "var(--glass-border)" }}>Esc</kbd>
            </div>
            <div ref={listRef} id="command-menu-list" role="listbox" aria-label="Módulos" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
              {results.length ? results.map(({ area, mod }, index) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    role="option"
                    aria-selected={index === highlight}
                    data-index={index}
                    onMouseEnter={() => setHighlight(index)}
                    onClick={() => go(index)}
                    className={cn("flex min-h-[52px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors", index === highlight ? "bg-[var(--choice-active-bg)]" : "bg-transparent")}
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border" style={{ borderColor: "var(--glass-border)", background: "var(--hover)" }}>
                      <Icon size={16} strokeWidth={1.8} style={{ color: "var(--text-title)" }} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-[var(--text-title)]">{mod.label}</span>
                      <span className="mt-0.5 block truncate text-[11px] text-[var(--text-muted)]">{mod.description}</span>
                    </span>
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] text-[var(--text-muted)]" style={{ background: "var(--hover)" }}>{area.label}</span>
                    {index === highlight && <CornerDownLeft size={14} className="hidden shrink-0 text-[var(--text-muted)] sm:block" />}
                  </button>
                );
              }) : <p className="px-3 py-10 text-center text-sm text-[var(--text-muted)]">Nenhum módulo com esse nome.</p>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
