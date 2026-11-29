"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { useGlobalStore } from "@/store";
import type { CrystalizedBallProps } from "./CrystalizedBall";

// ─────────────────────────────────────────────────────────────────────────────
// GideonOrb
//
// O orbe do Gideon (CrystalizedBall, WebGL2). Três tamanhos:
//   botao   → botão flutuante: poucas partículas, sem interação (aparece em toda tela)
//   cabecalho → cabeçalho do painel
//   destaque  → abertura do chat, com o visual completo e interação
// "pensando" acelera e acende o orbe enquanto o Gideon responde.
// Sem WebGL2, mostra um orbe estático em CSS.
// ─────────────────────────────────────────────────────────────────────────────

const CrystalizedBall = dynamic(() => import("./CrystalizedBall"), { ssr: false });

export const GIDEON_COR = "#8fefff";

const BASE: CrystalizedBallProps = {
  preset: "eclipse",
  color: GIDEON_COR,
  crackle: 0,
  fill: 0.65,
  strands: 3,
  flares: 0.25,
  glow: 0.3,
  sparks: 0.35,
  motion: "orbit",
  particleShape: "round",
  depth: 0.35,
  twinkle: 0.8,
  haze: 1.5,
  dustSpeed: 0.65,
};

const VARIANTES: Record<"botao" | "cabecalho" | "destaque", CrystalizedBallProps> = {
  botao: { ...BASE, size: 0.88, particleCount: 1800, particleScale: 0.42, interactive: true, hoverStrength: 1, glow: 0.45, sparks: 0.2 },
  cabecalho: { ...BASE, size: 0.88, particleCount: 1000, particleScale: 0.4, interactive: false, glow: 0.45, sparks: 0.15 },
  destaque: { ...BASE, size: 0.82, particleCount: 14000, particleScale: 0.55, interactive: true, hoverStrength: 1 },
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

/** Orbe estático em CSS: fallback sem WebGL2 e avatar pequeno nas mensagens. */
export function GideonOrbStatic({ size, className }: { size: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block flex-none rounded-full", className)}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 50% 70%, ${GIDEON_COR}55 0%, ${GIDEON_COR}18 45%, transparent 70%), #060914`,
        boxShadow: `inset 0 0 0 ${Math.max(1, size / 28)}px ${GIDEON_COR}cc, 0 0 ${size / 4}px ${GIDEON_COR}55`,
      }}
    />
  );
}

interface Props {
  variante: keyof typeof VARIANTES;
  /** Diâmetro do quadro em px. */
  size: number;
  pensando?: boolean;
  /** Com false, o orbe fica parado (um quadro só) até voltar a ser ativo. Padrão: true. */
  ativo?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function GideonOrb({ variante, size, pensando = false, ativo = true, className, style }: Props) {
  const theme = useGlobalStore(s => s.theme);
  const [pronto, setPronto] = useState<boolean | null>(null);
  useEffect(() => setPronto(temWebgl2()), []);

  const fundo = theme === "light" && variante !== "destaque" ? "#ffffff" : variante === "destaque" ? "transparent" : "#060914";
  const quadro: CSSProperties = { width: size, height: size, position: "relative", borderRadius: variante === "destaque" ? 0 : "50%", overflow: "hidden", background: fundo, ...style };

  if (pronto === false) {
    return <span className={className} style={{ ...quadro, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "transparent" }}><GideonOrbStatic size={Math.round(size * 0.86)} /></span>;
  }

  const props = VARIANTES[variante];
  return (
    <span aria-hidden="true" className={cn("inline-block flex-none", className)} style={quadro}>
      {pronto && (
        <CrystalizedBall
          {...props}
          theme={theme === "light" ? "light" : "dark"}
          paused={!ativo && !pensando}
          speed={pensando ? 2.4 : 1}
          dustSpeed={(props.dustSpeed ?? 0.65) * (pensando ? 2.2 : 1)}
          crackle={pensando ? 0.55 : props.crackle}
          sparks={pensando ? 0.9 : props.sparks}
          glow={pensando ? (props.glow ?? 0.3) + 0.35 : props.glow}
        />
      )}
    </span>
  );
}
