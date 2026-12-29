"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { animate, motion, AnimatePresence, useMotionValue, useMotionValueEvent, useSpring } from "framer-motion";
import { useCelular } from "@/hooks/useCelular";
import { useGideonDockStore } from "@/store/gideon-dock";
import { GideonNoDock } from "@/components/gideon/GideonNoDock";
import { contornoDaCapsula, contornoLateral } from "@/lib/navigation/dock-contorno";
import { FioDoDock } from "./FioDoDock";
import { VidroDoDock } from "./VidroDoDock";
import "./dock-celular.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { LogOut, Search, Sun, Moon, User } from "lucide-react";
import { useGlobalStore } from "@/store";
import { getSupabaseClient } from "@/lib/supabase";
import { useCurrentMember } from "@/context/CurrentMemberContext";
import { areaForLocation, moduleForLocation, visibleAreas, type NavArea, type NavAreaId, type NavModule } from "@/lib/navigation/areas";
import { openCommandMenu } from "@/components/layout/CommandMenu";

// ─────────────────────────────────────────────────────────────────────────────
// Dock do computador
//
// Só ícones. Clicar numa área abre os módulos dela numa cápsula que nasce do próprio
// dock, para a direita, numa forma só (fusão); o nome do módulo sob o mouse aparece num
// balão de vidro acima do ícone, sem mover os outros.
// Fecha ao escolher, ao clicar fora ou com Esc. Áreas de um módulo só abrem direto.
// O Gideon (administradores) fica num recorte da barra, igual ao dock do celular.
// ─────────────────────────────────────────────────────────────────────────────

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

// ─── Área e módulos da cápsula ────────────────────────────────────────────────

function DockArea({ area, active, expanded, onAreaClick }: { area: NavArea; active: boolean; expanded: boolean; onAreaClick: (area: NavArea) => void }) {
  const Icon = area.icon;
  const hover = useHover<HTMLElement>();
  const single = area.modules.length === 1;
  const on = active || expanded;
  const icon = (
    <DockIcon label={area.label} active={on && !expanded}>
      <Icon size={17} strokeWidth={on ? 2.1 : 1.7} style={{ color: on ? "var(--text-title)" : "var(--icon)", transition: "color 0.2s" }} />
    </DockIcon>
  );
  const foco = "block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30";
  return (
    <div className="relative flex items-center justify-center" {...hover.bind}>
      {single
        ? <Link ref={hover.ref as RefObject<HTMLAnchorElement>} href={area.modules[0].href} aria-label={area.label} aria-current={active ? "page" : undefined} className={foco}>{icon}</Link>
        : <button ref={hover.ref as RefObject<HTMLButtonElement>} type="button" onClick={() => onAreaClick(area)} aria-label={area.label} aria-expanded={expanded} className={foco}>{icon}</button>}
      <DockTooltip label={area.label} anchorRef={hover.ref} visible={hover.hovered && !expanded} />
    </div>
  );
}

/** Nome do módulo num balão de vidro acima do ícone: os ícones não saem do lugar. */
function DockBalao({ label, anchorRef, visible }: { label: string; anchorRef: RefObject<HTMLElement | null>; visible: boolean }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (!visible || !anchorRef.current) return;
    const r = anchorRef.current.getBoundingClientRect();
    setPos({ top: r.top - 10, left: r.left + r.width / 2 });
  }, [anchorRef, visible]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {visible && pos && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 2 }}
          transition={{ duration: 0.12, ease: "easeOut" }}
          className="pointer-events-none fixed z-[70]"
          style={{ top: pos.top, left: pos.left }}
        >
          {/* O framer-motion escreve o transform deste nó; o deslocamento do balão fica no filho. */}
          <div className="dock-balao">
            <span className="dock-tooltip dock-balao-corpo">{label}</span>
            <span className="dock-tooltip dock-balao-seta" aria-hidden />
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function DockModule({ mod, current, aceso, sobre, ordem, onHover, onIr }: { mod: NavModule; current: boolean; aceso: boolean; sobre: boolean; ordem: number; onHover: (id: string) => void; onIr: () => void }) {
  const Icon = mod.icon;
  const ref = useRef<HTMLAnchorElement>(null);
  return (
    <li className="dk-cascata" data-eixo="x" style={{ animationDelay: `${0.05 + ordem * 0.04}s` }}>
      <Link ref={ref} href={mod.href} aria-label={mod.label} aria-current={current ? "page" : undefined} onClick={onIr} onMouseEnter={() => onHover(mod.id)} onFocus={() => onHover(mod.id)}
        className="relative flex h-[34px] w-[34px] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        style={{ background: aceso ? "var(--dk-ativo)" : "transparent", color: aceso ? "var(--text-title)" : "var(--icon)", transition: "background .2s, color .2s" }}>
        <Icon size={16} strokeWidth={aceso ? 2.1 : 1.8} className="flex-none" />
        {current && <span aria-hidden className="absolute bottom-[3px] left-1/2 h-[3px] w-[3px] -translate-x-1/2 rounded-full" style={{ background: "var(--text-title)", opacity: 0.7 }} />}
      </Link>
      <DockBalao label={mod.label} anchorRef={ref} visible={sobre} />
    </li>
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

const LARGURA = 58;
const PASSO = 42;
const ORBE = 62;
const RECORTE = 38;

export function Dock() {
  const pathname = usePathname();
  const router = useRouter();
  const isModalOpen = useGlobalStore((s) => s.modalCount > 0);
  const canvasMode = useGlobalStore((s) => s.canvasMode);
  const oferta = useGideonDockStore((s) => !!s.gideon?.aceso);
  const celular = useCelular();
  const { member, isOwner } = useCurrentMember();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [search, setSearch] = useState("");
  const areas = useMemo(() => visibleAreas({ isOwner, member }), [member, isOwner]);
  const activeAreaId = areaForLocation(pathname, search, areas);
  const currentModuleId = moduleForLocation(pathname, search, areas)?.mod.id ?? null;
  const temGideon = isOwner === true || member?.role === "admin";

  // ── Cápsula: `aberta` é a escolhida; `mostrada` continua na tela enquanto ela se recolhe ──
  const [aberta, setAberta] = useState<NavAreaId | null>(null);
  const [mostrada, setMostrada] = useState<NavAreaId | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const abertura = useMotionValue(0);
  const largura = useSpring(0, { stiffness: 420, damping: 36 });
  const [k, setK] = useState(0);
  const [conteudo, setConteudo] = useState(0);
  useMotionValueEvent(abertura, "change", setK);
  useMotionValueEvent(largura, "change", setConteudo);

  const raiz = useRef<HTMLElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const orbe = useRef<HTMLDivElement>(null);
  const itens = useRef<HTMLUListElement>(null);
  const [medidas, setMedidas] = useState({ altura: 0, primeira: 0, gideon: 0 });
  // Tela baixa (notebook com zoom): tira logo e tema para o Gideon não encostar nos ícones.
  const baixa = medidas.altura > 0 && medidas.altura < 610;
  const montado = !canvasMode && celular === false;

  // A aba (?tab=) não muda o pathname: relê a busca a cada rota.
  useEffect(() => { setSearch(window.location.search); setAberta(null); }, [pathname]);

  useLayoutEffect(() => {
    if (!montado) return;
    const medir = () => {
      const r = raiz.current, l = lista.current;
      if (!r || !l) return;
      const topo = r.getBoundingClientRect().top, g = orbe.current?.getBoundingClientRect();
      const meio = g ? g.top - topo + g.height / 2 : 0;
      setMedidas({ altura: r.offsetHeight, primeira: l.getBoundingClientRect().top - topo + 19, gideon: meio });
      document.documentElement.style.setProperty("--gideon-y", `${topo + (meio || r.offsetHeight * 0.65)}px`);
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [montado, areas, temGideon, baixa]);

  useEffect(() => {
    if (aberta) {
      abertura.jump(0);
      setMostrada(aberta);
      setSobre(null);
      const anima = animate(abertura, 1, { type: "spring", stiffness: 300, damping: 27 });
      return () => anima.stop();
    }
    const anima = animate(abertura, 0, { duration: 0.2, ease: [0.4, 0, 0.2, 1], onComplete: () => setMostrada(null) });
    return () => anima.stop();
  }, [aberta, abertura]);

  // A cápsula acompanha o conteúdo (largura fixa: o nome do módulo sai num balão acima do ícone).
  useLayoutEffect(() => {
    const el = itens.current;
    if (!el) return;
    largura.jump(el.offsetWidth);
    const tamanho = new ResizeObserver(() => largura.set(el.offsetWidth));
    tamanho.observe(el);
    return () => tamanho.disconnect();
  }, [mostrada, largura]);

  useEffect(() => {
    if (!aberta) return;
    const fora = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberta(null); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAberta(null); };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", tecla); };
  }, [aberta]);

  // Não renderiza no modo canvas (editor em tela cheia) nem no celular, que tem o próprio dock
  if (!montado) return null;

  async function handleSignOut() {
    setIsSigningOut(true);
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  }

  const indice = areas.findIndex((a) => a.id === mostrada);
  const area = indice < 0 ? null : areas[indice];
  const y = medidas.primeira + Math.max(0, indice) * PASSO;
  const ate = area ? Math.max(0, k) * (conteudo + 10) : 0;
  const recorte = temGideon && medidas.gideon ? { y: medidas.gideon, raio: RECORTE } : null;
  const contorno = medidas.altura ? contornoLateral(LARGURA, medidas.altura, recorte, area ? { y, ate } : null) : "";

  return (
    <motion.aside
      ref={raiz}
      initial={{ x: 0, opacity: 1 }}
      animate={isModalOpen ? { x: -12, opacity: 0, pointerEvents: "none" as const } : { x: 0, opacity: 1, pointerEvents: "auto" as const }}
      transition={{ duration: isModalOpen ? 0.24 : 0.4, ease: isModalOpen ? "easeIn" : "easeOut" }}
      aria-label="Navegação principal"
      className="dk-cores fixed bottom-3 left-3 top-3 z-50 hidden w-[58px] flex-col items-center md:flex"
    >
      {contorno && (
        <>
          <VidroDoDock largura={LARGURA} altura={medidas.altura} canto={22} recorteX={recorte && LARGURA / 2} recorteY={recorte?.y ?? 0} raio={RECORTE} contorno={ate ? contornoLateral(LARGURA, medidas.altura, recorte, null) : contorno} />
          {ate > 1 && <div className="dk-vidro dk-vidro-liso" style={{ left: LARGURA, top: y - 44, width: ate, height: 88, clipPath: `path("${contornoDaCapsula(ate, 44)}")` }} />}
          <FioDoDock id="dock" d={contorno} w={LARGURA} h={medidas.altura} gideon={recorte && { x: LARGURA / 2, y: recorte.y }} oferta={oferta}
            realce={ate > 4 ? { topo: y - 23, base: y + 23, area: `inset(-10px ${-ate - 10}px -10px ${LARGURA + 1}px)`, forca: Math.min(1, ate / 60) } : null} />
        </>
      )}

      {!baixa && (
        <div className="relative flex shrink-0 items-center justify-center pb-3 pt-5">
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
      )}

      <div className={`relative ${baixa ? "pt-2" : ""}`}><DockSearchButton /></div>
      <div className="relative" style={{ width: 28, height: 1, background: "var(--glass-border)", flexShrink: 0, marginTop: 10 }} />

      <nav className="relative flex w-full shrink-0 flex-col items-center py-3">
        <div ref={lista} className="flex flex-col items-center gap-1">
          {areas.map((a) => (
            <DockArea key={a.id} area={a} active={activeAreaId === a.id} expanded={mostrada === a.id} onAreaClick={(v) => setAberta((atual) => (atual === v.id ? null : v.id))} />
          ))}
        </div>
      </nav>

      {area && (
        <div className="absolute overflow-hidden" style={{ left: LARGURA, top: y - 23, width: ate, height: 46, borderRadius: "0 23px 23px 0", opacity: aberta ? 1 : Math.max(0, k), pointerEvents: aberta ? "auto" : "none" }}>
          <ul ref={itens} key={area.id} aria-label={`Módulos de ${area.label}`} onMouseLeave={() => setSobre(null)} className="flex h-[46px] w-max items-center gap-0.5">
            {area.modules.map((mod, i) => (
              <DockModule key={mod.id} mod={mod} ordem={i} current={currentModuleId === mod.id} aceso={sobre ? sobre === mod.id : currentModuleId === mod.id} sobre={!!aberta && sobre === mod.id} onHover={setSobre} onIr={() => setAberta(null)} />
            ))}
          </ul>
        </div>
      )}

      <div className="min-h-[14px] flex-1" />
      {temGideon && <div ref={orbe} className="relative flex-none" style={{ width: ORBE, height: ORBE }}><GideonNoDock tamanho={ORBE} antes={() => setAberta(null)} /></div>}
      <div className="min-h-[14px] flex-[1.5]" />

      <div className="relative" style={{ width: 28, height: 1, background: "var(--glass-border)", flexShrink: 0 }} />
      {!baixa && <div className="relative flex shrink-0 items-center justify-center pt-1.5"><DockThemeToggle /></div>}
      <div className={`relative flex shrink-0 items-center justify-center pt-2 ${baixa ? "pb-2" : "pb-5"}`}><DockLogoutItem onSignOut={handleSignOut} isSigningOut={isSigningOut} /></div>
    </motion.aside>
  );
}
