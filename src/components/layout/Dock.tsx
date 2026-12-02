"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { LogOut, Search, Sun, Moon, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGlobalStore } from "@/store";
import { getSupabaseClient } from "@/lib/supabase";
import { useCurrentMember } from "@/context/CurrentMemberContext";
import { areaForLocation, moduleForLocation, visibleAreas, type NavArea, type NavAreaId } from "@/lib/navigation/areas";
import { openCommandMenu } from "@/components/layout/CommandMenu";

// ─── Tooltip flutuante ────────────────────────────────────────────────────────

function DockTooltip({ label, visible }: { label: string; visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -4 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          className="dock-tooltip pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-[60] -translate-y-1/2 whitespace-nowrap"
          style={{
            borderRadius: 8,
            padding: "5px 10px",
            fontSize: 11,
            fontWeight: 500,
            color: "var(--text-tooltip)",
            letterSpacing: "0.02em",
          }}
        >
          {label}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Área no Dock ─────────────────────────────────────────────────────────────

function DockAreaItem({ area, active, open, onOpen }: { area: NavArea; active: boolean; open: boolean; onOpen: (id: NavAreaId) => void }) {
  const Icon = area.icon;
  const direct = area.modules.length === 1;
  const highlighted = active || open;
  const body = (
    <motion.span
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.93 }}
      transition={{ type: "spring", stiffness: 400, damping: 22 }}
      className="relative flex w-[52px] flex-col items-center justify-center gap-1 rounded-[14px] py-1.5"
      style={{
        background: highlighted ? "var(--hover)" : "transparent",
        border: highlighted ? "1px solid var(--glass-border)" : "1px solid transparent",
        boxShadow: active ? "0 2px 12px rgba(0,0,0,0.20), inset 0 1px 0 rgba(255,255,255,0.08)" : "none",
        transition: "background 0.2s, border 0.2s, box-shadow 0.2s",
      }}
    >
      <Icon size={17} strokeWidth={active ? 2.1 : 1.7} style={{ color: highlighted ? "var(--text-title)" : "var(--icon)", transition: "color 0.2s" }} />
      <span className="max-w-full truncate px-0.5 text-[9px] font-medium leading-none" style={{ color: highlighted ? "var(--text-title)" : "var(--text-muted)" }}>
        {area.id === "config" ? "Config" : area.label}
      </span>
    </motion.span>
  );
  return (
    <div className="relative flex items-center justify-center">
      {direct ? (
        <Link href={area.modules[0].href} aria-label={area.label} aria-current={active ? "page" : undefined} className="block rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30">
          {body}
        </Link>
      ) : (
        <button
          type="button"
          data-dock-area={area.id}
          onClick={() => onOpen(area.id)}
          aria-label={`${area.label}: abrir módulos`}
          aria-expanded={open}
          aria-controls="dock-area-panel"
          className="block rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
          {body}
        </button>
      )}
    </div>
  );
}

// ─── Painel de módulos da área ────────────────────────────────────────────────

function DockAreaPanel({ area, currentModuleId, onClose }: { area: NavArea; currentModuleId: string | null; onClose: () => void }) {
  const sections = useMemo(() => {
    const groups: Array<{ name: string; modules: NavArea["modules"] }> = [];
    for (const mod of area.modules) {
      const name = mod.section ?? "";
      const group = groups.find((item) => item.name === name);
      if (group) group.modules.push(mod); else groups.push({ name, modules: [mod] });
    }
    return groups;
  }, [area]);

  return (
    <motion.div
      id="dock-area-panel"
      role="dialog"
      aria-label={`Módulos de ${area.label}`}
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -8 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="lc-glass-popover fixed bottom-3 left-[84px] top-3 z-[55] hidden w-[320px] flex-col overflow-hidden rounded-[22px] md:flex"
    >
      <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--text-muted)]">Área</p>
          <h2 className="mt-1 text-lg font-semibold text-[var(--text-title)]">{area.label}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{area.tagline}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar painel" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--icon)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)]">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      </div>
      <nav aria-label={area.label} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
        {sections.map((section) => (
          <div key={section.name || "modulos"} className="mb-2">
            {section.name && <p className="px-2 pb-1.5 pt-3 text-[9px] font-semibold uppercase tracking-[.16em] text-[var(--text-muted)]">{section.name}</p>}
            <div className="space-y-1">
              {section.modules.map((mod) => {
                const Icon = mod.icon;
                const current = mod.id === currentModuleId;
                return (
                  <Link
                    key={mod.id}
                    href={mod.href}
                    onClick={onClose}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex min-h-[54px] items-center gap-3 rounded-2xl border px-2.5 py-2 transition-colors",
                      current ? "border-[var(--choice-active-border)] bg-[var(--choice-active-bg)]" : "border-transparent hover:bg-[var(--hover)]",
                    )}
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border" style={{ borderColor: "var(--glass-border)", background: "var(--hover)" }}>
                      <Icon size={16} strokeWidth={1.8} style={{ color: "var(--text-title)" }} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-[var(--text-title)]">{mod.label}</span>
                      <span className="mt-0.5 block truncate text-[11px] text-[var(--text-muted)]">{mod.description}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </motion.div>
  );
}

// ─── Botão de troca de tema ───────────────────────────────────────────────────

function DockThemeToggle() {
  const theme = useGlobalStore((s) => s.theme);
  const toggleTheme = useGlobalStore((s) => s.toggleTheme);
  const [hovered, setHovered] = useState(false);
  const isLight = theme === "light";

  return (
    <div
      className="relative flex items-center justify-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <motion.button
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.91 }}
        transition={{ type: "spring", stiffness: 400, damping: 22 }}
        onClick={toggleTheme}
        aria-label={isLight ? "Mudar para tema escuro" : "Mudar para tema claro"}
        className="flex items-center justify-center"
        style={{
          width: 38,
          height: 38,
          borderRadius: 12,
          background: "transparent",
          border: "1px solid transparent",
          cursor: "pointer",
          transition: "background 0.2s, border 0.2s",
        }}
        onMouseEnter={e => {
          (e.currentTarget as HTMLElement).style.background = "var(--hover)";
          (e.currentTarget as HTMLElement).style.border = "1px solid var(--glass-border)";
        }}
        onMouseLeave={e => {
          (e.currentTarget as HTMLElement).style.background = "transparent";
          (e.currentTarget as HTMLElement).style.border = "1px solid transparent";
        }}
      >
        {isLight ? (
          <Moon size={17} strokeWidth={1.7} style={{ color: "var(--icon)" }} />
        ) : (
          <Sun size={17} strokeWidth={1.7} style={{ color: "rgba(255,255,255,0.35)" }} />
        )}
      </motion.button>
      <DockTooltip label={isLight ? "Tema escuro" : "Tema claro"} visible={hovered} />
    </div>
  );
}

// ─── Botão de logout ──────────────────────────────────────────────────────────

function DockLogoutItem({
  onSignOut,
  isSigningOut,
}: {
  onSignOut: () => void;
  isSigningOut: boolean;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="relative flex items-center justify-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <motion.button
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.91 }}
        transition={{ type: "spring", stiffness: 400, damping: 22 }}
        onClick={onSignOut}
        disabled={isSigningOut}
        aria-label="Sair da conta"
        className="flex items-center justify-center disabled:opacity-40"
        style={{
          width: 38,
          height: 38,
          borderRadius: 12,
          background: "transparent",
          border: "1px solid transparent",
          cursor: "pointer",
          transition: "background 0.2s, border 0.2s",
        }}
        onMouseEnter={e => {
          (e.currentTarget as HTMLElement).style.background = "rgba(239,68,68,0.09)";
          (e.currentTarget as HTMLElement).style.border = "1px solid rgba(239,68,68,0.15)";
        }}
        onMouseLeave={e => {
          (e.currentTarget as HTMLElement).style.background = "transparent";
          (e.currentTarget as HTMLElement).style.border = "1px solid transparent";
        }}
      >
        {isSigningOut ? (
          <User size={17} strokeWidth={1.7} className="animate-pulse" style={{ color: "var(--icon)" }} />
        ) : (
          <LogOut size={17} strokeWidth={1.7} style={{ color: "var(--icon)", transition: "color 0.2s" }} />
        )}
      </motion.button>
      <DockTooltip label="Sair" visible={hovered} />
    </div>
  );
}

// ─── Dock ─────────────────────────────────────────────────────────────────────

export function Dock() {
  const pathname = usePathname();
  const router = useRouter();
  const isModalOpen = useGlobalStore((s) => s.modalCount > 0);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [openArea, setOpenArea] = useState<NavAreaId | null>(null);
  const [search, setSearch] = useState("");

  const { member, isOwner } = useCurrentMember();
  const canvasMode = useGlobalStore((s) => s.canvasMode);

  // useMemo deve ficar ANTES de qualquer early return para não violar a regra dos hooks
  const areas = useMemo(() => visibleAreas({ isOwner, member }), [member, isOwner]);

  // A aba (?tab=) não muda o pathname: relê a busca ao trocar de rota e ao abrir o painel.
  useEffect(() => { setSearch(window.location.search); setOpenArea(null); }, [pathname]);
  useEffect(() => { if (isModalOpen) setOpenArea(null); }, [isModalOpen]);

  useEffect(() => {
    if (!openArea) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpenArea(null); };
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("#dock-area-panel") || target?.closest("[data-dock-area]")) return;
      setOpenArea(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [openArea]);

  const activeAreaId = areaForLocation(pathname, search, areas);
  const currentModuleId = moduleForLocation(pathname, search, areas)?.mod.id ?? null;
  const panelArea = areas.find((area) => area.id === openArea) ?? null;

  // Não renderiza nada no modo canvas (editor full-screen)
  if (canvasMode) return null;

  async function handleSignOut() {
    setIsSigningOut(true);
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  }

  function toggleArea(id: NavAreaId) {
    setSearch(window.location.search);
    setOpenArea((current) => current === id ? null : id);
  }

  return (
    <>
      {/* ── Desktop: dock flutuante ───────────────────────────────── */}
      <motion.aside
        initial={{ x: 0, opacity: 1 }}
        animate={
          isModalOpen
            ? { x: -12, opacity: 0, pointerEvents: "none" as const }
            : { x: 0, opacity: 1, pointerEvents: "auto" as const }
        }
        transition={{ duration: isModalOpen ? 0.24 : 0.4, ease: isModalOpen ? "easeIn" : "easeOut" }}
        aria-label="Navegação principal"
        className="hidden md:flex fixed left-3 top-3 bottom-3 z-50 w-[64px] flex-col items-center rounded-[22px]"
        style={{
          background:           "var(--dock-bg)",
          backdropFilter:       "blur(24px) saturate(160%)",
          WebkitBackdropFilter: "blur(24px) saturate(160%)",
          border:               "1px solid var(--glass-border)",
          boxShadow:            "var(--dock-shadow)",
        }}
      >
        <div className="flex items-center justify-center pt-5 pb-3 shrink-0">
          <Link
            href="/"
            aria-label="Ir para o dashboard geral"
            className="group flex h-9 w-9 items-center justify-center focus-visible:outline-none"
          >
            <Image
              src="/g-cinza.svg"
              alt="Genesy"
              width={26}
              height={26}
              priority
              className="transition-[transform,filter,opacity] duration-200 ease-out group-hover:scale-110 group-hover:opacity-100 group-focus-visible:scale-110 group-focus-visible:opacity-100"
              style={{ height: "auto", opacity: 0.75 }}
              draggable={false}
            />
          </Link>
        </div>

        <DockSearchButton />

        <div style={{ width: 28, height: 1, background: "var(--glass-border)", flexShrink: 0, marginTop: 10 }} />

        <nav className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 overflow-y-auto py-3">
          {areas.map((area) => (
            <DockAreaItem key={area.id} area={area} active={activeAreaId === area.id} open={openArea === area.id} onOpen={toggleArea} />
          ))}
        </nav>

        <div style={{ width: 28, height: 1, background: "var(--glass-border)", flexShrink: 0 }} />

        <div className="flex items-center justify-center pb-1.5 pt-1.5 shrink-0">
          <DockThemeToggle />
        </div>

        <div className="flex items-center justify-center pt-1.5 pb-5 shrink-0">
          <DockLogoutItem onSignOut={handleSignOut} isSigningOut={isSigningOut} />
        </div>
      </motion.aside>

      <AnimatePresence>
        {panelArea && !isModalOpen && <DockAreaPanel key={panelArea.id} area={panelArea} currentModuleId={currentModuleId} onClose={() => setOpenArea(null)} />}
      </AnimatePresence>
    </>
  );
}

function DockSearchButton() {
  const [hovered, setHovered] = useState(false);
  return (
    <div className="relative flex items-center justify-center" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <motion.button
        type="button"
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.91 }}
        transition={{ type: "spring", stiffness: 400, damping: 22 }}
        onClick={openCommandMenu}
        aria-label="Buscar módulo (⌘K)"
        className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-transparent transition-colors hover:border-[var(--glass-border)] hover:bg-[var(--hover)]"
      >
        <Search size={17} strokeWidth={1.7} style={{ color: "var(--icon)" }} />
      </motion.button>
      <DockTooltip label="Buscar  ⌘K" visible={hovered} />
    </div>
  );
}
