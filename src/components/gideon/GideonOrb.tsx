"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { useGlobalStore } from "@/store";

// ─────────────────────────────────────────────────────────────────────────────
// GideonOrb
//
// O orbe do Gideon: estrela azul e cinco anéis prateados em proporção áurea
// dentro de um cristal fino (OrbeCristal, WebGL2). Três tamanhos:
//   botao     → botão flutuante (aparece em toda tela)
//   cabecalho → cabeçalho do painel
//   destaque  → abertura do chat, com interação
// "pensando" faz a estrela pulsar e acender os anéis enquanto o Gideon responde.
// Sem WebGL2, mostra um orbe estático em CSS.
// ─────────────────────────────────────────────────────────────────────────────

const OrbeCristal = dynamic(() => import("./OrbeCristal"), { ssr: false });

export const GIDEON_COR = "#25bbff";

// raio: quanto do quadro o cristal ocupa. Nos tamanhos pequenos ele encosta na borda.
const VARIANTES: Record<"botao" | "cabecalho" | "destaque", { raio: number; interativo: boolean }> = {
  botao: { raio: 0.98, interativo: true },
  cabecalho: { raio: 0.98, interativo: false },
  destaque: { raio: 0.94, interativo: true },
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
          "radial-gradient(circle at 50% 50%, rgba(255,255,255,0.98) 0%, rgba(190,220,255,0.9) 6%, rgba(77,140,255,0.45) 18%, rgba(77,140,255,0.12) 38%, transparent 60%)",
          "radial-gradient(circle at 50% 50%, transparent 52%, rgba(200,210,225,0.55) 54%, transparent 57%)",
          "radial-gradient(circle at 50% 50%, transparent 30%, rgba(200,210,225,0.45) 32%, transparent 35%)",
          "radial-gradient(ellipse 32% 12% at 36% 20%, rgba(255,255,255,0.55) 0%, transparent 70%)",
          "rgba(10,12,18,0.35)",
        ].join(", "),
        boxShadow: `inset 0 0 0 ${Math.max(1, size / 60)}px rgba(255,255,255,0.35)`,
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

  const v = VARIANTES[variante];
  return (
    <span aria-hidden="true" className={cn("inline-block flex-none", className)} style={quadro}>
      {pronto && (
        <OrbeCristal
          size={size}
          raio={v.raio}
          interativo={v.interativo}
          claro={theme === "light"}
          pensando={pensando}
          ativo={ativo}
        />
      )}
    </span>
  );
}
