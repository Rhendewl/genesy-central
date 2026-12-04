"use client";

import type { CSSProperties, ReactNode } from "react";
import { Loader2 } from "lucide-react";

// Peças visuais do módulo de landing pages, no padrão glass da plataforma:
// botões em cápsula, contorno em gradiente (nunca borda branca chapada),
// brilho colorido desfocado e etiquetas em vidro.

type Variante = "primario" | "acao" | "sucesso" | "vidro" | "perigo" | "fantasma";

const BASE = "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition duration-200 active:scale-[.97] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-title)]";
const TAMANHO = { sm: "h-8 px-3.5 text-xs", md: "h-9 px-4 text-[13px]", icone: "h-8 w-8 text-xs" } as const;

const ESTILO: Record<Variante, { classe: string; estilo: CSSProperties }> = {
  primario: { classe: "hover:brightness-110", estilo: { background: "var(--text-title)", color: "var(--background)" } },
  acao: { classe: "text-white hover:brightness-110", estilo: { background: "linear-gradient(135deg,#4f8df7,#7c6fe8)", boxShadow: "0 8px 22px -8px rgba(99,120,240,.75), inset 0 1px 0 rgba(255,255,255,.28)" } },
  sucesso: { classe: "text-white hover:brightness-110", estilo: { background: "linear-gradient(135deg,#22c55e,#059669)", boxShadow: "0 8px 22px -8px rgba(16,185,129,.8), inset 0 1px 0 rgba(255,255,255,.28)" } },
  vidro: {
    classe: "backdrop-blur-xl hover:brightness-125",
    estilo: { background: "color-mix(in srgb, var(--text-title) 8%, transparent)", color: "var(--text-title)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--text-title) 14%, transparent), inset 0 1px 0 color-mix(in srgb, #fff 10%, transparent)" },
  },
  perigo: { classe: "backdrop-blur-xl hover:brightness-125", estilo: { background: "rgba(239,68,68,.12)", color: "#f87171", boxShadow: "inset 0 0 0 1px rgba(239,68,68,.32)" } },
  fantasma: { classe: "hover:bg-[var(--hover)]", estilo: { color: "var(--muted-foreground)" } },
};

interface BotaoProps {
  variante?: Variante;
  tamanho?: keyof typeof TAMANHO;
  icone?: ReactNode;
  carregando?: boolean;
  children?: ReactNode;
  className?: string;
  /** Com href vira link (abre em nova aba se `externo`). */
  href?: string;
  externo?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  title?: string;
  "aria-label"?: string;
}

export function Botao({ variante = "vidro", tamanho = "sm", icone, carregando, children, className = "", href, externo, disabled, onClick, title, ...resto }: BotaoProps) {
  const v = ESTILO[variante];
  const classe = `${BASE} ${TAMANHO[tamanho]} ${v.classe} ${className}`;
  const dentro = (
    <>
      {carregando ? <Loader2 size={13} className="animate-spin" /> : icone}
      {children}
    </>
  );
  if (href) {
    return (
      <a href={href} target={externo ? "_blank" : undefined} rel={externo ? "noreferrer" : undefined} className={`${classe} ${disabled ? "pointer-events-none opacity-40" : ""}`} style={v.estilo} title={title} aria-label={resto["aria-label"]} aria-disabled={disabled}>
        {dentro}
      </a>
    );
  }
  return (
    <button type="button" className={classe} style={v.estilo} disabled={disabled || carregando} onClick={onClick} title={title} aria-label={resto["aria-label"]}>
      {dentro}
    </button>
  );
}

/**
 * Contorno de 1px em gradiente (a cor nasce num canto e some), o mesmo dos
 * cartões de pasta da plataforma. O pai precisa ser `relative` e ter o raio.
 */
export function Contorno({ cor, forte = false }: { cor: string; forte?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1]"
      style={{
        borderRadius: "inherit",
        padding: forte ? 1.5 : 1,
        background: `radial-gradient(140% 120% at 0% 0%, ${cor} 0%, color-mix(in srgb, ${cor} 55%, transparent) 22%, color-mix(in srgb, ${cor} 14%, transparent) 44%, transparent 62%), radial-gradient(90% 90% at 100% 100%, color-mix(in srgb, ${cor} 38%, transparent) 0%, transparent 55%), linear-gradient(color-mix(in srgb, var(--text-title) 10%, transparent), color-mix(in srgb, var(--text-title) 10%, transparent))`,
        WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
        WebkitMaskComposite: "xor",
        mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
      }}
    />
  );
}

type Canto = "topo-esquerda" | "topo-direita" | "topo" | "base-direita";
const CENTRO: Record<Canto, string> = { "topo-esquerda": "0% 0%", "topo-direita": "100% 0%", topo: "50% 0%", "base-direita": "100% 100%" };

/**
 * Brilho de cor que nasce num canto do cartão. É um gradiente (não um elemento
 * desfocado), preso ao raio do próprio cartão: não vaza pelas quinas nem
 * depende de recorte. O pai precisa ser `relative` e ter o raio.
 */
export function Brilho({ cor, canto = "topo-esquerda", opacidade = 0.3, alcance = 62 }: { cor: string; canto?: Canto; opacidade?: number; alcance?: number }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{ borderRadius: "inherit", opacity: opacidade, background: `radial-gradient(${alcance}% ${alcance * 1.5}% at ${CENTRO[canto]}, ${cor} 0%, color-mix(in srgb, ${cor} 45%, transparent) 38%, transparent 100%)` }}
    />
  );
}

/** Etiqueta de estado em vidro (desfoca o que está atrás, inclusive a foto do cartão). */
export function EtiquetaEstado({ noAr, className = "" }: { noAr: boolean; className?: string }) {
  const cor = noAr ? "#34d399" : "#cbd5e1";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${className}`}
      style={{
        color: noAr ? "#6ee7b7" : "#e2e8f0",
        background: noAr ? "rgba(6,78,59,.55)" : "rgba(15,23,42,.55)",
        boxShadow: `inset 0 0 0 1px ${noAr ? "rgba(52,211,153,.5)" : "rgba(255,255,255,.22)"}, 0 6px 18px -6px ${noAr ? "rgba(16,185,129,.7)" : "rgba(0,0,0,.6)"}`,
        backdropFilter: "blur(14px) saturate(160%)",
        WebkitBackdropFilter: "blur(14px) saturate(160%)",
      }}
    >
      <span className="relative flex h-1.5 w-1.5">
        {noAr && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-70" style={{ background: cor }} />}
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: cor, boxShadow: noAr ? `0 0 8px ${cor}` : undefined }} />
      </span>
      {noAr ? "No ar" : "Rascunho"}
    </span>
  );
}

/** Cor estável por texto (pasta sem cor própria ganha sempre a mesma). */
const CORES = ["#4a8fd4", "#7c6fe8", "#d65f8c", "#e39a3b", "#39a879", "#5ba8b5", "#9b70c9", "#e4572e"];
export function corDoTexto(texto: string): string {
  let h = 0;
  for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) >>> 0;
  return CORES[h % CORES.length];
}
