"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { CalendarDays, Check, ExternalLink, Link2, MoreHorizontal, Archive, Video, MapPin } from "lucide-react";
import type { AppointmentCalendar } from "@/types/appointments";
import type { UserProfile } from "@/hooks/useUsers";
import { buildPublicUrl } from "@/lib/public-url";
import { Avatar } from "@/components/appointments/ResponsavelCrmSecao";
import { deslocamento } from "@/lib/appointments/fusos";

const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

/** Cartão da agenda na lista: responsável, destino no CRM, ocupação da semana e link. */
export function AgendaCard({ calendar, responsavel, destino, semana, onArchive }: {
  calendar: AppointmentCalendar;
  responsavel: UserProfile | null;
  destino: string | null;
  semana: number[];
  onArchive: (id: string) => void;
}) {
  const router = useRouter();
  const [copiado, setCopiado] = useState(false);
  const [menu, setMenu] = useState(false);
  const ativa = calendar.status === "active";
  const cor = ativa ? (calendar.settings?.page?.brand_color || "#1d7fd6") : "#8b96a8";
  const total = semana.reduce((a, b) => a + b, 0);
  const max = Math.max(3, ...semana);
  const link = buildPublicUrl(`/agendar/${calendar.slug}`);
  const online = calendar.meeting_provider && calendar.meeting_provider !== "none";
  const onde = calendar.meeting_provider === "google_meet" ? "Google Meet" : calendar.meeting_provider === "zoom" ? "Zoom" : calendar.meeting_provider === "whatsapp" ? "WhatsApp" : online ? "Online" : calendar.location_type === "in_person" ? "Presencial" : null;
  const fuso = `${(calendar.timezone.split("/").pop() ?? "").replace(/_/g, " ")} (${deslocamento(calendar.timezone).texto})`;
  const abrir = () => router.push(`/agendamentos/${calendar.id}`);

  return (
    <motion.article className="ag-vidro ag-card" style={{ "--c": cor } as React.CSSProperties} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -3 }} onClick={abrir} role="link" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") abrir(); }}>
      <div className="ag-card-l1">
        <span className="ag-card-ic"><CalendarDays size={20} /></span>
        <div className="min-w-0">
          <h3>{calendar.name}</h3>
          <div className="ag-card-sub"><span>{calendar.duration_minutes} min</span>{onde && <span>{online ? <Video size={12} /> : <MapPin size={12} />}{onde}</span>}<span>{fuso}</span></div>
        </div>
        <div className="ag-card-menu" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="ag-icone" onClick={() => setMenu((v) => !v)} aria-label="Mais ações"><MoreHorizontal size={17} /></button>
          {menu && <div className="ag-menu" onMouseLeave={() => setMenu(false)}><button type="button" onClick={() => { setMenu(false); onArchive(calendar.id); }}><Archive size={15} />Arquivar agenda</button></div>}
        </div>
      </div>

      <div className="ag-card-dest">
        <span className="ag-mut">Responsável</span>
        <span className="ag-quem">{responsavel ? <><Avatar nome={responsavel.full_name} id={responsavel.id} url={responsavel.avatar_url} tamanho={22} />{responsavel.full_name}</> : <span className="ag-mut">Ninguém (só você recebe)</span>}</span>
        <span className="ag-mut">Entra em</span>
        <span className="ag-quem">{destino ?? <span className="ag-mut">Fora do CRM</span>}</span>
      </div>

      <div>
        <div className="ag-card-sem-t"><span className="ag-rot">Esta semana</span><b>{total} {total === 1 ? "agendado" : "agendados"}</b></div>
        <div className="ag-barras">{semana.map((n, i) => <i key={i} className={n ? "t" : ""} style={{ height: `${n ? Math.max(22, (n / max) * 100) : 14}%` }} title={`${DIAS[i]}: ${n}`} />)}</div>
        <div className="ag-barras-d">{DIAS.map((d) => <span key={d}>{d}</span>)}</div>
      </div>

      <div className="ag-card-acoes" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ag-b ag-b-s" onClick={() => void navigator.clipboard.writeText(link).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1800); })}>{copiado ? <Check size={14} /> : <Link2 size={14} />}{copiado ? "Copiado" : "Copiar link"}</button>
        <a className="ag-b ag-b-s" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />Abrir página</a>
      </div>
    </motion.article>
  );
}
