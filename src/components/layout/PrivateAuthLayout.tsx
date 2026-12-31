"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";
import { useGlobalStore } from "@/store";
import { ROTA_ACESSO_PAUSADO } from "@/lib/acesso-pausado";
import { Dock }             from "./Dock";
import { DockCelular }      from "./DockCelular";
import { TopoCelular }      from "./TopoCelular";
import { prepararCores, prepararFundo } from "@/lib/troca-de-tema";
import { aplicarPapel, lerPapel, PADRAO, papelGuardado } from "@/lib/papel-de-parede";
import { FundoEmVideo } from "./FundoEmVideo";
import { LentesDaTela } from "./LentesDaTela";
import { CommandMenu } from "./CommandMenu";
import { GideonLauncher } from "@/components/gideon/GideonLauncher";

// ─────────────────────────────────────────────────────────────────────────────
// AuthLayout
//
// Responsabilidade única: decidir se o Dock é exibido.
//  - Não autenticado → só {children} (tela de login limpa)
//  - Autenticado     → {children} + <Dock /> + padding-bottom para liberar espaço
//
// Observa mudanças de sessão em tempo real via onAuthStateChange,
// então o Dock some/aparece instantaneamente no login/logout sem refresh.
// ─────────────────────────────────────────────────────────────────────────────

export function PrivateAuthLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const canvasMode = useGlobalStore((s) => s.canvasMode);
  const theme = useGlobalStore((s) => s.theme);
  const [session, setSession] = useState<Session | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    const supabase = getSupabaseClient();

    // Lê a sessão atual (via cookie — sem round-trip ao servidor)
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setIsChecking(false);
    });

    // Mantém em sincronia com login/logout
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setIsChecking(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const isAuthenticated = !isChecking && !!session;
  const isPortalPage   = pathname?.startsWith("/portal/")  ?? false;
  const isConvitePage  = pathname?.startsWith("/convite/") ?? false;
  // Papel de parede escolhido em Configurações: na hora, o guardado no aparelho; depois, o atual.
  useEffect(() => {
    aplicarPapel(papelGuardado());
    if (!isAuthenticated) return;
    fetch("/api/papel-de-parede").then(r => (r.ok ? r.json() : null)).then(d => { if (d?.papel) aplicarPapel(lerPapel(d.papel)); }).catch(() => {});
  }, [isAuthenticated]);

  // Com a tela já calma, deixa pronto o que a troca de tema usa, para ela não engasgar.
  const [outroFundo, setOutroFundo] = useState(false);
  useEffect(() => {
    if (!isAuthenticated || outroFundo) return;
    const t = window.setTimeout(() => {
      prepararCores();
      void prepararFundo(theme === "light" ? "dark" : "light").then(() => setOutroFundo(true));
    }, 3500);
    return () => window.clearTimeout(t);
  }, [isAuthenticated, outroFundo, theme]);

  const isFormPage     = pathname?.startsWith("/form/")    ?? false;
  const isAgendarPage  = pathname?.startsWith("/agendar/") ?? false;
  const isCommercialCollectionPage = pathname?.startsWith("/analise-comercial/") || pathname?.startsWith("/coleta/");
  const isVgvFormPage = pathname?.startsWith("/venda/") ?? false;
  // Palco das apresentações ocupa a tela toda (a lista em /apresentacoes mantém o Dock).
  const isApresentacaoPalco = pathname?.startsWith("/apresentacoes/") ?? false;
  const showDock = isAuthenticated && !isPortalPage && !isConvitePage && !isFormPage && !isAgendarPage && !isCommercialCollectionPage && !isVgvFormPage && !isApresentacaoPalco && pathname !== ROTA_ACESSO_PAUSADO;

  // Mobile: folga da barra do topo e do dock (--topo-celular e --dock-espaco em globals.css)
  // Desktop: left padding for the dock sidebar; no top padding needed
  const mainClass = showDock && !canvasMode
    ? "min-h-dvh pt-[calc(var(--topo-celular)+0.5rem)] pb-[var(--dock-espaco)] md:pb-0 md:pt-0 md:pl-[80px]"
    : "min-h-dvh";

  return (
    <>
      {isAuthenticated && !isAgendarPage && !isVgvFormPage && (
        // Mantém o plano visual atrás do conteúdo no mesmo contexto de composição. O índice
        // negativo faz o Chromium do PWA ignorar esta camada quando um card aplica backdrop-filter.
        <div className="app-background-layer" aria-hidden="true">
          {/* O claro fica por cima e aparece conforme --tema-claro (troca-de-tema.ts). */}
          <div style={{ backgroundImage: outroFundo || theme !== "light" ? `var(--papel-escuro, url('${PADRAO.escuro}'))` : undefined }}>
            {showDock && !canvasMode && <FundoEmVideo tema="escuro" />}
          </div>
          <div className="claro" style={{ backgroundImage: outroFundo || theme === "light" ? `var(--papel-claro, url('${PADRAO.claro}'))` : undefined }}>
            {showDock && !canvasMode && <FundoEmVideo tema="claro" />}
          </div>
        </div>
      )}

      <main className={`${mainClass} relative z-10`}>
        {showDock && !canvasMode && <TopoCelular />}
        {children}
      </main>

      {showDock && <LentesDaTela />}
      {showDock && <Dock />}
      {showDock && <DockCelular />}
      {showDock && <CommandMenu />}
      {showDock && !canvasMode && (
        <Suspense fallback={null}>
          <GideonLauncher />
        </Suspense>
      )}
    </>
  );
}
