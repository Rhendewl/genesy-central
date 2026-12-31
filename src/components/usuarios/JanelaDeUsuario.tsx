"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { useModalOpen } from "@/hooks/useModalOpen";

/** Moldura das janelas de usuário: título e rodapé fixos, rolagem só no miolo e página travada atrás. */
export function JanelaDeUsuario({ titulo, subtitulo, largura, onClose, rodape, children }: {
  titulo: string;
  subtitulo: string;
  largura: string;
  onClose: () => void;
  rodape: ReactNode;
  children: ReactNode;
}) {
  useModalOpen(true);
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const aoTeclar = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.body.style.overflow = anterior;
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4">
      <motion.div className="lc-modal-backdrop absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div
        role="dialog" aria-modal="true" aria-label={titulo}
        initial={{ opacity: 0, scale: 0.97, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
        className={`lc-modal-panel relative flex h-[min(680px,calc(100dvh-24px))] w-full flex-col overflow-hidden rounded-2xl ${largura}`}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-[17px] font-bold text-[var(--text-title)]">{titulo}</h2>
            <p className="mt-0.5 truncate text-xs text-[var(--muted-foreground)]">{subtitulo}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[var(--muted-foreground)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--text-title)]">
            <X size={16} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
        <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-[var(--border)] px-5 py-4 sm:flex-row sm:justify-end sm:px-6 [&>button]:w-full sm:[&>button]:w-auto">{rodape}</footer>
      </motion.div>
    </div>,
    document.body,
  );
}
