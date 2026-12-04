"use client";

// Contador de espectadores do modo de demonstração. O número é calculado no
// navegador pela mesma função determinística em todos os aparelhos (semente =
// sessão, tempo = relógio do servidor), então todos veem o mesmo valor e
// recarregar a página não reinicia a contagem. Nada é gravado.
import { useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { coresEtiqueta, espectadoresSimulados, proximaAtualizacaoEm, type AudienciaSimulada } from "@/lib/aovivo/audiencia";

export function useEspectadoresSimulados(p: {
  cfg: AudienciaSimulada | null;
  semente: string;
  inicioMs: number;
  duracaoSeg: number;
  /** Diferença entre o relógio do servidor e o do aparelho (ms). */
  offsetRef: React.MutableRefObject<number>;
}): number | null {
  const { cfg, semente, inicioMs, duracaoSeg, offsetRef } = p;
  const [valor, setValor] = useState<number | null>(null);
  const chave = cfg ? JSON.stringify(cfg) : "";
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;

  useEffect(() => {
    const atual = cfgRef.current;
    if (!atual) {
      setValor(null);
      return;
    }
    let id = 0;
    const calcular = () => {
      const parametros = { cfg: atual, semente, inicioMs, duracaoTransmissaoSeg: duracaoSeg, agoraMs: Date.now() + offsetRef.current };
      setValor(espectadoresSimulados(parametros));
      // Próximo cálculo no momento da próxima atualização (intervalos variáveis).
      const espera = Math.min(15, Math.max(0.4, proximaAtualizacaoEm(parametros) + 0.05));
      id = window.setTimeout(calcular, espera * 1000);
    };
    calcular();
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(id);
      calcular();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [chave, semente, inicioMs, duracaoSeg, offsetRef]);

  return valor;
}

/** Selo ao lado do indicador "ao vivo" da sala pública. Sempre identifica a audiência como simulada. */
export function ContadorEspectadores({
  valor,
  cfg,
  tema = "claro",
}: {
  valor: number;
  /** Cores escolhidas no painel (opcional). */
  cfg?: Pick<AudienciaSimulada, "cor_tag_claro" | "cor_tag_escuro" | "cor_texto_claro" | "cor_texto_escuro"> | null;
  tema?: "claro" | "escuro";
}) {
  const numero = valor.toLocaleString("pt-BR");
  // Fundo preenchido quando há cor escolhida; o texto sempre fica legível (coresEtiqueta troca cores com pouco contraste).
  const cores = cfg ? coresEtiqueta(cfg, tema) : null;
  const estiloEtiqueta = cores?.fundo
    ? { background: cores.fundo, borderColor: cores.fundo, borderStyle: "solid" as const, color: cores.texto }
    : { borderColor: cores?.texto ?? "var(--av-muted)", color: cores?.texto ?? "var(--av-muted)" };
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-semibold"
      style={{ color: "var(--av-text)" }}
      title="Audiência simulada · modo de demonstração"
    >
      <Users size={14} aria-hidden="true" style={{ color: "var(--av-muted)" }} />
      <span className="tabular-nums">{numero}</span>
      <span className="sr-only">espectadores,</span>
      <span
        className="rounded-sm border border-dashed px-1 text-[9.5px] font-bold uppercase leading-[15px] tracking-wide"
        style={estiloEtiqueta}
      >
        Simulado
        <span className="sr-only"> (modo de demonstração)</span>
      </span>
    </span>
  );
}
