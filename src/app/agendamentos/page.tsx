"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { CalendarDays, List, Plug, Plus, Loader2 } from "lucide-react";
import { AgendaCard } from "@/components/appointments/AgendaCard";
import { CreateCalendarModal } from "@/components/appointments/CreateCalendarModal";
import { BookingsTable } from "@/components/appointments/BookingsTable";
import { IntegracoesTab } from "@/components/appointments/IntegracoesTab";
import { quandoDoAgendamento } from "@/components/appointments/AgendamentosDaAgenda";
import { useCalendars } from "@/hooks/useCalendars";
import { useUsers } from "@/hooks/useUsers";
import type { BookingWithCalendar } from "@/types/appointments";
import "@/components/appointments/agenda.css";

type Aba = "calendarios" | "agendamentos" | "integracoes";
const ABAS: Array<{ id: Aba; nome: string; icone: typeof Plug }> = [
  { id: "calendarios", nome: "Agendas", icone: CalendarDays },
  { id: "agendamentos", nome: "Agendamentos", icone: List },
  { id: "integracoes", nome: "Integrações", icone: Plug },
];

const isoDia = (d: Date) => d.toLocaleDateString("sv-SE");
function segundaDaSemana() { const d = new Date(); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); d.setHours(0, 0, 0, 0); return d; }

function Conteudo() {
  const { calendars, isLoading, error, createCalendar, archiveCalendar } = useCalendars();
  const { profiles } = useUsers();
  const busca = useSearchParams();
  const [aba, setAba] = useState<Aba>("calendarios");
  const [criando, setCriando] = useState(false);
  const [agendamentos, setAgendamentos] = useState<BookingWithCalendar[]>([]);
  const [destinos, setDestinos] = useState<Record<string, string>>({});

  useEffect(() => { const t = busca.get("tab"); if (t === "integracoes" || t === "agendamentos" || t === "calendarios") setAba(t); }, [busca]);

  // Agendamentos desta semana e dos próximos 14 dias (cartões e lista ao lado).
  useEffect(() => {
    const de = isoDia(segundaDaSemana()), ate = isoDia(new Date(Date.now() + 15 * 864e5));
    fetch(`/api/appointments/bookings?from_date=${de}&to_date=${ate}&limit=200`).then((r) => r.json())
      .then((d: { bookings?: BookingWithCalendar[] }) => setAgendamentos((d.bookings ?? []).filter((b) => b.status !== "cancelled"))).catch(() => {});
  }, []);

  // Nome da pipeline e da etapa de cada agenda ("SDR CRM › Reunião agendada").
  useEffect(() => {
    const usadas = Array.from(new Set(calendars.filter((c) => c.settings?.crm?.enabled && c.settings.crm.pipeline_id).map((c) => c.settings!.crm!.pipeline_id!)));
    if (!usadas.length) return;
    void (async () => {
      try {
        const { pipelines = [] } = await fetch("/api/crm/pipelines").then((r) => r.json()) as { pipelines?: Array<{ id: string; name: string }> };
        const mapa: Record<string, string> = {};
        await Promise.all(usadas.map(async (pid) => {
          const { stages = [] } = await fetch(`/api/crm/pipelines/${pid}/stages`).then((r) => r.json()) as { stages?: Array<{ id: string; name: string }> };
          const nomeP = pipelines.find((p) => p.id === pid)?.name ?? "CRM";
          stages.forEach((s) => { mapa[s.id] = `${nomeP} › ${s.name}`; });
        }));
        setDestinos(mapa);
      } catch { /* cartão mostra "Fora do CRM" */ }
    })();
  }, [calendars]);

  const ativas = calendars.filter((c) => c.status === "active");
  const seg = segundaDaSemana().getTime();
  const semanaDe = useMemo(() => {
    const m: Record<string, number[]> = {};
    for (const b of agendamentos) {
      const t = new Date(b.starts_at).getTime(); const i = Math.floor((t - seg) / 864e5);
      if (i < 0 || i > 6) continue;
      (m[b.calendar_id] ??= [0, 0, 0, 0, 0, 0, 0])[i]++;
    }
    return m;
  }, [agendamentos, seg]);
  const nestaSemana = Object.values(semanaDe).flat().reduce((a, b) => a + b, 0);
  const proximos = agendamentos.filter((b) => new Date(b.starts_at).getTime() >= Date.now()).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const tzDe = (id: string) => calendars.find((c) => c.id === id)?.timezone ?? "America/Fortaleza";
  const corDe = (id: string) => calendars.find((c) => c.id === id)?.settings?.page?.brand_color || "#1d7fd6";
  const prox = proximos[0];

  const grupos = useMemo(() => {
    const g: Array<{ dia: string; itens: BookingWithCalendar[] }> = [];
    for (const b of proximos.slice(0, 12)) {
      const tz = tzDe(b.calendar_id);
      const d = new Date(b.starts_at).toLocaleDateString("sv-SE", { timeZone: tz });
      const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: tz }), amanha = new Date(Date.now() + 864e5).toLocaleDateString("sv-SE", { timeZone: tz });
      const nome = d === hoje ? "Hoje" : d === amanha ? "Amanhã" : quandoDoAgendamento(b.starts_at, tz).dia;
      const ult = g[g.length - 1];
      if (ult && ult.dia === nome) ult.itens.push(b); else g.push({ dia: nome, itens: [b] });
    }
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proximos, calendars]);

  return (
    <div className="ag-mod module-shell-bg">
      <div className="ag-topo">
        <span className="ag-nome">Agendamentos</span><span className="ag-fio" />
        <div className="ag-abas" role="tablist">
          {ABAS.map(({ id, nome, icone: I }) => (
            <button key={id} type="button" role="tab" aria-selected={aba === id} className={aba === id ? "on" : ""} onClick={() => setAba(id)}>
              {aba === id && <motion.span layoutId="ag-aba" className="ag-aba-fundo" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
              <I size={15} /><span>{nome}</span>
            </button>
          ))}
        </div>
        <div className="ag-topo-fim"><button type="button" className="ag-b ag-b-p" onClick={() => setCriando(true)}><Plus size={16} /><span className="max-sm:hidden">Nova agenda</span></button></div>
      </div>

      {aba === "integracoes" && <div className="ag-vidro ag-painel"><IntegracoesTab calendars={calendars} /></div>}
      {aba === "agendamentos" && <div className="ag-vidro ag-painel"><BookingsTable initialFromDate={busca.get("from_date") ?? undefined} initialToDate={busca.get("to_date") ?? undefined} /></div>}

      {aba === "calendarios" && (isLoading ? <div className="ag-centro" style={{ minHeight: 300 }}><Loader2 size={22} className="animate-spin ag-mut" /></div> : (
        <div className="ag-lista">
          <div className="min-w-0">
            <div className="ag-vidro ag-resumo">
              <div className="ag-kpi"><b>{nestaSemana}</b><span>agendados esta semana</span></div>
              <div className="ag-kpi"><b>{proximos.length}</b><span>nos próximos 14 dias</span></div>
              <div className="ag-kpi"><b>{ativas.length}</b><span>{ativas.length === 1 ? "agenda recebendo" : "agendas recebendo"}</span></div>
              {prox && (() => { const tz = tzDe(prox.calendar_id); const q = quandoDoAgendamento(prox.starts_at, tz); const d = new Date(prox.starts_at); return (
                <div className="ag-prox"><span className="ag-prox-dia"><small>{d.toLocaleDateString("pt-BR", { month: "short", timeZone: tz }).replace(".", "")}</small><b>{d.toLocaleDateString("pt-BR", { day: "numeric", timeZone: tz })}</b></span>
                  <div className="min-w-0"><b>Próximo: {q.dia.toLowerCase()}, {q.hora}</b><span>{prox.visitor_name} · {prox.calendar_name}</span></div></div>
              ); })()}
            </div>
            {error && <p className="ag-erro">{error}</p>}
            <div className="ag-cards">
              {ativas.map((c) => (
                <AgendaCard key={c.id} calendar={c} onArchive={archiveCalendar}
                  responsavel={profiles.find((p) => p.id === c.settings?.responsavel?.profile_id) ?? null}
                  destino={c.settings?.crm?.enabled && c.settings.crm.stage_id ? destinos[c.settings.crm.stage_id] ?? "…" : null}
                  semana={semanaDe[c.id] ?? [0, 0, 0, 0, 0, 0, 0]} />
              ))}
              <button type="button" className="ag-novo" onClick={() => setCriando(true)}><span><Plus size={20} /></span>Nova agenda<small>Pronta em 1 minuto</small></button>
            </div>
            {calendars.some((c) => c.status !== "active") && <p className="ag-dica" style={{ marginTop: 14 }}>{calendars.filter((c) => c.status !== "active").length} arquivada(s) não aparecem aqui.</p>}
          </div>
          <aside className="ag-vidro ag-tl">
            <h4>Próximos agendamentos</h4>
            {grupos.length === 0 ? <p className="ag-vazio-txt">Nada marcado nos próximos dias.</p> : grupos.map((g) => (
              <div key={g.dia}><div className="ag-tl-dia">{g.dia}</div>
                {g.itens.map((b) => { const q = quandoDoAgendamento(b.starts_at, tzDe(b.calendar_id)); return (
                  <a key={b.id} href={`/agendamentos/${b.calendar_id}?secao=agendamentos`} className="ag-tl-i" style={{ "--c": corDe(b.calendar_id) } as React.CSSProperties}>
                    <span className="ag-tl-h">{q.hora}</span>
                    <span className="min-w-0"><b><i />{b.visitor_name}</b><small>{b.calendar_name}</small></span>
                  </a>
                ); })}
              </div>
            ))}
            <button type="button" className="ag-b ag-b-s" style={{ marginTop: 10 }} onClick={() => setAba("agendamentos")}>Ver todos</button>
          </aside>
        </div>
      ))}

      <AnimatePresence>{criando && <CreateCalendarModal onClose={() => setCriando(false)} onCreate={createCalendar} />}</AnimatePresence>
    </div>
  );
}

export default function AgendamentosPage() {
  return <Suspense fallback={<div className="ag-mod module-shell-bg ag-centro"><Loader2 size={24} className="animate-spin ag-mut" /></div>}><Conteudo /></Suspense>;
}
