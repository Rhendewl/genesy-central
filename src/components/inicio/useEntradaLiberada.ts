"use client";

import { useEffect, useState } from "react";

const EVENTO_ABERTURA_SAIU = "genesy:abertura-saiu"; // ver PlatformLoaderVisual
const LIMITE_MS = 3800;

/**
 * Segura a animação de entrada enquanto a abertura da plataforma cobre a tela
 * (só no primeiro acesso da sessão). Sem isso a entrada tocaria escondida.
 */
export function useEntradaLiberada() {
  const [liberada, setLiberada] = useState(false);
  useEffect(() => {
    let coberta = !!document.getElementById("gl-overlay");
    try { coberta ||= !sessionStorage.getItem("genesy-loaded"); } catch { /* sem storage, vale só o que está na tela */ }
    if (!coberta) { setLiberada(true); return; }
    const liberar = () => setLiberada(true);
    window.addEventListener(EVENTO_ABERTURA_SAIU, liberar);
    const limite = window.setTimeout(liberar, LIMITE_MS);
    return () => { window.removeEventListener(EVENTO_ABERTURA_SAIU, liberar); window.clearTimeout(limite); };
  }, []);
  return liberada;
}
