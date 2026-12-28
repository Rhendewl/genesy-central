"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useGlobalStore } from "@/store";
import { DURACAO_ABERTURA, montarAbertura } from "./abertura/umaLinha";

// Páginas públicas (visitante externo, sem login) não devem exibir o splash
// da plataforma — são acessadas via link direto e o branding aqui é irrelevante.
const PUBLIC_PATH_PREFIXES = ["/simular/", "/form/", "/agendar/", "/analise-comercial/", "/coleta/"];
const LOADER_EXIT_AT_MS = Math.round(DURACAO_ABERTURA * 1000) - 100; // a saída começa no último respiro
const LOADER_REMOVE_AT_MS = LOADER_EXIT_AT_MS + 600;
/** Disparado quando a abertura começa a sair: a tela pode fazer a própria entrada. */
const EVENTO_ABERTURA_SAIU = "genesy:abertura-saiu";

export function PlatformLoaderVisual() {
  const pathname = usePathname();
  const theme = useGlobalStore((s) => s.theme);
  const isPublicPage = PUBLIC_PATH_PREFIXES.some((prefix) => pathname?.startsWith(prefix));

  const [visible,  setVisible]  = useState(false);
  const [exiting,  setExiting]  = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const temaRef = useRef(theme);
  temaRef.current = theme;
  const inicioRef = useRef<number | null>(null); // a animação não recomeça se o tema chegar depois

  useEffect(() => {
    if (isPublicPage) return;
    try {
      if (sessionStorage.getItem("genesy-loaded")) return;
      sessionStorage.setItem("genesy-loaded", "1");
    } catch {
      // O splash continua descartável mesmo quando o navegador bloqueia storage.
    }
    const startedAt = Date.now();
    setVisible(true);

    const finishIfExpired = () => {
      const elapsed = Date.now() - startedAt;
      if (elapsed >= LOADER_REMOVE_AT_MS) setVisible(false);
      else if (elapsed >= LOADER_EXIT_AT_MS) setExiting(true);
    };
    const t1 = window.setTimeout(() => {
      setExiting(true);
      window.dispatchEvent(new Event(EVENTO_ABERTURA_SAIU));
    }, LOADER_EXIT_AT_MS);
    const t2 = window.setTimeout(() => setVisible(false), LOADER_REMOVE_AT_MS);
    document.addEventListener("visibilitychange", finishIfExpired);
    window.addEventListener("focus", finishIfExpired);
    window.addEventListener("pageshow", finishIfExpired);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      document.removeEventListener("visibilitychange", finishIfExpired);
      window.removeEventListener("focus", finishIfExpired);
      window.removeEventListener("pageshow", finishIfExpired);
    };
  }, [isPublicPage]);

  // A animação em si: um traço constrói a proporção áurea, a dobra no G, o nome.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!visible || !cv) return;
    const abertura = montarAbertura(cv, () => (temaRef.current === "light" ? "light" : "dark"));
    if (!abertura) return;
    const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (inicioRef.current == null) inicioRef.current = performance.now();
    const t0 = inicioRef.current;
    let raf = 0;
    const passo = () => {
      const t = calmo ? DURACAO_ABERTURA : (performance.now() - t0) / 1000;
      abertura.quadro(Math.min(t, DURACAO_ABERTURA));
      if (t < DURACAO_ABERTURA) raf = requestAnimationFrame(passo);
    };
    const redimensiona = () => { abertura.dimensiona(); abertura.quadro(Math.min((performance.now() - t0) / 1000, DURACAO_ABERTURA)); };
    window.addEventListener("resize", redimensiona);
    raf = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", redimensiona); };
  }, [visible]);

  if (!visible || isPublicPage) return null;

  return (
    <>
      <style>{`
        #gl-overlay {
          position: fixed;
          inset: 0;
          z-index: 9999;
          opacity: 1;
          transition: opacity 520ms cubic-bezier(0.4, 0, 0.2, 1);
          animation: gl-overlay-guard 5200ms steps(1, end) forwards;
        }
        #gl-overlay.gl-exit { opacity: 0; pointer-events: none; }
        #gl-overlay canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }

        /* Fail-safe: mesmo com timers suspensos pelo navegador/PWA, o overlay
           nunca pode continuar bloqueando a plataforma. */
        @keyframes gl-overlay-guard {
          0%, 99% { visibility: visible; }
          100% { visibility: hidden; pointer-events: none; }
        }
      `}</style>

      <div
        id="gl-overlay"
        className={exiting ? "gl-exit" : undefined}
        style={{ background: theme === "light" ? "#ffffff" : "#000000" }}
        onAnimationEnd={(event) => { if (event.currentTarget === event.target && event.animationName === "gl-overlay-guard") setVisible(false); }}
      >
        <canvas ref={canvasRef} aria-label="Genesy" role="img" />
      </div>
    </>
  );
}
