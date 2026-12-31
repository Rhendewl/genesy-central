"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Phone, Mail } from "lucide-react";
import type { BookingWithCalendar, BookingStatus } from "@/types/appointments";

const STATUS: Record<BookingStatus, [string, string]> = {
  pending: ["Agendado", "azul"], confirmed: ["Confirmado", "ok"], completed: ["Realizado", "ok"],
  cancelled: ["Cancelado", "x"], no_show: ["Não compareceu", "x"], rescheduled: ["Remarcado", "amb"],
};

export function quandoDoAgendamento(iso: string, tz: string) {
  const d = new Date(iso);
  const dia = d.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short", timeZone: tz }).replace(/\./g, "");
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });
  return { dia: dia.charAt(0).toUpperCase() + dia.slice(1), hora };
}

/** Lista dos agendamentos de uma agenda: próximos em cima, passados embaixo. */
export function AgendamentosDaAgenda({ calendarId, timezone }: { calendarId: string; timezone: string }) {
  const [lista, setLista] = useState<BookingWithCalendar[] | null>(null);
  useEffect(() => {
    fetch(`/api/appointments/bookings?calendar_id=${calendarId}&limit=200`).then((r) => r.json())
      .then((d: { bookings?: BookingWithCalendar[] }) => setLista(d.bookings ?? [])).catch(() => setLista([]));
  }, [calendarId]);

  if (!lista) return <div className="ag-centro" style={{ minHeight: 200 }}><Loader2 size={20} className="animate-spin ag-mut" /></div>;
  const agora = Date.now();
  const proximos = lista.filter((b) => new Date(b.starts_at).getTime() >= agora).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const passados = lista.filter((b) => new Date(b.starts_at).getTime() < agora);

  const linha = (b: BookingWithCalendar) => {
    const q = quandoDoAgendamento(b.starts_at, timezone), [st, cor] = STATUS[b.status] ?? ["", ""];
    return (
      <div key={b.id} className="ag-bk">
        <div className="ag-bk-q"><b>{q.hora}</b><small>{q.dia}</small></div>
        <div className="min-w-0"><b className="ag-bk-n">{b.visitor_name}</b>
          <span className="ag-bk-c">{b.visitor_phone && <span><Phone size={12} />{b.visitor_phone}</span>}<span><Mail size={12} />{b.visitor_email}</span></span></div>
        <span className={`ag-chip ${cor}`}>{st}</span>
      </div>
    );
  };

  return (
    <div className="ag-sec">
      <div className="ag-linha-t"><div><h3>Agendamentos</h3><p className="ag-intro">{proximos.length} pela frente · {passados.length} passados</p></div>
        <Link className="ag-b ag-b-s" href={`/agendamentos?tab=agendamentos`}>Ver todos com filtros</Link></div>
      {lista.length === 0 && <p className="ag-vazio-txt">Ninguém marcou ainda. Copie o link da página e divulgue.</p>}
      {proximos.length > 0 && <><span className="ag-rot">Próximos</span><div className="ag-bks">{proximos.map(linha)}</div></>}
      {passados.length > 0 && <><span className="ag-rot">Passados</span><div className="ag-bks">{passados.slice(0, 40).map(linha)}</div></>}
    </div>
  );
}
