"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { diaCurto, taxaDePassagem, type PontoDiario } from "@/lib/inicio/resumo";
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
    <Cartao ordem={ordem} rotulo="Leads por dia" className={`ini-luz-azul flex flex-col gap-3 p-5 sm:flex-row sm:gap-7 ${className ?? ""}`}>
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

// Desenho do fluxo em 400 x 56: cada etapa ocupa 100 de largura e a espessura é
// proporcional ao total de leads (com um mínimo, para a etapa pequena não sumir).
const ALTURA = 56;
/** O fluxo do funil: cada etapa ocupa 100 de largura; a espessura segue o total da primeira. Exportado para a Obra Digital. */
export function desenharFluxo(valores: number[]) {
  const topo = Math.max(1, valores[0]);
  const meia = valores.map(v => (v > 0 ? Math.max(2.5, (Math.min(1, v / topo) * ALTURA) / 2) : 0));
  const etapas = meia.findIndex(m => m === 0) === -1 ? meia.length : meia.findIndex(m => m === 0);
  if (etapas === 0) return { fluxo: "", fim: 0 };
  const meio = ALTURA / 2;
  const lado = (sinal: 1 | -1) => {
    const pontos: string[] = [];
    for (let i = 0; i < etapas; i++) {
      const y = meio + sinal * meia[i];
      const fimPlano = i * 100 + (i === etapas - 1 ? 86 : 52);
      pontos.push(`L${fimPlano} ${y}`);
      if (i < etapas - 1) {
        const y2 = meio + sinal * meia[i + 1];
        pontos.push(`C${i * 100 + 80} ${y} ${i * 100 + 74} ${y2} ${(i + 1) * 100} ${y2}`);
      }
    }
    return pontos;
  };
  const cima = lado(-1);
  // A volta por baixo é o espelho da ida: os mesmos trechos, de trás para a frente.
  const baixo: string[] = [];
  for (let i = etapas - 1; i >= 0; i--) {
    const y = meio + meia[i];
    if (i === etapas - 1) baixo.push(`L${i * 100 + 86} ${y}`);
    baixo.push(`L${i * 100} ${y}`);
    if (i > 0) {
      const y0 = meio + meia[i - 1];
      baixo.push(`C${(i - 1) * 100 + 74} ${y} ${(i - 1) * 100 + 80} ${y0} ${(i - 1) * 100 + 52} ${y0}`);
    }
  }
  return { fluxo: `M0 ${meio - meia[0]} ${cima.join(" ")} ${baixo.join(" ")} Z`, fim: (etapas - 1) * 100 + 86 };
}

export function FunilDoMes({ funil, ordem, className }: { funil: Funil | null; ordem: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const parado = useReducedMotion();
  const f = funil ?? { leads: 0, marcadas: 0, feitas: 0, vendas: 0 };
  const etapas = [
    { nome: "Leads", valor: f.leads, taxa: null, verbo: "" },
    { nome: "Marcadas", valor: f.marcadas, taxa: taxaDePassagem(f.leads, f.marcadas), verbo: "marcam" },
    { nome: "Feitas", valor: f.feitas, taxa: taxaDePassagem(f.marcadas, f.feitas), verbo: "vão" },
    { nome: "Vendas", valor: f.vendas, taxa: taxaDePassagem(f.feitas, f.vendas), verbo: "fecham" },
  ];
  const { fluxo, fim } = desenharFluxo(etapas.map(e => e.valor));
  // Só a entrada do funil ganha cor de atenção: é onde a perda pesa de verdade.
  const cor = (i: number) => (i === 1 && (etapas[1].taxa?.pct ?? 100) < 10 ? "var(--ini-atencao)" : "var(--ini-texto-2)");

  return (
    <Cartao ordem={ordem} rotulo="Funil do mês" className={`flex flex-col p-4 sm:p-5 ${className ?? ""}`}>
      <Rotulo>Funil do mês</Rotulo>

      {/* Celular: meia largura, então as etapas viram linhas */}
      <div className="mt-1.5 sm:hidden">
        {etapas.map((e, i) => (
          <div key={e.nome} className="grid h-[26px] grid-cols-[minmax(0,1fr)_auto_34px] items-center gap-2 text-[12.5px]">
            <span style={{ color: "var(--ini-texto-2)" }}>{e.nome}</span>
            <span className="text-[11.5px] font-semibold" style={{ color: cor(i) }}>{funil ? e.taxa?.texto : ""}</span>
            <strong className="text-right text-[14px] font-semibold">{funil ? <Contador valor={e.valor} atraso={0.3 + i * 0.09} /> : <span className="ini-esqueleto inline-block h-3 w-6" />}</strong>
          </div>
        ))}
      </div>

      <div className="mt-1.5 hidden flex-1 flex-col justify-between sm:flex">
        <div className="grid grid-cols-4">
          {etapas.map((e, i) => (
            <div key={e.nome} className="min-w-0">
              <p className="text-[24px] font-semibold leading-none tracking-tight">{funil ? <Contador valor={e.valor} atraso={0.3 + i * 0.12} /> : <span className="ini-esqueleto inline-block h-6 w-9" />}</p>
              <p className="mt-1 truncate text-[11px] xl:text-[12px]" style={{ color: "var(--ini-texto-2)" }}>{e.nome}</p>
            </div>
          ))}
        </div>
        <svg viewBox={`0 0 400 ${ALTURA}`} preserveAspectRatio="none" className="my-1.5 block h-[32px] w-full" role="img" aria-label={etapas.map(e => `${e.nome}: ${e.valor}`).join("; ")}>
          <defs>
            <linearGradient id={`${id}-f`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="400" y2="0"><stop offset="0%" stopColor="var(--ini-fluxo-a)" /><stop offset="38%" stopColor="#27a3ff" /><stop offset="100%" stopColor="#27a3ff" /></linearGradient>
            <clipPath id={`${id}-c`}>
              <motion.rect x="0" y="0" height={ALTURA} initial={parado ? false : { width: 0 }} animate={{ width: funil ? 400 : 0 }} transition={{ duration: 1.1, delay: 0.3, ease: SUAVE }} />
            </clipPath>
          </defs>
          <line x1={fim} x2="400" y1={ALTURA / 2} y2={ALTURA / 2} stroke="var(--ini-texto-2)" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
          {fluxo && <path d={fluxo} fill={`url(#${id}-f)`} clipPath={`url(#${id}-c)`} />}
        </svg>
        <div className="grid grid-cols-4 text-[12px] font-medium">
          {etapas.map((e, i) => <span key={e.nome} className="truncate" style={{ color: cor(i) }}>{i === 0 ? "entraram" : funil && e.taxa ? <>{e.taxa.texto}<span className="hidden xl:inline"> {e.verbo}</span></> : "—"}</span>)}
        </div>
      </div>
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
    <Cartao ordem={ordem} rotulo="Receita fixa mensal" estilo={{ "--forca": ocultos ? 0.4 : Math.min(1, fracao) }} className={`ini-luz-verde flex flex-col justify-center gap-2 p-4 sm:flex-row sm:items-center sm:justify-start sm:gap-5 sm:p-5 ${className ?? ""}`}>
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
