"use client";

import { motion } from "framer-motion";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const brl = (v: number | null | undefined, casas?: number) => v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: casas ?? (Math.abs(v) < 100 ? 2 : 0), minimumFractionDigits: casas ?? (Math.abs(v) < 100 ? 2 : 0) });
export const pct = (v: number | null | undefined, sinal = false) => v == null ? "—" : `${sinal && v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
export const num = (v: number | null | undefined) => v == null ? "—" : v.toLocaleString("pt-BR");

/** Cores de cada pilar (abas, respostas, PDF). */
export const COR_PILAR = { onde: "#ef4444", oque: "#27a3ff", quem: "#a3e635", como: "#f59e0b" } as const;

/**
 * Escala de calor do mapa, saturada para separar bem os bairros:
 * azul-escuro (frio) → ciano → amarelo → laranja → vermelho (quente).
 */
const ESCALA: Array<[number, number, number]> = [[37, 99, 235], [6, 182, 212], [250, 204, 21], [249, 115, 22], [220, 38, 38]];
export function corCalor(t: number | null | undefined, alpha = 1) {
  if (t == null || !Number.isFinite(t)) return null;
  const x = Math.max(0, Math.min(100, t)) / 25, i = Math.min(3, Math.floor(x)), f = x - i;
  const c = ESCALA[i].map((v, j) => Math.round(v + (ESCALA[i + 1][j] - v) * f));
  return `rgba(${c.join(",")},${alpha})`;
}
export const GRADIENTE_CALOR = "linear-gradient(90deg, #2563eb, #06b6d4, #facc15, #f97316, #dc2626)";

/** Barra em gradiente: do tom translúcido ao tom cheio. */
export const gradiente = (cor: string) => `linear-gradient(90deg, color-mix(in srgb, ${cor} 28%, transparent), ${cor})`;

export function nomeTemperatura(t: number | null | undefined) {
  if (t == null) return "Sem dado de preço";
  return t >= 80 ? "Muito quente" : t >= 60 ? "Quente" : t >= 40 ? "Morno" : t >= 20 ? "Frio" : "Muito frio";
}

export function Card({ children, className, style, destaque, as: Tag = "section", ...rest }: { children: ReactNode; className?: string; style?: CSSProperties; destaque?: string; as?: "section" | "div" | "aside" | "article"; "aria-label"?: string }) {
  return (
    <Tag
      className={cn("relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border p-4", className)}
      style={{
        borderColor: destaque ? `color-mix(in srgb, ${destaque} 45%, var(--glass-border))` : "var(--glass-border)",
        background: destaque ? `radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, ${destaque} 13%, transparent), transparent 60%), var(--glass-bg-soft)` : "var(--glass-bg-soft)",
        ...style,
      }}
      {...rest}
    >
      {destaque && <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${destaque}, transparent)` }} />}
      {children}
    </Tag>
  );
}

export function Titulo({ titulo, sub, direita, icone }: { titulo: ReactNode; sub?: ReactNode; direita?: ReactNode; icone?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2.5">
        {icone}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold sm:text-[15px]" style={{ color: "var(--text-title)" }}>{titulo}</h2>
          {sub && <p className="mt-0.5 text-xs leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{sub}</p>}
        </div>
      </div>
      {direita}
    </div>
  );
}

/** Ícone num quadrado colorido, para títulos de cartões. */
export function Icone({ children, cor }: { children: ReactNode; cor: string }) {
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl" style={{ color: cor, background: `color-mix(in srgb, ${cor} 16%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${cor} 35%, transparent)` }}>
      {children}
    </span>
  );
}

export function Kpi({ rotulo, valor, nota, tom, cor }: { rotulo: string; valor: ReactNode; nota?: ReactNode; tom?: "alerta" | "positivo"; cor?: string }) {
  const alerta = tom === "alerta";
  const acento = alerta ? "#fe7b4a" : cor;
  return (
    <div className="relative flex min-w-0 flex-col gap-0.5 overflow-hidden rounded-2xl border px-4 py-3"
      style={{
        borderColor: acento ? `color-mix(in srgb, ${acento} 40%, var(--glass-border))` : "var(--glass-border)",
        background: acento ? `linear-gradient(160deg, color-mix(in srgb, ${acento} 12%, transparent), transparent 70%), var(--glass-bg-soft)` : "var(--glass-bg-soft)",
      }}>
      <span className="text-xs" style={{ color: alerta ? "#fe7b4a" : "var(--muted-foreground)" }}>{rotulo}</span>
      <span className="truncate text-xl font-bold tabular-nums sm:text-2xl" style={{ color: "var(--text-title)" }}>{valor}</span>
      {nota && <span className="text-xs leading-snug" style={{ color: tom === "positivo" ? "#22c55e" : "var(--text-body)" }}>{nota}</span>}
    </div>
  );
}

export function Barra({ rotulo, valor, largura, cor = "#27a3ff", nota, delay = 0, apagada }: { rotulo: ReactNode; valor: ReactNode; largura: number; cor?: string; nota?: ReactNode; delay?: number; apagada?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="min-w-0" style={{ color: "var(--text-subtitle)" }}>{rotulo}</span>
        <span className="shrink-0 font-semibold tabular-nums" style={{ color: "var(--text-title)" }}>{valor}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full" style={{ background: "var(--hover)" }}>
        <motion.div className="h-full rounded-full" style={{ background: apagada ? "color-mix(in srgb, var(--text-title) 22%, transparent)" : gradiente(cor), boxShadow: apagada ? undefined : `0 0 12px -2px color-mix(in srgb, ${cor} 60%, transparent)` }}
          initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, largura))}%` }} transition={{ duration: 0.8, delay, ease: [0.2, 0.8, 0.2, 1] }} />
      </div>
      {nota && <span className="text-[11px] leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{nota}</span>}
    </div>
  );
}

export function Porque({ titulo = "Por quê", children, cor = "#27a3ff" }: { titulo?: string; children: ReactNode; cor?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border px-3 py-2.5" style={{ borderColor: `${cor}59`, background: `linear-gradient(135deg, ${cor}1f, ${cor}08)` }}>
      <span className="text-[11px] font-semibold uppercase tracking-[.08em]" style={{ color: cor }}>{titulo}</span>
      <span className="text-[13px] leading-relaxed" style={{ color: "var(--text-title)" }}>{children}</span>
    </div>
  );
}

/**
 * A resposta do pilar em linguagem direta, no topo de cada aba: uma frase que
 * responde à pergunta, os números que a sustentam e o que fazer com isso.
 */
export function Resposta({ cor, pergunta, resposta, numeros, acao, rodape }: {
  cor: string;
  pergunta: string;
  resposta: ReactNode;
  numeros: Array<{ valor: ReactNode; rotulo: ReactNode }>;
  acao?: ReactNode;
  rodape?: ReactNode;
}) {
  return (
    <section aria-label={pergunta} className="relative overflow-hidden rounded-2xl border px-4 py-4 sm:px-5"
      style={{ borderColor: `color-mix(in srgb, ${cor} 45%, var(--glass-border))`, background: `radial-gradient(90% 140% at 0% 0%, color-mix(in srgb, ${cor} 20%, transparent), transparent 55%), radial-gradient(60% 120% at 100% 100%, color-mix(in srgb, ${cor} 8%, transparent), transparent 60%), var(--glass-bg-soft)` }}>
      <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: `linear-gradient(180deg, ${cor}, transparent)` }} />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-center lg:gap-6">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[.14em]" style={{ color: cor }}>{pergunta}</span>
          <p className="text-base font-semibold leading-snug sm:text-[17px]" style={{ color: "var(--text-title)" }}>{resposta}</p>
          {acao && <p className="text-[13px] leading-relaxed" style={{ color: "var(--text-subtitle)" }}><b style={{ color: cor }}>O que fazer: </b>{acao}</p>}
        </div>
        {numeros.length > 0 && (
          <dl className="grid min-w-0 grid-cols-3 gap-2 sm:gap-3">
            {numeros.map((n, i) => (
              <div key={i} className="flex min-w-0 flex-col gap-0.5 rounded-xl border px-3 py-2" style={{ borderColor: "var(--glass-border)", background: "color-mix(in srgb, var(--background) 35%, transparent)" }}>
                <dd className="text-base font-bold tabular-nums sm:text-lg" style={{ color: "var(--text-title)" }}>{n.valor}</dd>
                <dt className="text-[11px] leading-snug" style={{ color: "var(--muted-foreground)" }}>{n.rotulo}</dt>
              </div>
            ))}
          </dl>
        )}
      </div>
      {rodape && <div className="mt-3 text-[11px] leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{rodape}</div>}
    </section>
  );
}

/** Explicação curta de como ler um gráfico. */
export function ComoLer({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 text-[11px] leading-relaxed" style={{ color: "var(--muted-foreground)" }}>
      <span className="mt-[1px] grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[9px] font-bold" style={{ borderColor: "var(--glass-border)", color: "var(--text-subtitle)" }}>i</span>
      <span>{children}</span>
    </p>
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

export function Selo({ children, cor }: { children: ReactNode; cor?: string }) {
  return <span className="shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-medium" style={{ borderColor: cor ? `color-mix(in srgb, ${cor} 50%, transparent)` : "var(--glass-border)", color: cor ?? "var(--text-subtitle)", background: cor ? `color-mix(in srgb, ${cor} 12%, transparent)` : undefined }}>{children}</span>;
}
