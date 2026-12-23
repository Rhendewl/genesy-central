"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { CheckSquare, HandCoins, LayoutTemplate, Plus, Presentation, Send, UserPlus, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NAV_AREAS, canSeeModule, type NavAccess } from "@/lib/navigation/areas";

/** Atalhos de criação; cada um só aparece para quem pode ver o módulo. */
const ATALHOS: Array<{ modulo: string; rotulo: string; href: string; icone: LucideIcon }> = [
  { modulo: "crm", rotulo: "Lead", href: "/crm", icone: UserPlus },
  { modulo: "apresentacoes", rotulo: "Apresentação", href: "/apresentacoes", icone: Presentation },
  { modulo: "landing-pages", rotulo: "Landing page", href: "/landing-pages", icone: LayoutTemplate },
  { modulo: "whatsapp", rotulo: "Disparo", href: "/whatsapp?aba=disparos", icone: Send },
  { modulo: "financeiro", rotulo: "Recebimento", href: "/financeiro?tab=receitas", icone: HandCoins },
];
const MODULOS = new Map(NAV_AREAS.flatMap(area => area.modules.map(m => [m.id, m] as const)));
const LARGURA = 220;

export function Criar({ acesso, novaTarefa }: { acesso: NavAccess; novaTarefa: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [montado, setMontado] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const botao = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => setMontado(true), []);
  useEffect(() => {
    if (!aberto) return;
    menu.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setAberto(false); botao.current?.querySelector("button")?.focus(); }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const itens = Array.from(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
      const atual = itens.indexOf(document.activeElement as HTMLElement);
      itens[(atual + (e.key === "ArrowDown" ? 1 : -1) + itens.length) % itens.length]?.focus();
    };
    const fechar = () => setAberto(false);
    document.addEventListener("keydown", tecla);
    window.addEventListener("resize", fechar);
    return () => { document.removeEventListener("keydown", tecla); window.removeEventListener("resize", fechar); };
  }, [aberto]);

  const alternar = () => {
    const r = botao.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 8, left: Math.max(12, r.right - LARGURA) });
    setAberto(v => !v);
  };
  const visiveis = acesso.isOwner === null ? [] : ATALHOS.filter(a => { const m = MODULOS.get(a.modulo); return !!m && canSeeModule(m, acesso); });
  const item = "flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[13.5px] font-medium outline-none transition-colors hover:bg-[var(--hover)] focus-visible:bg-[var(--hover)]";

  return (
    <>
      <span ref={botao} className="inline-flex flex-none"><Button onClick={alternar} icon={<Plus />} signature size="medium" aria-haspopup="menu" aria-expanded={aberto}>Criar</Button></span>
      {montado && createPortal(
        <AnimatePresence>
          {aberto && (
            <>
              <div className="fixed inset-0" style={{ zIndex: 9998 }} onClick={() => setAberto(false)} />
              <motion.div
                ref={menu}
                role="menu"
                aria-label="Criar"
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="inicio ini-cartao ini-menu fixed p-1.5"
                style={{ position: "fixed", top: pos.top, left: pos.left, width: LARGURA, zIndex: 9999, transformOrigin: "top right" }}
              >
                <button type="button" role="menuitem" className={item} onClick={() => { setAberto(false); novaTarefa(); }}><CheckSquare size={16} style={{ color: "var(--ini-link)" }} />Tarefa</button>
                {visiveis.map(({ rotulo, href, icone: Icone }) => (
                  <Link key={rotulo} href={href} role="menuitem" className={item} onClick={() => setAberto(false)}><Icone size={16} style={{ color: "var(--ini-link)" }} />{rotulo}</Link>
                ))}
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
