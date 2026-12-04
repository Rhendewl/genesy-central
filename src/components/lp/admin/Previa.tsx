"use client";

import { useEffect, useRef, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import type { LpConteudo, LpModelo } from "@/lib/lp/types";
import { Segmentos } from "@/components/aovivo/admin/ui";

const TELAS = { celular: { largura: 390, altura: 780 }, computador: { largura: 1280, altura: 800 } } as const;
type Tela = keyof typeof TELAS;

/** Prévia ao vivo do rascunho, num iframe com o tamanho real de celular ou computador. */
export function Previa({ modelo, conteudo, foco, onSecao }: { modelo: LpModelo; conteudo: LpConteudo; foco: { secao: string; vez: number } | null; onSecao: (secao: string) => void }) {
  const aoClicar = useRef(onSecao);
  aoClicar.current = onSecao;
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
      const d = e.data as { tipo?: string; secao?: string } | null;
      if (d?.tipo === "lp-previa-pronta") {
        pronto.current = true;
        enviar();
      }
      if (d?.tipo === "lp-previa-secao" && d.secao) aoClicar.current(d.secao);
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
    if (!foco || !pronto.current) return;
    quadro.current?.contentWindow?.postMessage({ tipo: "lp-foco", secao: foco.secao }, window.location.origin);
  }, [foco]);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => {
      const { largura, altura } = TELAS[tela];
      // Folga para o contorno e para a sombra do quadro não encostarem na borda.
      setEscala(Math.min(1, (el.clientWidth - 8) / largura, (el.clientHeight - 36) / altura));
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
        <span className="text-xs text-[var(--muted-foreground)]">
          <b className="font-semibold text-[var(--text-title)]">Prévia ao vivo.</b> Clique num bloco para editar.
        </span>
        <Segmentos
          valor={tela}
          onChange={setTela}
          opcoes={[
            { valor: "celular", rotulo: <span className="inline-flex items-center gap-1.5"><Smartphone size={13} /> Celular</span> },
            { valor: "computador", rotulo: <span className="inline-flex items-center gap-1.5"><Monitor size={13} /> Computador</span> },
          ]}
        />
      </div>
      <div ref={caixa} className="relative min-h-0 flex-1">
        <div className="absolute left-1/2 top-0 rounded-[26px] p-[1.5px]" style={{ width: largura * escala + 3, height: altura * escala + 3, transform: "translateX(-50%)", background: `linear-gradient(150deg, ${conteudo.cor} 0%, color-mix(in srgb, ${conteudo.cor} 30%, transparent) 26%, rgba(255,255,255,.1) 55%, color-mix(in srgb, ${conteudo.cor} 45%, transparent) 100%)`, boxShadow: `0 24px 60px -28px ${conteudo.cor}, 0 18px 44px -22px rgba(0,0,0,.55)` }}>
          <div className="h-full w-full rounded-[25px] bg-white" style={{ overflow: "clip", clipPath: "inset(0 round 25px)" }}>
          <iframe ref={quadro} src="/lp-previa" title="Prévia da landing page" style={{ width: largura, height: altura, border: 0, transform: `scale(${escala})`, transformOrigin: "0 0" }} />
          </div>
        </div>
      </div>
    </div>
  );
}
