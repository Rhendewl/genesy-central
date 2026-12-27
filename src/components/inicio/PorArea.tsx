"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { EtapaDoFunil } from "@/hooks/useInicio";
import { visibleAreas, type NavAccess } from "@/lib/navigation/areas";
import { esperaDoLead, leadsParaAtender, leadsPorEtapa } from "@/lib/inicio/resumo";
import type { Lead } from "@/types";
import { Barra, Cartao, Contador, Rotulo, Titulo, Vazio } from "./base";

// Cartões de quem não é administrador: só o trabalho da própria pessoa, nas áreas que ela acessa.
// Nada aqui mostra valor, cliente ou total da empresa.

const LINHAS = 3;
const SEM: string[] = [];
const esqueleto = [0, 1, 2].map(i => <span key={i} className="ini-esqueleto my-2 block h-8" />);

/** Leads do funil da pessoa que ainda estão na primeira etapa, do que espera há mais tempo ao mais novo. */
export function ParaAtender({ leads, etapas, carregando, ordem, className = "" }: { leads: Lead[]; etapas: EtapaDoFunil[]; carregando: boolean; ordem: number; className?: string }) {
  const fila = useMemo(() => leadsParaAtender(leads, etapas), [leads, etapas]);
  return (
    <Cartao ordem={ordem} rotulo="Leads para atender" className={`ini-luz-azul flex flex-col gap-3 p-5 sm:flex-row sm:gap-7 ${className}`}>
      <div className="flex flex-none items-baseline justify-between gap-3 sm:block sm:w-[136px]">
        <Rotulo>Para atender</Rotulo>
        <p className="order-first text-[30px] font-semibold leading-none tracking-tighter sm:mt-1.5 sm:text-[42px]">
          {carregando ? <span className="ini-esqueleto inline-block h-8 w-16" /> : <Contador valor={fila.length} atraso={0.15} />}
        </p>
        <Link href="/crm" className="whitespace-nowrap text-[12.5px] hover:underline sm:mt-1.5 sm:block" style={{ color: "var(--ini-texto-2)" }}>Abrir o CRM</Link>
      </div>
      <div className="min-w-0 flex-1">
        {carregando ? esqueleto : fila.length === 0 ? <Vazio>Nenhum lead esperando. Tudo atendido.</Vazio> : fila.slice(0, LINHAS).map((lead, i) => (
          <Link key={lead.id} href={`/crm?lead=${lead.id}`} className="flex items-center justify-between gap-3 py-2.5 text-[13.5px] hover:underline" style={i ? { borderTop: "1px solid var(--ini-trilho)" } : undefined}>
            <span className="min-w-0 truncate font-semibold">{lead.name}</span>
            <span className="flex-none text-[12.5px]" style={{ color: "var(--ini-texto-2)" }}>{esperaDoLead(lead)}</span>
          </Link>
        ))}
      </div>
    </Cartao>
  );
}

/** Quantos leads da pessoa estão em cada etapa agora. */
export function MeuFunil({ leads, etapas, carregando, ordem, className = "" }: { leads: Lead[]; etapas: EtapaDoFunil[]; carregando: boolean; ordem: number; className?: string }) {
  const linhas = useMemo(() => leadsPorEtapa(leads, etapas), [leads, etapas]);
  const maior = Math.max(1, ...linhas.map(l => l.total));
  return (
    <Cartao ordem={ordem} rotulo="Meu funil" className={`flex flex-col p-5 ${className}`}>
      <div className="mb-2 flex items-baseline justify-between"><Rotulo>Meu funil</Rotulo><Link href="/crm" className="text-[12.5px] hover:underline" style={{ color: "var(--ini-texto-2)" }}>Ver tudo</Link></div>
      {carregando ? esqueleto : linhas.length === 0 ? <Vazio>Seu funil ainda não tem leads.</Vazio> : (
        <div className="grid flex-1 content-center gap-2">
          {linhas.map((l, i) => (
            <div key={l.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_28px] items-center gap-3 text-[13px]">
              <span className="truncate" title={l.nome}>{l.nome}</span>
              <Barra fracao={l.total / maior} altura={8} atraso={0.2 + i * 0.05} />
              <strong className="text-right font-semibold tabular-nums">{l.total}</strong>
            </div>
          ))}
        </div>
      )}
    </Cartao>
  );
}

/** Os módulos liberados para a pessoa, um toque cada. Módulo novo liberado aparece aqui
 * sozinho; `semRepetir` tira os que já têm cartão próprio na tela. */
export function MinhasAreas({ acesso, semRepetir = SEM, ordem, className = "", largo = false }: { acesso: NavAccess; semRepetir?: string[]; ordem: number; className?: string; largo?: boolean }) {
  const modulos = useMemo(() => visibleAreas(acesso).filter(a => a.id !== "inicio" && a.id !== "config").flatMap(a => a.modules), [acesso]);
  const mostrar = modulos.filter(m => !semRepetir.includes(m.id));
  if (modulos.length > 0 && mostrar.length === 0) return null;
  return (
    <Cartao ordem={ordem} rotulo="Suas áreas" className={`flex flex-col p-4 sm:p-5 ${className}`}>
      <Titulo>Suas áreas</Titulo>
      {modulos.length === 0 && <Vazio>Nenhuma área liberada ainda. Fale com o administrador.</Vazio>}
      <div className={`mt-2 grid grid-cols-[minmax(0,1fr)] gap-x-6 ${largo ? "sm:grid-cols-2 lg:grid-cols-3" : ""}`}>
        {mostrar.map(({ id, href, icon: Icone, label, description }) => (
          <Link key={id} href={href} className="ini-linha -mx-2 flex items-center gap-3 rounded-2xl px-2 py-2.5">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px]" style={{ background: "var(--ini-suave)", boxShadow: "inset 0 0 0 1px var(--ini-trilho)" }}><Icone size={18} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{label}</span>
              <span className="block truncate text-[12.5px]" style={{ color: "var(--ini-texto-2)" }}>{description}</span>
            </span>
            <ChevronRight size={16} className="flex-none" style={{ color: "var(--ini-texto-2)" }} />
          </Link>
        ))}
      </div>
    </Cartao>
  );
}
