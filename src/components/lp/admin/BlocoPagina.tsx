"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, EyeOff, type LucideIcon } from "lucide-react";

type Estado = "ok" | "atencao" | "escondido";

const COR: Record<Estado, string> = { ok: "#34d399", atencao: "#f59e0b", escondido: "var(--muted-foreground)" };

/** Estado de um bloco de fotos: sem foto fica escondido (ou só com texto). */
export function estadoFotos(fotos: number, temTexto: boolean): { estado: Estado; aviso?: string } {
  if (fotos > 0) return { estado: "ok", aviso: `${fotos} ${fotos === 1 ? "foto" : "fotos"}` };
  return temTexto ? { estado: "atencao", aviso: "Sem fotos" } : { estado: "escondido" };
}

/**
 * Um bloco da página no editor: linha com número (a ordem em que aparece),
 * ícone, o que tem dentro e a situação; abre para editar. Só um fica aberto.
 */
export function BlocoPagina({
  id,
  numero,
  icone: Icone,
  titulo,
  resumo,
  estado,
  aviso,
  aberto,
  onAbrir,
  children,
}: {
  id: string;
  numero?: number;
  icone: LucideIcon;
  titulo: string;
  resumo: string;
  estado: Estado;
  aviso?: string;
  aberto: boolean;
  onAbrir: (id: string) => void;
  children: React.ReactNode;
}) {
  const raiz = useRef<HTMLElement>(null);
  // Ao abrir (inclusive por clique na prévia), traz o bloco para a tela.
  useEffect(() => {
    if (!aberto) return;
    const t = window.setTimeout(() => {
      const el = raiz.current;
      if (!el) return;
      const { top } = el.getBoundingClientRect();
      if (top < 130 || top > window.innerHeight * 0.6) window.scrollTo({ top: window.scrollY + top - 150, behavior: "smooth" });
    }, 260);
    return () => window.clearTimeout(t);
  }, [aberto]);
  return (
    <section ref={raiz} className="lc-card overflow-hidden rounded-2xl transition-shadow" style={{ boxShadow: aberto ? "0 0 0 1.5px var(--text-title)" : undefined }}>
      <button type="button" onClick={() => onAbrir(id)} aria-expanded={aberto} aria-controls={`bloco-${id}`} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[var(--hover)]">
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition" style={{ background: aberto ? "var(--text-title)" : "var(--hover)", color: aberto ? "var(--background)" : "var(--text-title)" }}>
          <Icone size={19} strokeWidth={1.75} />
          {numero !== undefined && (
            <span className="absolute -left-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-[var(--border)] bg-[var(--background)] px-1 text-[10px] font-bold tabular-nums text-[var(--text-title)]">{numero}</span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-[var(--text-title)]">{titulo}</span>
          <span className="block truncate text-xs text-[var(--muted-foreground)]">{resumo}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium" style={{ color: COR[estado] }}>
          {estado === "escondido" ? <EyeOff size={13} /> : <span className="h-1.5 w-1.5 rounded-full" style={{ background: COR[estado] }} />}
          <span className="hidden sm:inline">{estado === "escondido" ? "Não aparece na página" : (aviso ?? (estado === "ok" ? "Pronto" : "Falta conteúdo"))}</span>
        </span>
        <ChevronDown size={17} className="shrink-0 text-[var(--muted-foreground)] transition-transform duration-200" style={{ transform: aberto ? "rotate(180deg)" : "none" }} />
      </button>
      <AnimatePresence initial={false}>
        {aberto && (
          <motion.div id={`bloco-${id}`} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: [0.22, 0.8, 0.2, 1] }} style={{ overflow: "hidden" }}>
            <div className="space-y-4 border-t border-[var(--border)] px-4 pb-5 pt-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
