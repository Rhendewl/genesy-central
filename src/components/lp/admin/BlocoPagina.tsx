"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, EyeOff, type LucideIcon } from "lucide-react";
import { Brilho, Contorno } from "./ui";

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
  cor,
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
  /** Cor do bloco: ícone, contorno em gradiente e brilho quando aberto. */
  cor: string;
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
    <section ref={raiz} className="glass-folder-card relative overflow-hidden rounded-[22px] border">
      <Contorno cor={aberto ? cor : "transparent"} forte={aberto} />
      {aberto && <Brilho cor={cor} className="-left-12 -top-16 h-44 w-44" opacidade={0.22} />}
      <button type="button" onClick={() => onAbrir(id)} aria-expanded={aberto} aria-controls={`bloco-${id}`} className="relative z-[2] flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[color-mix(in_srgb,var(--text-title)_4%,transparent)]">
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition" style={aberto ? { background: `linear-gradient(135deg, color-mix(in srgb, ${cor} 80%, #fff), ${cor})`, color: "#fff", boxShadow: `0 10px 22px -10px ${cor}, inset 0 1px 0 rgba(255,255,255,.35)` } : { background: `color-mix(in srgb, ${cor} 14%, transparent)`, color: cor }}>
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
          <motion.div className="relative z-[2]" id={`bloco-${id}`} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: [0.22, 0.8, 0.2, 1] }} style={{ overflow: "hidden" }}>
            <div className="relative z-[2] space-y-4 px-4 pb-5 pt-1">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
