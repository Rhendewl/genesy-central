"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSelectedLayoutSegments } from "next/navigation";
import { KeyRound, LogOut, MessageCircle } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { useMembrosHref } from "./MembrosBase";

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase() || "G";
}

export function MembrosTopNav({
  nomeArea,
  nomeUsuario,
  linkSuporte,
  preview = false,
}: {
  nomeArea: string;
  nomeUsuario: string;
  linkSuporte: string | null;
  preview?: boolean;
}) {
  const href = useMembrosHref();
  const segments = useSelectedLayoutSegments();
  const atual = segments[0] ?? "";
  const [menuAberto, setMenuAberto] = useState(false);
  const [rolou, setRolou] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setRolou(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuAberto) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuAberto(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuAberto]);

  async function sair() {
    await getSupabaseClient().auth.signOut({ scope: "local" }).catch(() => undefined);
    await fetch("/api/membros/aluno/sessao", { method: "DELETE" }).catch(() => undefined);
    window.location.assign(href("/entrar"));
  }

  const links = [
    { key: "", label: "Início", path: "/" },
    { key: "formacoes", label: "Formações", path: "/formacoes" },
  ];
  const ativo = (key: string) => (key === "" ? atual === "" : atual === key || (key === "formacoes" && ["aula", "modulo", "curso"].includes(atual)));

  return (
    <header
      className="sticky top-0 z-20 transition-[background,border-color,backdrop-filter] duration-300"
      style={{
        background: rolou ? "rgba(5,6,7,0.72)" : "transparent",
        borderBottom: `1px solid ${rolou ? "rgba(255,255,255,0.07)" : "transparent"}`,
        backdropFilter: rolou ? "blur(18px)" : "none",
        WebkitBackdropFilter: rolou ? "blur(18px)" : "none",
      }}
    >
      <div className="mx-auto flex h-[68px] max-w-[1320px] items-center gap-4 px-5 sm:px-10 lg:px-16">
        <Link href={href("/")} className="flex shrink-0 items-center gap-3" aria-label={nomeArea}>
          <img src="/genesy-logo.svg" alt="Genesy" className="h-[18px] w-auto" draggable={false} />
          <span className="hidden border-l border-white/15 pl-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--mb-steel)] md:inline">
            {nomeArea.replace(/^genesy\s*/i, "") || "Academy"}
          </span>
        </Link>

        <nav className="ml-2 flex items-center gap-1 sm:ml-6" aria-label="Navegação da área de membros">
          {links.map((link) => (
            <Link key={link.key} href={href(link.path)} className="mb-nav-link" data-active={ativo(link.key)}>
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
          {linkSuporte && (
            <a href={linkSuporte} target="_blank" rel="noreferrer" className="mb-pill !hidden sm:!inline-flex">
              <MessageCircle size={14} /> Grupo e suporte
            </a>
          )}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuAberto((value) => !value)}
              className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-[linear-gradient(140deg,#2a3238,#0d1012)] text-xs font-bold tracking-wide text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:border-white/30"
              aria-haspopup="menu"
              aria-expanded={menuAberto}
              aria-label="Menu da conta"
            >
              {iniciais(nomeUsuario)}
            </button>
            {menuAberto && (
              <div role="menu" className="absolute right-0 top-12 w-60 overflow-hidden rounded-2xl border border-white/12 p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl" style={{ background: "rgba(10,12,14,0.94)" }}>
                <div className="px-3 py-2.5">
                  <p className="truncate text-sm font-semibold text-white">{nomeUsuario}</p>
                  <p className="text-[11px] text-[var(--mb-steel)]">{preview ? "Administrador (visualização)" : "Aluno"}</p>
                </div>
                <div className="my-1 h-px bg-white/10" />
                <Link role="menuitem" href={href("/conta")} onClick={() => setMenuAberto(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-[var(--mb-soft)] transition hover:bg-white/5 hover:text-white">
                  <KeyRound size={15} /> Minha conta e senha
                </Link>
                {linkSuporte && (
                  <a role="menuitem" href={linkSuporte} target="_blank" rel="noreferrer" className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-[var(--mb-soft)] transition hover:bg-white/5 hover:text-white sm:hidden">
                    <MessageCircle size={15} /> Grupo e suporte
                  </a>
                )}
                {preview ? (
                  <a role="menuitem" href="/area-de-membros" className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-[var(--mb-soft)] transition hover:bg-white/5 hover:text-white">
                    <LogOut size={15} /> Voltar ao painel
                  </a>
                ) : (
                <button role="menuitem" type="button" onClick={sair} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-[var(--mb-soft)] transition hover:bg-white/5 hover:text-white">
                  <LogOut size={15} /> Sair
                </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
