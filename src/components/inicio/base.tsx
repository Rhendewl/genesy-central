"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import { FINANCIAL_VALUE_MASK, useFinancialPrivacyStore } from "@/store/financial-privacy";

export const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Cartão com a entrada da tela: sobe e aparece, um depois do outro. */
export function Cartao({ ordem, className = "", rotulo, estilo, children }: { ordem: number; className?: string; rotulo: string; estilo?: Record<`--${string}`, string | number>; children: ReactNode }) {
  const parado = useReducedMotion();
  return (
    <motion.section
      aria-label={rotulo}
      className={`ini-cartao ${className}`}
      style={estilo as CSSProperties | undefined}
      initial={parado ? false : { opacity: 0, y: 26, scale: 0.975 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.65, delay: 0.06 + ordem * 0.075, ease: SUAVE }}
    >
      {children}
    </motion.section>
  );
}

/** Número que conta até o valor quando entra e quando muda. */
export function Contador({ valor, atraso = 0, formatar = v => Math.round(v).toLocaleString("pt-BR") }: { valor: number; atraso?: number; formatar?: (v: number) => string }) {
  const parado = useReducedMotion();
  const [atual, setAtual] = useState(parado ? valor : 0);
  const mostrado = useRef(0);
  useEffect(() => {
    if (parado) { setAtual(valor); return; }
    const controle = animate(mostrado.current, valor, { duration: 0.9, delay: atraso, ease: SUAVE, onUpdate: v => { mostrado.current = v; setAtual(v); } });
    return () => controle.stop();
  }, [valor, atraso, parado]);
  return <span aria-label={formatar(valor)}>{formatar(atual)}</span>;
}

/** Barra horizontal com gradiente. `fracao` vai de 0 a 1; um valor pequeno ainda aparece. */
export function Barra({ fracao, atraso = 0, fundo = "var(--ini-azul)", altura = 12, trilho = false }: { fracao: number; atraso?: number; fundo?: string; altura?: number; trilho?: boolean }) {
  const parado = useReducedMotion();
  const largura = fracao > 0 ? `max(5px, ${Math.min(1, fracao) * 100}%)` : "0%";
  return (
    <span className="block w-full" style={{ height: altura, borderRadius: altura / 2, background: trilho ? "var(--ini-trilho)" : undefined }}>
      <motion.span
        className="block h-full origin-left"
        style={{ width: largura, background: fundo, borderRadius: trilho ? altura / 2 : "2px 5px 5px 2px" }}
        initial={parado ? false : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.8, delay: atraso, ease: SUAVE }}
      />
    </span>
  );
}

const moeda = (valor: number, casas: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: casas, maximumFractionDigits: casas }).format(valor);

/** Valores em reais que somem com o botão de olho. */
export function useReais() {
  const ocultos = useFinancialPrivacyStore(s => s.valuesHidden);
  return { ocultos, reais: (valor: number) => (ocultos ? `R$ ${FINANCIAL_VALUE_MASK}` : moeda(valor, 0)) };
}

/** Custo de campanha: não some com o olho. */
export const custo = (valor: number) => moeda(valor, 2);

export const Titulo = ({ children }: { children: ReactNode }) => <h2 className="text-[17px] font-semibold tracking-tight">{children}</h2>;
export const Rotulo = ({ children }: { children: ReactNode }) => <h2 className="text-[13px] font-medium" style={{ color: "var(--ini-texto-2)" }}>{children}</h2>;
export const Vazio = ({ children }: { children: ReactNode }) => <p className="grid flex-1 place-items-center px-4 py-6 text-center text-[13px]" style={{ color: "var(--ini-texto-2)" }}>{children}</p>;
