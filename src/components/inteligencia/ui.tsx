"use client";

import { motion } from "framer-motion";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const brl = (v: number | null | undefined, casas?: number) => v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: casas ?? (Math.abs(v) < 100 ? 2 : 0), minimumFractionDigits: casas ?? (Math.abs(v) < 100 ? 2 : 0) });
export const pct = (v: number | null | undefined, sinal = false) => v == null ? "—" : `${sinal && v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
export const num = (v: number | null | undefined) => v == null ? "—" : v.toLocaleString("pt-BR");

/** Escala de calor do mapa: azul (frio) → ciano → amarelo → laranja → vermelho (quente). */
const ESCALA: Array<[number, number, number]> = [[39, 163, 255], [39, 242, 230], [234, 179, 8], [254, 123, 74], [239, 68, 68]];
export function corCalor(t: number | null | undefined, alpha = 1) {
  if (t == null || !Number.isFinite(t)) return null;
  const x = Math.max(0, Math.min(100, t)) / 25, i = Math.min(3, Math.floor(x)), f = x - i;
  const c = ESCALA[i].map((v, j) => Math.round(v + (ESCALA[i + 1][j] - v) * f));
  return `rgba(${c.join(",")},${alpha})`;
}
export const GRADIENTE_CALOR = "linear-gradient(90deg, #27a3ff, #27f2e6, #eab308, #fe7b4a, #ef4444)";

export function nomeTemperatura(t: number | null | undefined) {
  if (t == null) return "Sem dado de preço";
  return t >= 80 ? "Muito quente" : t >= 60 ? "Quente" : t >= 40 ? "Morno" : t >= 20 ? "Frio" : "Muito frio";
}

export function Card({ children, className, style, as: Tag = "section", ...rest }: { children: ReactNode; className?: string; style?: CSSProperties; as?: "section" | "div" | "aside" | "article"; "aria-label"?: string }) {
  return (
    <Tag className={cn("flex min-w-0 flex-col gap-4 rounded-2xl border p-4 sm:p-5", className)} style={{ borderColor: "var(--glass-border)", background: "var(--glass-bg-soft)", ...style }} {...rest}>
      {children}
    </Tag>
  );
}

export function Titulo({ titulo, sub, direita }: { titulo: ReactNode; sub?: ReactNode; direita?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold sm:text-base" style={{ color: "var(--text-title)" }}>{titulo}</h2>
        {sub && <p className="mt-0.5 text-xs" style={{ color: "var(--muted-foreground)" }}>{sub}</p>}
      </div>
      {direita}
    </div>
  );
}

export function Kpi({ rotulo, valor, nota, tom }: { rotulo: string; valor: ReactNode; nota?: ReactNode; tom?: "alerta" | "positivo" }) {
  const alerta = tom === "alerta";
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border p-4" style={{ borderColor: alerta ? "rgba(254,123,74,.4)" : "var(--glass-border)", background: alerta ? "rgba(254,123,74,.08)" : "var(--glass-bg-soft)" }}>
      <span className="text-xs" style={{ color: alerta ? "#fe7b4a" : "var(--muted-foreground)" }}>{rotulo}</span>
      <span className="truncate text-2xl font-bold tabular-nums sm:text-[26px]" style={{ color: "var(--text-title)" }}>{valor}</span>
      {nota && <span className="text-xs leading-snug" style={{ color: tom === "positivo" ? "#22c55e" : "var(--text-body)" }}>{nota}</span>}
    </div>
  );
}

export function Barra({ rotulo, valor, largura, cor = "var(--accent-blue)", nota, delay = 0 }: { rotulo: ReactNode; valor: ReactNode; largura: number; cor?: string; nota?: ReactNode; delay?: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span style={{ color: "var(--text-subtitle)" }}>{rotulo}</span>
        <span className="shrink-0 font-semibold tabular-nums" style={{ color: "var(--text-title)" }}>{valor}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full" style={{ background: "var(--hover)" }}>
        <motion.div className="h-full rounded-full" style={{ background: cor }} initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, largura))}%` }} transition={{ duration: 0.8, delay, ease: [0.2, 0.8, 0.2, 1] }} />
      </div>
      {nota && <span className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{nota}</span>}
    </div>
  );
}

export function Porque({ titulo = "Por quê", children, cor = "#27a3ff" }: { titulo?: string; children: ReactNode; cor?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border p-3.5" style={{ borderColor: `${cor}59`, background: `${cor}14` }}>
      <span className="text-[11px] font-medium" style={{ color: cor }}>{titulo}</span>
      <span className="text-[13px] leading-relaxed" style={{ color: "var(--text-title)" }}>{children}</span>
    </div>
  );
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed p-4" style={{ borderColor: "var(--glass-border)" }}>
      <span className="text-[13px] font-semibold" style={{ color: "var(--text-title)" }}>{titulo}</span>
      <span className="text-xs leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{texto}</span>
      {acao}
    </div>
  );
}

export function Fonte({ children }: { children: ReactNode }) {
  return <p className="text-[11px] leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{children}</p>;
}

export function Selo({ children }: { children: ReactNode }) {
  return <span className="shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-medium" style={{ borderColor: "var(--glass-border)", color: "var(--text-subtitle)" }}>{children}</span>;
}
