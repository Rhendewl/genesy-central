"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";
import { useGlobalStore } from "@/store";
import { Dock }             from "./Dock";
import { MobileNavigation } from "./MobileNavigation";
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
  const isFormPage     = pathname?.startsWith("/form/")    ?? false;
  const isAgendarPage  = pathname?.startsWith("/agendar/") ?? false;
  const isCommercialCollectionPage = pathname?.startsWith("/analise-comercial/") || pathname?.startsWith("/coleta/");
  const isVgvFormPage = pathname?.startsWith("/venda/") ?? false;
  // Palco das apresentações ocupa a tela toda (a lista em /apresentacoes mantém o Dock).
  const isApresentacaoPalco = pathname?.startsWith("/apresentacoes/") ?? false;
  // O Início usa fundo liso: a imagem disputava atenção com os números.
  const fundoLiso = pathname === "/";
  const showDock = isAuthenticated && !isPortalPage && !isConvitePage && !isFormPage && !isAgendarPage && !isCommercialCollectionPage && !isVgvFormPage && !isApresentacaoPalco;

  // Mobile: top padding for the fixed header (safe-area-top + 8px gap + 56px header = ~4.5rem)
  // Desktop: left padding for the dock sidebar; no top padding needed
  const mainClass = showDock && !canvasMode
    ? "min-h-dvh pt-[calc(env(safe-area-inset-top,0px)+4.5rem)] md:pt-0 md:pl-[80px]"
    : "min-h-dvh";

  return (
    <>
      {isAuthenticated && !isAgendarPage && !isVgvFormPage && (
        <div
          className="app-background-layer"
          aria-hidden="true"
          style={{
            position:           "fixed",
            inset:              0,
            // Mantém o plano visual atrás do conteúdo no mesmo contexto de
            // composição. O índice negativo faz o Chromium do PWA ignorar
            // esta camada quando um card aplica backdrop-filter.
            zIndex:             0,
            pointerEvents:      "none",
            backgroundColor:    fundoLiso ? (theme === "light" ? "#eceff3" : "#050607") : undefined,
            backgroundImage:    fundoLiso ? "none" : theme === "light" ? "url('/bg-genesy-light.png')" : "url('/bg-genesy-dark.png')",
            backgroundSize:     "cover",
            backgroundPosition: "center",
            backgroundRepeat:   "no-repeat",
            opacity:            1,
          }}
        />
      )}

      <main className={`${mainClass} relative z-10`}>
        {children}
      </main>

      {showDock && <Dock />}
      {showDock && <MobileNavigation />}
      {showDock && <CommandMenu />}
      {showDock && !canvasMode && (
        <Suspense fallback={null}>
          <GideonLauncher />
        </Suspense>
      )}
    </>
  );
}
