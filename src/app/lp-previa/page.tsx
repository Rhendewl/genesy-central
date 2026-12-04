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
      const d = e.data as { tipo?: string; modelo?: unknown; conteudo?: unknown; secao?: string } | null;
      if (d?.tipo === "lp-foco" && typeof d.secao === "string") {
        // O painel abriu um bloco: rola até ele e destaca por um instante.
        const alvo = document.querySelector<HTMLElement>(`[data-lp-secao="${d.secao.replace(/[^a-z]/g, "")}"]`);
        if (!alvo) return;
        // window.scrollTo (e não scrollIntoView): o segundo também rola as caixas da
        // janela de fora e tirava o quadro do lugar na prévia de computador.
        window.scrollTo({ top: alvo.getBoundingClientRect().top + window.scrollY - 8, behavior: "smooth" });
        alvo.dataset.lpFoco = "true";
        window.setTimeout(() => delete alvo.dataset.lpFoco, 1400);
        return;
      }
      if (!d || d.tipo !== "lp-previa" || !ehModelo(d.modelo)) return;
      setRascunho({ modelo: d.modelo, conteudo: normalizarConteudo(d.conteudo, d.modelo) });
    }
    // Clique num bloco da prévia abre o mesmo bloco no painel.
    function clicar(e: MouseEvent) {
      const secao = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-lp-secao]")?.dataset.lpSecao;
      if (secao) window.parent?.postMessage({ tipo: "lp-previa-secao", secao }, window.location.origin);
    }
    document.addEventListener("click", clicar);
    window.addEventListener("message", receber);
    window.parent?.postMessage({ tipo: "lp-previa-pronta" }, window.location.origin);
    return () => {
      window.removeEventListener("message", receber);
      document.removeEventListener("click", clicar);
    };
  }, []);

  if (!rascunho) return <div className="lp-aviso" />;
  return (
    <div className="lp-previa">
      <LpPagina slug="previa" modelo={rascunho.modelo} conteudo={rascunho.conteudo} previa />
    </div>
  );
}
