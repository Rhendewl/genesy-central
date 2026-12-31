"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Loader2, CalendarX, AlignLeft, Clock, PanelTop, Filter, Bell, Plug, List, ExternalLink, Link2, Check, RotateCw } from "lucide-react";
import { BasicInfoTab } from "@/components/appointments/BasicInfoTab";
import { HorariosTab } from "@/components/appointments/HorariosTab";
import { ExceptionsTab } from "@/components/appointments/ExceptionsTab";
import { PaginaPublicaTab } from "@/components/appointments/PaginaPublicaTab";
import { NotificacoesTab } from "@/components/appointments/NotificacoesTab";
import { ResponsavelCrmSecao } from "@/components/appointments/ResponsavelCrmSecao";
import { AvisosSecao } from "@/components/appointments/AvisosSecao";
import { GoogleCalendarCard } from "@/components/appointments/integrations/GoogleCalendarCard";
import { MetaPixelConversionCard } from "@/components/appointments/integrations/MetaPixelConversionCard";
import { AgendamentosDaAgenda } from "@/components/appointments/AgendamentosDaAgenda";
import { useCalendar } from "@/hooks/useCalendar";
import { buildPublicUrl } from "@/lib/public-url";
import type { UpdateAppointmentCalendar } from "@/types/appointments";
import "@/components/appointments/agenda.css";

type Secao = "sobre" | "horarios" | "pagina" | "destino" | "avisos" | "integracoes" | "agendamentos";
const SECOES: Array<{ id: Secao; nome: string; icone: typeof Clock }> = [
  { id: "sobre", nome: "Sobre", icone: AlignLeft },
  { id: "horarios", nome: "Horários", icone: Clock },
  { id: "pagina", nome: "Página e formulário", icone: PanelTop },
  { id: "destino", nome: "Responsável e CRM", icone: Filter },
  { id: "avisos", nome: "Avisos", icone: Bell },
  { id: "integracoes", nome: "Integrações", icone: Plug },
];

function Conteudo({ id }: { id: string }) {
  const router = useRouter();
  const busca = useSearchParams();
  const inicial = busca.get("secao") as Secao | null;
  const [secao, setSecao] = useState<Secao>(inicial && [...SECOES.map((s) => s.id), "agendamentos"].includes(inicial) ? inicial : "sobre");
  const [salvandoRegras, setSalvandoRegras] = useState(false);
  const [versao, setVersao] = useState(0);
  const [copiado, setCopiado] = useState(false);
  const { calendar, rules, exceptions, isLoading, error, updateCalendar, upsertRules, createException, deleteException, getSlots } = useCalendar(id);

  useEffect(() => { const u = new URL(window.location.href); u.searchParams.set("secao", secao); window.history.replaceState(null, "", u.toString()); }, [secao]);

  if (isLoading) return <div className="ag-mod module-shell-bg ag-centro"><Loader2 size={24} className="animate-spin ag-mut" /></div>;
  if (error || !calendar) {
    return (
      <div className="ag-mod module-shell-bg ag-centro">
        <CalendarX size={32} className="ag-mut" />
        <p className="ag-mut">{error ?? "Agenda não encontrada"}</p>
        <button type="button" className="ag-b" onClick={() => router.push("/agendamentos")}>Voltar</button>
      </div>
    );
  }

  const salvar = async (p: UpdateAppointmentCalendar) => { const ok = await updateCalendar(p); if (ok) setVersao((v) => v + 1); return ok; };
  const salvarRegras = async (r: Parameters<typeof upsertRules>[0]) => { setSalvandoRegras(true); await upsertRules(r); setSalvandoRegras(false); setVersao((v) => v + 1); };
  const link = buildPublicUrl(`/agendar/${calendar.slug}`);
  const copiar = () => void navigator.clipboard.writeText(link).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1800); });
  const ativa = calendar.status === "active";
  const s = calendar.settings ?? {};
  const pronto: Record<Secao, boolean | null> = {
    sobre: !!calendar.name, horarios: rules.some((r) => r.is_available), pagina: true,
    destino: !!s.responsavel?.profile_id || !!s.crm?.stage_id, avisos: !!s.responsavel?.profile_id || !!s.notifications?.enabled, integracoes: null, agendamentos: null,
  };

  return (
    <div className="ag-mod module-shell-bg">
      <header className="ag-ed-cab">
        <button type="button" className="ag-volta" onClick={() => router.push("/agendamentos")} aria-label="Voltar para as agendas"><ArrowLeft size={18} /></button>
        <div className="min-w-0"><span className="ag-rot">Agenda</span><h1>{calendar.name}</h1></div>
        <div className="ag-ed-acoes">
          <span className={`ag-chip ${ativa ? "ok" : ""}`}>{ativa ? "● Recebendo agendamentos" : "Arquivada"}</span>
          <button type="button" className="ag-b" onClick={copiar}>{copiado ? <Check size={15} /> : <Link2 size={15} />}<span className="max-sm:hidden">{copiado ? "Copiado" : "Copiar link"}</span></button>
          <a className="ag-b" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /><span className="max-sm:hidden">Abrir página</span></a>
        </div>
      </header>

      <div className="ag-ed">
        <nav className="ag-vidro ag-nav" aria-label="Seções da agenda">
          {SECOES.map(({ id: k, nome, icone: I }) => (
            <button key={k} type="button" className={secao === k ? "on" : ""} onClick={() => setSecao(k)}>
              <I size={17} /><span>{nome}</span>
              {pronto[k] === true && <i className="ag-ok"><Check size={11} strokeWidth={3} /></i>}
              {pronto[k] === false && <i className="ag-falta" title="Falta configurar" />}
            </button>
          ))}
          <span className="ag-nav-fio" />
          <button type="button" className={secao === "agendamentos" ? "on" : ""} onClick={() => setSecao("agendamentos")}><List size={17} /><span>Agendamentos</span></button>
        </nav>

        <AnimatePresence mode="wait" initial={false}>
          <motion.section key={secao} className="ag-vidro ag-painel" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .16 }}>
            {secao === "sobre" && <><div><h3>Sobre a reunião</h3><p className="ag-intro">Nome, duração, onde acontece, fuso e limites.</p></div><BasicInfoTab calendar={calendar} onSave={salvar} /></>}
            {secao === "horarios" && <>
              <div><h3>Quando dá pra marcar</h3><p className="ag-intro">Os horários da semana e, embaixo, as datas fechadas (feriados, folgas).</p></div>
              <HorariosTab rules={rules} isSaving={salvandoRegras} calendarId={calendar.id} timezone={calendar.timezone} onSave={salvarRegras} getSlots={getSlots} />
              <div className="ag-sub-sec"><h4>Exceções</h4><ExceptionsTab exceptions={exceptions} onCreate={async (e) => { const r = await createException(e); setVersao((v) => v + 1); return r; }} onDelete={async (x) => { const r = await deleteException(x); setVersao((v) => v + 1); return r; }} /></div>
            </>}
            {secao === "pagina" && <><div><h3>Página e formulário</h3><p className="ag-intro">Visual da página, o que a pessoa preenche (incluindo o país) e a confirmação.</p></div><PaginaPublicaTab calendar={calendar} onSave={salvar} /></>}
            {secao === "destino" && <ResponsavelCrmSecao calendar={calendar} onSave={salvar} />}
            {secao === "avisos" && <>
              <AvisosSecao calendar={calendar} onSave={salvar} onIrParaResponsavel={() => setSecao("destino")} />
              <div className="ag-sub-sec"><h4>Texto do aviso</h4><NotificacoesTab calendar={calendar} onSave={salvar} /></div>
            </>}
            {secao === "integracoes" && <>
              <div><h3>Integrações</h3><p className="ag-intro">Google Agenda (para criar o evento e o Meet) e conversões do Pixel da Meta.</p></div>
              <div className="ag-grade-int"><GoogleCalendarCard /><MetaPixelConversionCard calendarId={calendar.id} triggerEvent="booking.created" /><MetaPixelConversionCard calendarId={calendar.id} triggerEvent="booking.confirmed" /></div>
            </>}
            {secao === "agendamentos" && <AgendamentosDaAgenda calendarId={calendar.id} timezone={calendar.timezone} />}
          </motion.section>
        </AnimatePresence>

        <aside className="ag-prev" aria-label="Prévia da página">
          <div className="ag-prev-cab"><span className="ag-rot">Prévia da página</span><button type="button" onClick={() => setVersao((v) => v + 1)} aria-label="Atualizar prévia"><RotateCw size={14} /></button></div>
          <div className="ag-tel"><div className="ag-tel-tela"><iframe key={versao} src={`/agendar/${calendar.slug}?previa=1`} title="Prévia da página de agendamento" /></div></div>
          <small className="ag-dica">Atualiza quando você salva.</small>
        </aside>
      </div>
    </div>
  );
}

export default function CalendarDetailPage({ params }: { params: { id: string } }) {
  return <Suspense fallback={<div className="ag-mod module-shell-bg ag-centro"><Loader2 size={24} className="animate-spin ag-mut" /></div>}><Conteudo id={params.id} /></Suspense>;
}
