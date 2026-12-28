"use client";

import { useMemo } from "react";
import Link from "next/link";
import { addDays, startOfDay } from "date-fns";
import { useGoogleCalendarEvents } from "@/hooks/useGoogleCalendarEvents";
import type { Recebimento } from "@/hooks/useInicio";
import { crmDate } from "@/lib/crm/operation-analytics";
import { diaDaSemana } from "@/lib/inicio/resumo";
import type { NormalizedCalendarEvent } from "@/types/google-calendar";
import { Cartao, Titulo, useReais } from "./base";

const HORA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit" });
const diaDoEvento = (e: NormalizedCalendarEvent) => (e.isAllDay ? e.start.slice(0, 10) : crmDate(e.start));
const LINHAS = 3;

export function Agenda({ hoje, recebimentos, ordem, className }: { hoje: string; recebimentos: Recebimento[]; ordem: number; className?: string }) {
  const { reais } = useReais();
  const [de, ate] = useMemo(() => {
    const inicio = startOfDay(new Date(`${hoje}T12:00:00`));
    return [inicio, addDays(inicio, 14)];
  }, [hoje]);
  const { events, connected, isLoading } = useGoogleCalendarEvents(de, ate);

  const { proximo, linhas } = useMemo(() => {
    const agora = Date.now();
    const eventos = [...events].sort((a, b) => a.start.localeCompare(b.start));
    const deHoje = eventos.filter(e => diaDoEvento(e) === hoje);
    const proximo = deHoje.find(e => !e.isAllDay && Date.parse(e.end) > agora) ?? deHoje.find(e => e.isAllDay) ?? null;
    const linhas = [
      ...eventos.filter(e => e !== proximo && (e.isAllDay ? diaDoEvento(e) >= hoje : Date.parse(e.end) > agora))
        .map(e => ({ id: e.id, dia: diaDoEvento(e), ordem: 0, tipo: e.isAllDay ? "dia todo" : HORA.format(new Date(e.start)), texto: e.title, ganho: false })),
      ...recebimentos.map(r => ({ id: r.id, dia: r.dia, ordem: 1, tipo: "a receber", texto: reais(r.valor), ganho: true })),
    ].sort((a, b) => a.dia.localeCompare(b.dia) || a.ordem - b.ordem).slice(0, LINHAS);
    return { proximo, linhas };
  }, [events, recebimentos, hoje, reais]);

  const nomeDia = (dia: string) => (dia === hoje ? "Hoje" : `${diaDaSemana(dia).slice(0, 3)}, ${Number(dia.slice(8, 10))}`);

  return (
    <Cartao ordem={ordem} rotulo="Agenda" className={`flex flex-col p-4 sm:p-5 ${className ?? ""}`}>
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <Titulo>Agenda</Titulo>
        <Link href="/workspace/calendario" className="text-[12.5px] hover:underline" style={{ color: "var(--ini-texto-2)" }}>Ver calendário</Link>
      </div>
      <div className="flex min-h-[58px] items-center gap-3.5 rounded-2xl py-2 pl-4 pr-2.5" style={{ background: "var(--ini-suave)" }}>
        {isLoading ? <span className="ini-esqueleto h-8 flex-1" /> : proximo ? (
          <>
            <span className="text-[21px] font-semibold tracking-tight">{proximo.isAllDay ? "Hoje" : HORA.format(new Date(proximo.start))}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold" title={proximo.title}>{proximo.title}</span>
              <span className="block text-[12.5px] font-semibold leading-tight" style={{ color: "var(--ini-link)" }}>{proximo.isAllDay ? "Dia todo" : Date.parse(proximo.start) <= Date.now() ? "Agora" : "Hoje"}</span>
            </span>
            <a href={/^https?:\/\//.test(proximo.location ?? "") ? proximo.location! : proximo.htmlLink} target="_blank" rel="noopener noreferrer" className="ini-botao flex-none">Abrir</a>
          </>
        ) : (
          <span className="text-[13px]" style={{ color: "var(--ini-texto-2)" }}>{connected ? "Sem mais reuniões hoje" : <Link href="/workspace/calendario" className="hover:underline">Conecte o Google Agenda para ver as reuniões</Link>}</span>
        )}
      </div>
      <div className="mt-1">
        {linhas.map((linha, i) => (
          <div key={`${linha.tipo}-${linha.id}`} className={`items-baseline justify-between gap-3 py-2 text-[13.5px] ${i > 0 ? "hidden sm:flex" : "flex"}`} style={i > 0 ? { borderTop: "1px solid var(--ini-trilho)" } : undefined}>
            <span className="flex-none"><strong className="font-semibold">{nomeDia(linha.dia)}</strong> <span className="text-[12.5px]" style={{ color: "var(--ini-texto-2)" }}>{linha.tipo}</span></span>
            <span className="min-w-0 truncate font-semibold" title={linha.texto} style={linha.ganho ? { color: "var(--ini-ganho)" } : undefined}>{linha.texto}</span>
          </div>
        ))}
        {!isLoading && linhas.length === 0 && <p className="py-2 text-[13px]" style={{ color: "var(--ini-texto-2)" }}>Nada marcado nas próximas duas semanas.</p>}
      </div>
    </Cartao>
  );
}
