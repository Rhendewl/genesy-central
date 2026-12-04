"use client";

import { useEffect, useRef, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import type { LpConteudo, LpModelo } from "@/lib/lp/types";
import { Segmentos } from "@/components/aovivo/admin/ui";

const TELAS = { celular: { largura: 390, altura: 780 }, computador: { largura: 1280, altura: 800 } } as const;
type Tela = keyof typeof TELAS;

/** Prévia ao vivo do rascunho, num iframe com o tamanho real de celular ou computador. */
export function Previa({ modelo, conteudo }: { modelo: LpModelo; conteudo: LpConteudo }) {
  const [tela, setTela] = useState<Tela>("celular");
  const [escala, setEscala] = useState(1);
  const caixa = useRef<HTMLDivElement>(null);
  const quadro = useRef<HTMLIFrameElement>(null);
  const pronto = useRef(false);
  const atual = useRef({ modelo, conteudo });
  atual.current = { modelo, conteudo };

  function enviar() {
    quadro.current?.contentWindow?.postMessage({ tipo: "lp-previa", ...atual.current }, window.location.origin);
  }

  useEffect(() => {
    function receber(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.source !== quadro.current?.contentWindow) return;
      if ((e.data as { tipo?: string } | null)?.tipo === "lp-previa-pronta") {
        pronto.current = true;
        enviar();
      }
    }
    window.addEventListener("message", receber);
    return () => window.removeEventListener("message", receber);
  }, []);

  useEffect(() => {
    if (!pronto.current) return;
    const t = setTimeout(enviar, 120);
    return () => clearTimeout(t);
  }, [modelo, conteudo]);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => {
      const { largura, altura } = TELAS[tela];
      setEscala(Math.min(1, el.clientWidth / largura, el.clientHeight / altura));
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [tela]);

  const { largura, altura } = TELAS[tela];
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[var(--muted-foreground)]">Prévia do rascunho</span>
        <Segmentos
          valor={tela}
          onChange={setTela}
          opcoes={[
            { valor: "celular", rotulo: <span className="inline-flex items-center gap-1.5"><Smartphone size={13} /> Celular</span> },
            { valor: "computador", rotulo: <span className="inline-flex items-center gap-1.5"><Monitor size={13} /> Computador</span> },
          ]}
        />
      </div>
      <div ref={caixa} className="relative min-h-0 flex-1 overflow-hidden">
        <div className="absolute left-1/2 top-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-white shadow-2xl" style={{ width: largura * escala, height: altura * escala, transform: "translateX(-50%)" }}>
          <iframe ref={quadro} src="/lp-previa" title="Prévia da landing page" style={{ width: largura, height: altura, border: 0, transform: `scale(${escala})`, transformOrigin: "0 0" }} />
        </div>
      </div>
    </div>
  );
}
