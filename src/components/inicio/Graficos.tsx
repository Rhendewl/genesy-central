"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { diaCurto, type PontoDiario } from "@/lib/inicio/resumo";
import type { AnunciosDoInicio, FinanceiroDoInicio } from "@/hooks/useInicio";
import { Barra, Cartao, Contador, custo, Rotulo, SUAVE, Titulo, useReais, Vazio } from "./base";

const plural = (n: number) => `${n} ${n === 1 ? "lead" : "leads"}`;

// ── Leads por dia ────────────────────────────────────────────────────────────

export function LeadsPorDia({ total, serie, mes, carregando, ordem, className }: { total: number; serie: PontoDiario[]; mes: string; carregando: boolean; ordem: number; className?: string }) {
  const parado = useReducedMotion();
  const [ativo, setAtivo] = useState<number | null>(null);
  const maior = Math.max(1, ...serie.map(p => p.leads));
  const ultimo = serie.length - 1;
  const soma = serie.reduce((t, p) => t + p.leads, 0);
  const quando = (i: number) => (i === ultimo ? "Hoje" : diaCurto(serie[i].dia));
  const legenda = ativo === null ? `${soma} em ${serie.length} dias` : `${quando(ativo)}: ${plural(serie[ativo].leads)}`;

  return (
    <Cartao ordem={ordem} rotulo="Leads por dia" className={`flex flex-col gap-3 p-5 sm:flex-row sm:gap-7 ${className ?? ""}`}>
      <div className="flex flex-none items-baseline justify-between gap-3 sm:block sm:w-[136px]">
        <Rotulo>Leads em {mes}</Rotulo>
        <p className="order-first text-[30px] font-semibold leading-none tracking-tighter sm:mt-1.5 sm:text-[42px]">
          {carregando ? <span className="ini-esqueleto inline-block h-8 w-16" /> : <Contador valor={total} atraso={0.15} />}
        </p>
        <Link href="/crm?tab=leads" className="whitespace-nowrap text-[12.5px] hover:underline sm:mt-1.5 sm:block" style={{ color: "var(--ini-texto-2)" }}>{legenda}</Link>
      </div>
      <div className="min-w-0 flex-1 self-stretch sm:self-end">
        <div className="flex h-[64px] items-end gap-1 sm:h-[100px]" role="img" aria-label={serie.map((p, i) => `${quando(i)}: ${plural(p.leads)}`).join("; ")} onPointerLeave={() => setAtivo(null)}>
          {serie.map((ponto, i) => (
            <div key={ponto.dia} className="flex h-full flex-1 items-end justify-center" onPointerEnter={() => setAtivo(i)} onPointerDown={() => setAtivo(i)}>
              {!carregando && (
                <motion.div
                  className="w-full max-w-[22px] origin-bottom rounded-t-[5px]"
                  style={{
                    height: `${Math.max((ponto.leads / maior) * 100, 2.5)}%`,
                    background: i === ativo || (ativo === null && i === ultimo) ? "var(--ini-coluna-hoje)" : "var(--ini-coluna)",
                  }}
                  initial={parado ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.7, delay: 0.2 + i * 0.035, ease: SUAVE }}
                />
              )}
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between border-t pt-1.5 text-[11.5px]" style={{ borderColor: "var(--ini-trilho)", color: "var(--ini-texto-2)" }}>
          <span>{diaCurto(serie[0].dia)}</span><span>hoje</span>
        </div>
      </div>
    </Cartao>
  );
}

// ── Funil do mês ─────────────────────────────────────────────────────────────

export interface Funil { leads: number; marcadas: number; feitas: number; vendas: number }

export function FunilDoMes({ funil, ordem, className }: { funil: Funil | null; ordem: number; className?: string }) {
  const taxa = funil && funil.leads > 0 ? (funil.marcadas / funil.leads) * 100 : null;
  const etapas: Array<[string, number]> = funil
    ? [["Leads", funil.leads], ["Marcadas", funil.marcadas], ["Feitas", funil.feitas], ["Vendas", funil.vendas]]
    : [["Leads", 0], ["Marcadas", 0], ["Feitas", 0], ["Vendas", 0]];
  return (
    <Cartao ordem={ordem} rotulo="Funil do mês" className={`p-4 sm:p-5 ${className ?? ""}`}>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2">
        <Rotulo>Funil do mês</Rotulo>
        {taxa !== null && (
          <span className="hidden text-[12.5px] font-semibold sm:inline" style={{ color: taxa < 10 ? "var(--ini-atencao)" : "var(--ini-texto-2)" }}>
            {taxa > 0 && taxa < 1 ? "menos de 1%" : `${Math.round(taxa)}%`} vira reunião
          </span>
        )}
      </div>
      {etapas.map(([nome, valor], i) => (
        <div key={nome} className="grid h-[26px] grid-cols-[60px_minmax(0,1fr)_30px] items-center gap-2 text-[12.5px] sm:grid-cols-[66px_minmax(0,1fr)_36px]">
          <span style={{ color: "var(--ini-texto-2)" }}>{nome}</span>
          {funil ? <Barra key={`${nome}-${valor}`} fracao={valor / Math.max(1, funil.leads)} atraso={0.3 + i * 0.09} /> : <span className="ini-esqueleto h-3" />}
          <strong className="text-right font-semibold">{funil ? <Contador valor={valor} atraso={0.3 + i * 0.09} /> : ""}</strong>
        </div>
      ))}
    </Cartao>
  );
}

// ── Receita fixa ─────────────────────────────────────────────────────────────

const RAIO = 42;
const VOLTA = 2 * Math.PI * RAIO;

export function ReceitaFixa({ dados, erro, ordem, className }: { dados: FinanceiroDoInicio | null; erro: boolean; ordem: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const parado = useReducedMotion();
  const { ocultos, reais } = useReais();
  const meta = dados?.meta ?? null;
  const fracao = dados && meta ? dados.receitaFixa / meta : 0;
  const falta = dados && meta ? Math.max(0, meta - dados.receitaFixa) : 0;
  const visivel = !ocultos && fracao > 0;

  return (
    <Cartao ordem={ordem} rotulo="Receita fixa mensal" className={`flex flex-col justify-center gap-2 p-4 sm:flex-row sm:items-center sm:justify-start sm:gap-5 sm:p-5 ${className ?? ""}`}>
      <span className="sm:hidden"><Rotulo>Receita fixa</Rotulo></span>
      <div className="flex items-center gap-2.5 sm:gap-3.5 xl:gap-5">
        <svg viewBox="0 0 100 100" className="h-[58px] w-[58px] flex-none sm:h-[84px] sm:w-[84px] xl:h-[108px] xl:w-[108px]" role="img" aria-label={ocultos ? "Valores ocultos" : meta ? `${Math.round(fracao * 100)}% da meta` : "Sem meta definida"}>
          <defs>
            <linearGradient id={`${id}-v`} x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stopColor="var(--ini-verde-a)" /><stop offset="100%" stopColor="var(--ini-verde-b)" /></linearGradient>
          </defs>
          <circle cx="50" cy="50" r={RAIO} fill="none" stroke="var(--ini-trilho)" strokeWidth="10" />
          {visivel && (
            <g transform="rotate(-90 50 50)">
              <motion.circle
                cx="50" cy="50" r={RAIO} fill="none" stroke={`url(#${id}-v)`} strokeWidth="10" strokeLinecap="round"
                strokeDasharray={VOLTA}
                initial={parado ? false : { strokeDashoffset: VOLTA }}
                animate={{ strokeDashoffset: VOLTA * (1 - Math.min(1, fracao)) }}
                transition={{ duration: 1.1, delay: 0.35, ease: SUAVE }}
              />
            </g>
          )}
          <text x="50" y="58" textAnchor="middle" fill="var(--text-title)" style={{ fontSize: 23, fontWeight: 600 }}>{ocultos ? "••" : meta ? `${Math.round(fracao * 100)}%` : "—"}</text>
        </svg>
        <div className="min-w-0">
          <span className="hidden sm:block"><Rotulo>Receita fixa</Rotulo></span>
          <p className="whitespace-nowrap text-[17px] font-semibold tracking-tight sm:text-[21px] xl:text-[26px] sm:leading-tight">
            {dados ? (ocultos ? reais(0) : <Contador valor={dados.receitaFixa} atraso={0.3} formatar={reais} />) : erro ? "—" : <span className="ini-esqueleto inline-block h-6 w-20" />}
          </p>
          {dados && (meta
            ? <p className="whitespace-nowrap text-[11.5px] leading-snug sm:mt-0.5 sm:text-[12.5px]" style={{ color: "var(--ini-texto-2)" }}>
                <span className="sm:hidden">de {reais(meta)}</span>
                <span className="hidden sm:inline">meta {reais(meta)}<br />{falta > 0 || ocultos ? `faltam ${reais(falta)}` : "meta batida"}</span>
              </p>
            : <Link href="/financeiro?tab=metas" className="text-[12.5px] font-medium hover:underline" style={{ color: "var(--ini-link)" }}>Definir meta</Link>)}
          {erro && !dados && <p className="text-[12px]" style={{ color: "var(--ini-texto-2)" }}>Não foi possível carregar</p>}
        </div>
      </div>
    </Cartao>
  );
}

// ── Custo por lead ───────────────────────────────────────────────────────────

export function CustoPorLead({ dados, carregando, ordem, className }: { dados: AnunciosDoInicio | null; carregando: boolean; ordem: number; className?: string }) {
  const { reais } = useReais();
  const maior = Math.max(0.01, ...(dados?.contas.map(c => c.cpl) ?? []));
  return (
    <Cartao ordem={ordem} rotulo="Custo por lead por conta" className={`flex flex-col p-5 ${className ?? ""}`}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <Titulo>Custo por lead</Titulo>
        <Link href="/marketing/trafego" className="text-[12.5px] hover:underline" style={{ color: "var(--ini-texto-2)" }}>30 dias, por conta</Link>
      </div>
      {carregando && [0, 1, 2, 3].map(i => <span key={i} className="ini-esqueleto my-2 h-6" />)}
      {!carregando && !dados && <Vazio>Não foi possível carregar os anúncios.</Vazio>}
      {dados && dados.contas.length === 0 && <Vazio>Nenhuma conta com leads nos últimos 30 dias.</Vazio>}
      {dados?.contas.map((conta, i) => (
        <div key={conta.id} className="grid h-10 grid-cols-[138px_minmax(0,1fr)_64px] items-center gap-2.5">
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[12.5px] font-semibold" title={conta.nome}>{conta.nome}</span>
            <span className="block text-[11.5px] leading-tight" style={{ color: "var(--ini-texto-2)" }}>{conta.noAr ? "no ar" : "sem veicular"}</span>
          </span>
          <Barra fracao={conta.cpl / maior} atraso={0.45 + i * 0.09} fundo={conta.caro ? "var(--ini-vermelho)" : undefined} />
          <strong className="text-right text-[13px] font-semibold">{custo(conta.cpl)}</strong>
        </div>
      ))}
      {dados && (
        <div className="mt-auto flex gap-2 border-t pt-2.5 text-[12.5px]" style={{ borderColor: "var(--ini-trilho)", color: "var(--ini-texto-2)" }}>
          <span>Investido no mês</span><strong className="font-semibold" style={{ color: "var(--text-title)" }}>{reais(dados.investidoNoMes)}</strong>
        </div>
      )}
    </Cartao>
  );
}
