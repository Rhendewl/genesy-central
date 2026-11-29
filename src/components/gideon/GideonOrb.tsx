"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { useGlobalStore } from "@/store";
import type { StrandsProps } from "./Strands";

// ─────────────────────────────────────────────────────────────────────────────
// GideonOrb
//
// O orbe do Gideon: esfera de vidro com faixas de luz (Strands, React Bits,
// WebGL2). Três tamanhos:
//   botao     → botão flutuante (aparece em toda tela)
//   cabecalho → cabeçalho do painel
//   destaque  → abertura do chat, com interação
// "pensando" faz a luz "falar" enquanto o Gideon responde.
// Sem WebGL2, mostra um orbe estático em CSS.
// ─────────────────────────────────────────────────────────────────────────────

const Strands = dynamic(() => import("./Strands"), { ssr: false });

export const GIDEON_COR = "#25bbff";

// Visual de referência (React Bits, Strands): luz azul e branca, sempre aberta,
// com mais refração e dispersão na borda do vidro.
const BASE: StrandsProps = {
  colors: ["#ffffff", "#ffffff", "#25bbff", "#ffffff", "#00deff", "#6bafff", "#4f7fff"],
  speed: 1.75,
  amplitude: 1.55,
  waviness: 2.2,
  energy: 0.97,
  thickness: 0.4,
  spread: 1.35,
  glow: 1.95,
  taper: 1.05,
  saturation: 1.45,
  scale: 1.25,
  refraction: 1.25,
  rim: 1.1,
  dispersion: 1.75,
  clear: true,
};

// O vidro ocupa 0,84 do quadro com glassSize 1; 1,18 faz ele encostar na borda.
// Nos tamanhos pequenos a linha fica um pouco mais grossa para não sumir.
const VARIANTES: Record<"botao" | "cabecalho" | "destaque", StrandsProps> = {
  botao: { ...BASE, glassSize: 1.18, thickness: 0.7, interactive: true, clickPulse: false },
  cabecalho: { ...BASE, glassSize: 1.18, thickness: 0.8, interactive: false, clickPulse: false, intro: false },
  destaque: { ...BASE, glassSize: 1.05, interactive: true, clickPulse: true },
};

let webgl2: boolean | null = null;
function temWebgl2() {
  if (webgl2 === null) {
    try {
      webgl2 = !!document.createElement("canvas").getContext("webgl2");
    } catch {
      webgl2 = false;
    }
  }
  return webgl2;
}

/** Orbe estático em CSS: fallback sem WebGL2. */
export function GideonOrbStatic({ size, className }: { size: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block flex-none rounded-full", className)}
      style={{
        width: size,
        height: size,
        background: [
          "radial-gradient(ellipse 45% 18% at 55% 58%, rgba(255,255,255,0.95) 0%, rgba(37,187,255,0.6) 45%, transparent 75%)",
          "radial-gradient(ellipse 70% 22% at 40% 66%, rgba(79,127,255,0.75) 0%, transparent 70%)",
          "radial-gradient(ellipse 50% 22% at 50% 42%, rgba(255,255,255,0.35) 0%, transparent 70%)",
          "#0a0a0c",
        ].join(", "),
        boxShadow: `inset 0 0 0 ${Math.max(1, size / 40)}px rgba(255,255,255,0.28), inset 0 0 ${size / 8}px rgba(255,255,255,0.12)`,
      }}
    />
  );
}

interface Props {
  variante: keyof typeof VARIANTES;
  /** Diâmetro do quadro em px. */
  size: number;
  pensando?: boolean;
  /** Com false, o orbe fica parado no último quadro até voltar a ser ativo. Padrão: true. */
  ativo?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function GideonOrb({ variante, size, pensando = false, ativo = true, className, style }: Props) {
  const theme = useGlobalStore(s => s.theme);
  const [pronto, setPronto] = useState<boolean | null>(null);
  useEffect(() => setPronto(temWebgl2()), []);

  const redondo = variante !== "destaque";
  const quadro: CSSProperties = {
    width: size,
    height: size,
    position: "relative",
    borderRadius: redondo ? "50%" : 0,
    overflow: redondo ? "hidden" : "visible",
    ...style,
  };

  if (pronto === false) {
    const interno = Math.round(size * (redondo ? 1 : 0.88));
    return (
      <span aria-hidden="true" className={cn("inline-flex flex-none items-center justify-center", className)} style={quadro}>
        <GideonOrbStatic size={interno} />
      </span>
    );
  }

  const props = VARIANTES[variante];
  return (
    <span aria-hidden="true" className={cn("inline-block flex-none", className)} style={quadro}>
      {pronto && (
        <Strands
          {...props}
          lightMode={theme === "light"}
          paused={!ativo && !pensando}
          listening={pensando}
          speed={(props.speed ?? 1) * (pensando ? 1.5 : 1)}
        />
      )}
    </span>
  );
}
