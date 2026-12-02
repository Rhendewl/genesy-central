"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { LogOut, Search, Sun, Moon, User } from "lucide-react";
import { useGlobalStore } from "@/store";
import { getSupabaseClient } from "@/lib/supabase";
import { useCurrentMember } from "@/context/CurrentMemberContext";
import { areaForLocation, moduleForLocation, visibleAreas, type NavArea, type NavAreaId, type NavModule } from "@/lib/navigation/areas";
import { openCommandMenu } from "@/components/layout/CommandMenu";

// ─────────────────────────────────────────────────────────────────────────────
// Dock por áreas
//
// Só ícones. A área da rota atual fica aberta e mostra, logo abaixo do ícone,
// os ícones dos módulos dela (com o nome ao passar o mouse). Clicar em outra
// área leva ao primeiro módulo dela e a abre; clicar de novo na área aberta a
// recolhe. Áreas de um módulo só (Início, Financeiro, Config) abrem direto.
// ─────────────────────────────────────────────────────────────────────────────

const SPRING = { type: "spring" as const, stiffness: 420, damping: 32, mass: 0.8 };

// ─── Tooltip (fora do Dock, para não ser cortado pela rolagem) ────────────────

function DockTooltip({ label, anchorRef, visible }: { label: string; anchorRef: RefObject<HTMLElement | null>; visible: boolean }) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    if (!visible || !anchorRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    setPosition({ top: rect.top + rect.height / 2, left: rect.right + 12 });
  }, [anchorRef, visible]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {visible && position && (
        <motion.div
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -4 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          className="dock-tooltip pointer-events-none fixed z-[70] -translate-y-1/2 whitespace-nowrap"
          style={{ top: position.top, left: position.left, borderRadius: 8, padding: "5px 10px", fontSize: 11, fontWeight: 500, color: "var(--text-tooltip)", letterSpacing: "0.02em" }}
        >
          {label}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function useHover<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [hovered, setHovered] = useState(false);
  return { ref, hovered, bind: { onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false), onFocus: () => setHovered(true), onBlur: () => setHovered(false), onPointerDown: () => setHovered(false) } };
}

// ─── Botão de ícone do Dock ───────────────────────────────────────────────────

function DockIcon({ label, active, size = 38, children }: { label: string; active: boolean; size?: number; children: ReactNode }) {
  return (
    <motion.span
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: "spring", stiffness: 400, damping: 22 }}
      aria-hidden="true"
      data-label={label}
      className="relative flex items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: size > 34 ? 12 : 10,
        background: active ? "var(--hover)" : "transparent",
        border: active ? "1px solid var(--glass-border)" : "1px solid transparent",
        boxShadow: active ? "0 2px 12px rgba(0,0,0,0.20), inset 0 1px 0 rgba(255,255,255,0.08)" : "none",
        transition: "background 0.2s, border 0.2s, box-shadow 0.2s",
      }}
    >
      {children}
    </motion.span>
  );
}

// ─── Área (ícone + módulos que expandem) ──────────────────────────────────────

function DockArea({ area, active, expanded, currentModuleId, onAreaClick }: {
  area: NavArea;
  active: boolean;
  expanded: boolean;
  currentModuleId: string | null;
  onAreaClick: (area: NavArea) => void;
}) {
  const Icon = area.icon;
  const hover = useHover<HTMLElement>();
  const single = area.modules.length === 1;
  const highlighted = active || expanded;
  const icon = (
    <DockIcon label={area.label} active={highlighted}>
      <Icon size={17} strokeWidth={highlighted ? 2.1 : 1.7} style={{ color: highlighted ? "var(--text-title)" : "var(--icon)", transition: "color 0.2s" }} />
    </DockIcon>
  );

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex items-center justify-center" {...hover.bind}>
        {single ? (
          <Link ref={hover.ref as RefObject<HTMLAnchorElement>} href={area.modules[0].href} aria-label={area.label} aria-current={active ? "page" : undefined} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30">
            {icon}
          </Link>
        ) : (
          <button
            ref={hover.ref as RefObject<HTMLButtonElement>}
            type="button"
            onClick={() => onAreaClick(area)}
            aria-label={area.label}
            aria-expanded={expanded}
            className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            {icon}
          </button>
        )}
        <DockTooltip label={area.label} anchorRef={hover.ref} visible={hover.hovered && !expanded} />
      </div>

      <AnimatePresence initial={false}>
        {expanded && !single && (
          <motion.div
            key="modules"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: { height: SPRING, opacity: { duration: 0.2 } } }}
            exit={{ height: 0, opacity: 0, transition: { height: { duration: 0.22, ease: [0.4, 0, 0.2, 1] }, opacity: { duration: 0.12 } } }}
            className="overflow-hidden"
          >
            <motion.ul
              aria-label={`Módulos de ${area.label}`}
              initial="hidden"
              animate="visible"
              exit="hidden"
              variants={{ visible: { transition: { staggerChildren: 0.035, delayChildren: 0.05 } }, hidden: { transition: { staggerChildren: 0.02, staggerDirection: -1 } } }}
              className="relative mx-auto my-1.5 flex w-[44px] flex-col items-center gap-0.5 rounded-[14px] py-1.5"
              style={{ background: "var(--hover)", border: "1px solid var(--glass-border)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05)" }}
            >
              {area.modules.map((mod) => (
                <DockModule key={mod.id} mod={mod} current={currentModuleId === mod.id} />
              ))}
            </motion.ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DockModule({ mod, current }: { mod: NavModule; current: boolean }) {
  const Icon = mod.icon;
  const hover = useHover<HTMLAnchorElement>();
  return (
    <motion.li
      variants={{
        hidden: { opacity: 0, y: -8, scale: 0.6, filter: "blur(4px)" },
        visible: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transition: { type: "spring", stiffness: 520, damping: 26 } },
      }}
      className="relative"
      {...hover.bind}
    >
      <Link ref={hover.ref} href={mod.href} aria-label={mod.label} aria-current={current ? "page" : undefined} className="block rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30">
        <DockIcon label={mod.label} active={current} size={32}>
          {current && (
            <motion.span layoutId="dock-module-current" className="absolute inset-0 rounded-[10px]" style={{ background: "var(--choice-active-bg)" }} transition={SPRING} />
          )}
          <Icon size={15} strokeWidth={current ? 2.1 : 1.8} style={{ color: current ? "var(--text-title)" : "var(--icon)", position: "relative", zIndex: 1 }} />
        </DockIcon>
      </Link>
      <DockTooltip label={mod.label} anchorRef={hover.ref} visible={hover.hovered} />
    </motion.li>
  );
}

// ─── Busca, tema e saída ──────────────────────────────────────────────────────

function DockSearchButton() {
  const hover = useHover<HTMLButtonElement>();
  return (
    <div className="relative flex items-center justify-center" {...hover.bind}>
      <motion.button
        ref={hover.ref}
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
      <DockTooltip label="Buscar  ⌘K" anchorRef={hover.ref} visible={hover.hovered} />
    </div>
  );
}

function DockThemeToggle() {
  const theme = useGlobalStore((s) => s.theme);
  const toggleTheme = useGlobalStore((s) => s.toggleTheme);
  const hover = useHover<HTMLButtonElement>();
  const isLight = theme === "light";
  return (
    <div className="relative flex items-center justify-center" {...hover.bind}>
      <motion.button
        ref={hover.ref}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.91 }}
        transition={{ type: "spring", stiffness: 400, damping: 22 }}
        onClick={toggleTheme}
        aria-label={isLight ? "Mudar para tema escuro" : "Mudar para tema claro"}
        className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-transparent transition-colors hover:border-[var(--glass-border)] hover:bg-[var(--hover)]"
      >
        {isLight ? <Moon size={17} strokeWidth={1.7} style={{ color: "var(--icon)" }} /> : <Sun size={17} strokeWidth={1.7} style={{ color: "rgba(255,255,255,0.35)" }} />}
      </motion.button>
      <DockTooltip label={isLight ? "Tema escuro" : "Tema claro"} anchorRef={hover.ref} visible={hover.hovered} />
    </div>
  );
}

function DockLogoutItem({ onSignOut, isSigningOut }: { onSignOut: () => void; isSigningOut: boolean }) {
  const hover = useHover<HTMLButtonElement>();
  return (
    <div className="relative flex items-center justify-center" {...hover.bind}>
      <motion.button
        ref={hover.ref}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.91 }}
        transition={{ type: "spring", stiffness: 400, damping: 22 }}
        onClick={onSignOut}
        disabled={isSigningOut}
        aria-label="Sair da conta"
        className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-transparent transition-colors hover:border-red-500/15 hover:bg-red-500/10 disabled:opacity-40"
      >
        {isSigningOut ? <User size={17} strokeWidth={1.7} className="animate-pulse" style={{ color: "var(--icon)" }} /> : <LogOut size={17} strokeWidth={1.7} style={{ color: "var(--icon)" }} />}
      </motion.button>
      <DockTooltip label="Sair" anchorRef={hover.ref} visible={hover.hovered} />
    </div>
  );
}

// ─── Dock ─────────────────────────────────────────────────────────────────────

export function Dock() {
  const pathname = usePathname();
  const router = useRouter();
  const isModalOpen = useGlobalStore((s) => s.modalCount > 0);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [search, setSearch] = useState("");

  const { member, isOwner } = useCurrentMember();
  const canvasMode = useGlobalStore((s) => s.canvasMode);

  // useMemo deve ficar ANTES de qualquer early return para não violar a regra dos hooks
  const areas = useMemo(() => visibleAreas({ isOwner, member }), [member, isOwner]);
  const activeAreaId = areaForLocation(pathname, search, areas);
  const currentModuleId = moduleForLocation(pathname, search, areas)?.mod.id ?? null;
  const [expanded, setExpanded] = useState<NavAreaId | null>(activeAreaId);

  // A aba (?tab=) não muda o pathname: relê a busca a cada rota. A área da rota abre sozinha.
  useEffect(() => { setSearch(window.location.search); }, [pathname]);
  useEffect(() => { setExpanded(activeAreaId); }, [activeAreaId]);

  // Não renderiza nada no modo canvas (editor full-screen)
  if (canvasMode) return null;

  async function handleSignOut() {
    setIsSigningOut(true);
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  }

  function handleAreaClick(area: NavArea) {
    if (expanded === area.id) { setExpanded(null); return; }
    setExpanded(area.id);
    if (activeAreaId !== area.id) router.push(area.modules[0].href);
  }

  return (
    <motion.aside
      initial={{ x: 0, opacity: 1 }}
      animate={isModalOpen ? { x: -12, opacity: 0, pointerEvents: "none" as const } : { x: 0, opacity: 1, pointerEvents: "auto" as const }}
      transition={{ duration: isModalOpen ? 0.24 : 0.4, ease: isModalOpen ? "easeIn" : "easeOut" }}
      aria-label="Navegação principal"
      className="hidden md:flex fixed left-3 top-3 bottom-3 z-50 w-[58px] flex-col items-center rounded-[22px]"
      style={{
        background: "var(--dock-bg)",
        backdropFilter: "blur(24px) saturate(160%)",
        WebkitBackdropFilter: "blur(24px) saturate(160%)",
        border: "1px solid var(--glass-border)",
        boxShadow: "var(--dock-shadow)",
      }}
    >
      <div className="flex shrink-0 items-center justify-center pb-3 pt-5">
        <Link href="/" aria-label="Ir para o dashboard geral" className="group flex h-9 w-9 items-center justify-center focus-visible:outline-none">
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

      <nav className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto overflow-x-hidden py-3 [scrollbar-width:none]">
        <motion.div layout transition={SPRING} className="flex flex-col items-center gap-1">
          {areas.map((area) => (
            <DockArea
              key={area.id}
              area={area}
              active={activeAreaId === area.id}
              expanded={expanded === area.id}
              currentModuleId={currentModuleId}
              onAreaClick={handleAreaClick}
            />
          ))}
        </motion.div>
      </nav>

      <div style={{ width: 28, height: 1, background: "var(--glass-border)", flexShrink: 0 }} />

      <div className="flex shrink-0 items-center justify-center pb-1.5 pt-1.5">
        <DockThemeToggle />
      </div>

      <div className="flex shrink-0 items-center justify-center pb-5 pt-1.5">
        <DockLogoutItem onSignOut={handleSignOut} isSigningOut={isSigningOut} />
      </div>
    </motion.aside>
  );
}
