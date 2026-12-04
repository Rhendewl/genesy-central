"use client";

import { useEffect, useState } from "react";
import { LpPagina } from "@/components/lp/publico/LpPagina";
import { ehModelo, normalizarConteudo, type LpConteudo, type LpModelo } from "@/lib/lp/types";

type Rascunho = { modelo: LpModelo; conteudo: LpConteudo };

/**
 * Prévia do editor (dentro de um iframe do painel). Recebe o rascunho por
 * mensagem da janela de fora, na mesma origem, e desenha a página sem enviar nada.
 */
export default function LpPrevia() {
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);

  useEffect(() => {
    function receber(e: MessageEvent) {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { tipo?: string; modelo?: unknown; conteudo?: unknown } | null;
      if (!d || d.tipo !== "lp-previa" || !ehModelo(d.modelo)) return;
      setRascunho({ modelo: d.modelo, conteudo: normalizarConteudo(d.conteudo, d.modelo) });
    }
    window.addEventListener("message", receber);
    window.parent?.postMessage({ tipo: "lp-previa-pronta" }, window.location.origin);
    return () => window.removeEventListener("message", receber);
  }, []);

  if (!rascunho) return <div className="lp-aviso" />;
  return <LpPagina slug="previa" modelo={rascunho.modelo} conteudo={rascunho.conteudo} previa />;
}
