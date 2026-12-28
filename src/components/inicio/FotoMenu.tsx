"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut, Moon, Settings, Sun, User } from "lucide-react";
import { useGlobalStore } from "@/store";
import { getSupabaseClient } from "@/lib/supabase";

/** Foto no topo do Início, no celular: perfil, configurações, tema e sair. */
export function FotoMenu({ name, avatarUrl, verConfiguracoes }: { name: string | null; avatarUrl: string | null; verConfiguracoes: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const claro = useGlobalStore(s => s.theme) === "light";
  const trocarTema = useGlobalStore(s => s.toggleTheme);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", tecla); };
  }, [aberto]);

  async function sair() {
    setSaindo(true);
    await getSupabaseClient().auth.signOut();
    router.push("/auth");
    router.refresh();
  }

  const linha = "flex h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-[14.5px] font-medium active:bg-[var(--hover)] disabled:opacity-50";
  return (
    <div ref={raiz} className="relative flex-none md:hidden">
      <button type="button" aria-label="Perfil e configurações" aria-haspopup="menu" aria-expanded={aberto} onClick={() => setAberto(v => !v)}
        className="flex h-[38px] w-[38px] items-center justify-center overflow-hidden rounded-full text-xs font-semibold"
        style={{ background: "var(--primary)", color: "#fff", boxShadow: "0 0 0 1px var(--glass-border)" }}>
        {avatarUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
          : (name ?? "?").trim().slice(0, 1).toUpperCase()}
      </button>
      <AnimatePresence>
        {aberto && (
          <motion.div role="menu" aria-label="Perfil e configurações"
            initial={{ opacity: 0, y: -8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="ini-cartao ini-menu w-[224px] p-1.5" style={{ position: "absolute", left: 0, top: 46, zIndex: 40, transformOrigin: "top left", color: "var(--text-title)" }}>
            <Link role="menuitem" href="/configuracoes/meu-perfil" className={linha}><User size={18} style={{ color: "var(--icon)" }} />Meu perfil</Link>
            {verConfiguracoes && <Link role="menuitem" href="/configuracoes" className={linha}><Settings size={18} style={{ color: "var(--icon)" }} />Configurações</Link>}
            <button role="menuitem" type="button" className={linha} onClick={trocarTema}>{claro ? <Moon size={18} style={{ color: "var(--icon)" }} /> : <Sun size={18} style={{ color: "var(--icon)" }} />}{claro ? "Tema escuro" : "Tema claro"}</button>
            <button role="menuitem" type="button" className={linha} disabled={saindo} onClick={() => void sair()}><LogOut size={18} style={{ color: "var(--icon)" }} />{saindo ? "Saindo..." : "Sair da conta"}</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
