"use client";

import { useState, useCallback, useEffect, useMemo, useRef, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, MapPin, Video, User, Check, AlertCircle, Loader2, ChevronLeft, ChevronRight, Globe, CalendarDays, CalendarPlus } from "lucide-react";
import type { AdminSlot, CreatePublicBookingPayload, PublicBookingResult, AppointmentCustomField } from "@/types/appointments";
import { useBookingWidget } from "@/hooks/useBookingWidget";
import {
  getPageSettings, getSuccessSettings, getStandardFieldVisibility,
  formatDuration, formatLocationLabel, collectBookingAttribution, addDaysToDateStr,
  type StandardFieldVisibilityKey,
} from "@/lib/booking-widget/format";
import { PaisPicker } from "@/components/shared/PaisPicker";
import { PAISES_PADRAO, paisDoNavegador, paisPorCodigo } from "@/lib/paises";
import { deslocamento } from "@/lib/appointments/fusos";
import "./agendar.css";

type Step = "picking" | "form" | "success";

const DIAS_NA_TIRA = 30;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const SEMANA_LONGA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

const partes = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return { y, m, d: dd, dow: new Date(Date.UTC(y, m - 1, dd)).getUTCDay() }; };
const diaLongo = (d: string) => { const p = partes(d); return `${SEMANA_LONGA[p.dow].replace(/^./, (c) => c.toUpperCase())}, ${p.d} de ${MESES[p.m - 1]}`; };

function cidadeDoFuso(tz: string) { return (tz.split("/").pop() ?? tz).replace(/_/g, " "); }

/** Hora do horário no fuso escolhido e, se cair em outro dia, o aviso. */
function horaNoFuso(iso: string, tz: string, dataDoCalendario: string) {
  const d = new Date(iso);
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });
  const dia = d.toLocaleDateString("sv-SE", { timeZone: tz });
  return { hora, outroDia: dia !== dataDoCalendario ? (dia > dataDoCalendario ? "dia seguinte" : "dia anterior") : null, dia };
}

function arquivoIcs(titulo: string, inicio: string, fim: string, local: string) {
  const f = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Genesy//Agendamentos//PT", "BEGIN:VEVENT", `UID:${f(inicio)}-${Math.random().toString(36).slice(2)}@genesy`, `DTSTAMP:${f(new Date().toISOString())}`, `DTSTART:${f(inicio)}`, `DTEND:${f(fim)}`, `SUMMARY:${titulo.replace(/[,;]/g, " ")}`, local ? `LOCATION:${local.replace(/[,;]/g, " ")}` : "", "END:VEVENT", "END:VCALENDAR"].filter(Boolean);
  const blob = new Blob([linhas.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "agendamento.ics"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ── Campo personalizado ────────────────────────────────────────────────────────

function CampoPersonalizado({ field, value, onChange }: { field: AppointmentCustomField; value: unknown; onChange: (v: unknown) => void }) {
  if (field.type === "textarea") return <textarea className="ap-in ap-area" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={field.placeholder} required={field.required} rows={3} />;
  if (field.type === "select" || field.type === "radio") {
    return <div className="ap-opcoes">{(field.options ?? []).map((o) => <button type="button" key={o} className={`ap-opcao${value === o ? " on" : ""}`} onClick={() => onChange(o)}>{o}</button>)}
      {field.required && <input tabIndex={-1} aria-hidden className="pp-req" required value={(value as string) ?? ""} onChange={() => {}} />}</div>;
  }
  if (field.type === "multiselect" || field.type === "checkbox") {
    const sel = (value as string[]) ?? [];
    return <div className="ap-opcoes">{(field.options ?? []).map((o) => <button type="button" key={o} className={`ap-opcao${sel.includes(o) ? " on" : ""}`} onClick={() => onChange(sel.includes(o) ? sel.filter((x) => x !== o) : [...sel, o])}>{sel.includes(o) && <Check size={14} />}{o}</button>)}</div>;
  }
  const tipo = field.type === "email" ? "email" : field.type === "number" ? "number" : field.type === "date" ? "date" : field.type === "time" ? "time" : field.type === "url" ? "url" : field.type === "phone" ? "tel" : "text";
  return <input className="ap-in" type={tipo} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={field.placeholder} required={field.required} />;
}

// ── Página ─────────────────────────────────────────────────────────────────────

export function BookingClient({ slug }: { slug: string }) {
  const { calendar, host, isLoading, loadError, today, maxDate, isDayAvailable, selectedDate, selectDate, slots, isFetchingSlots, fetchSlots, visibleDays } = useBookingWidget(slug);

  const [step, setStep] = useState<Step>("picking");
  const [selectedSlot, setSelectedSlot] = useState<AdminSlot | null>(null);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [pais, setPais] = useState<string | null>(null);
  const [empresa, setEmpresa] = useState("");
  const [cargo, setCargo] = useState("");
  const [cidade, setCidade] = useState("");
  const [obs, setObs] = useState("");
  const [respostas, setRespostas] = useState<Record<string, unknown>>({});
  const [lgpdOk, setLgpdOk] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<PublicBookingResult | null>(null);
  const [atribuicao] = useState(collectBookingAttribution);
  const [fusoVisitante, setFusoVisitante] = useState<string>("America/Sao_Paulo");
  const tiraRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [formOk, setFormOk] = useState(false);
  const conferirForm = useCallback(() => { setFormOk(!!formRef.current?.checkValidity()); }, []);

  useEffect(() => { const t = setTimeout(conferirForm, 0); return () => clearTimeout(t); }, [conferirForm, step, nome, email, telefone, pais, empresa, cargo, cidade, obs, respostas, lgpdOk]);
  useEffect(() => { try { setFusoVisitante(Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo"); } catch { /* fica o padrão */ } }, []);

  const page = calendar ? getPageSettings(calendar) : null;
  const success = calendar ? getSuccessSettings(calendar) : null;
  const cor = page?.brand_color || "#1d7fd6";
  const local = calendar ? formatLocationLabel(calendar) : "";
  const sugeridos = calendar?.settings?.form?.paises_sugeridos?.length ? calendar.settings.form.paises_sugeridos : PAISES_PADRAO;

  // País inicial: o do navegador, se estiver entre os sugeridos; senão o primeiro sugerido.
  useEffect(() => {
    if (!calendar || pais) return;
    const doNavegador = paisDoNavegador();
    setPais(doNavegador && sugeridos.includes(doNavegador) ? doNavegador : sugeridos[0] ?? "BR");
  }, [calendar, pais, sugeridos]);

  const usaFusoVisitante = calendar?.settings?.page?.fuso_visitante !== false;
  const fusoExibido = calendar ? (usaFusoVisitante ? fusoVisitante : calendar.timezone) : "America/Sao_Paulo";
  const rotuloFuso = `${cidadeDoFuso(fusoExibido)} (${deslocamento(fusoExibido).texto})`;

  const dias = useMemo(() => {
    if (!calendar) return [] as string[];
    const lista: string[] = [];
    for (let i = 0; i < DIAS_NA_TIRA; i++) { const d = addDaysToDateStr(today, i); if (d > maxDate) break; lista.push(d); }
    return lista;
  }, [calendar, today, maxDate]);

  const rolarTira = (dir: number) => tiraRef.current?.scrollBy({ left: dir * 280, behavior: "smooth" });
  useEffect(() => { // mantém o dia escolhido visível
    if (!selectedDate || !tiraRef.current) return;
    tiraRef.current.querySelector<HTMLElement>(`[data-dia="${selectedDate}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [selectedDate]);

  const escolherDia = useCallback((d: string) => { setSelectedSlot(null); void selectDate(d); }, [selectDate]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || !calendar) return;
    setEnviando(true); setErro(null);
    const ddi = paisPorCodigo(pais)?.ddi;
    const tel = telefone.trim();
    const payload: CreatePublicBookingPayload = {
      starts_at: selectedSlot.startsAt,
      visitor_name: nome.trim(),
      visitor_email: email.trim(),
      visitor_phone: tel ? (ddi && !tel.startsWith("+") ? `+${ddi} ${tel}` : tel) : undefined,
      visitor_company: empresa.trim() || undefined,
      visitor_role: cargo.trim() || undefined,
      visitor_city: cidade.trim() || undefined,
      visitor_country: vis("country") !== "hidden" && pais ? pais : undefined,
      visitor_notes: obs.trim() || undefined,
      visitor_timezone: fusoVisitante,
      custom_form_responses: respostas,
      lgpd_accepted: lgpdOk || undefined,
      attribution: atribuicao,
    };
    try {
      const res = await fetch(`/api/agendar/${slug}/book`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json() as { booking?: PublicBookingResult; error?: string };
      if (!res.ok) {
        setErro(data.error ?? "Não deu pra confirmar. Tente de novo.");
        if (res.status === 409) { setStep("picking"); setSelectedSlot(null); if (selectedDate) await fetchSlots(selectedDate); }
      } else {
        setResultado(data.booking ?? null);
        setStep("success");
        if (success?.redirect_url) setTimeout(() => { window.location.href = success.redirect_url!; }, 4000);
      }
    } catch {
      setErro("Sem conexão. Confira sua internet e tente de novo.");
    } finally { setEnviando(false); }
  };

  const vis = (k: StandardFieldVisibilityKey | "country") => calendar ? (k === "country" ? ((calendar.settings?.form?.standard_fields?.country as "required" | "optional" | "hidden" | undefined) ?? "optional") : getStandardFieldVisibility(calendar, k)) : "hidden";
  const rot = (texto: string, k: StandardFieldVisibilityKey | "country") => <>{texto}{vis(k) !== "required" && <em> (opcional)</em>}</>;

  if (isLoading) return <div className="ap-raiz ap-centro"><Loader2 size={22} className="animate-spin" style={{ color: "#94a3b8" }} /></div>;
  if (loadError || !calendar || !page) {
    return <div className="ap-raiz ap-centro"><div className="ap-vazio"><AlertCircle size={30} /><b>Agenda indisponível</b><span>{loadError ?? "Não encontramos essa agenda. Confira o link."}</span></div></div>;
  }

  const lgpd = calendar.settings?.lgpd;
  const mostraLgpd = lgpd?.enabled && lgpd.title;
  const campos = [...(calendar.custom_fields ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const passo = step === "picking" ? (selectedSlot ? 2 : 1) : 3;
  const Icone = calendar.meeting_provider && calendar.meeting_provider !== "none" ? Video : MapPin;
  const semDias = visibleDays.length === 0;
  const horaEscolhida = selectedSlot && selectedDate ? horaNoFuso(selectedSlot.startsAt, fusoExibido, selectedDate) : null;
  const fimEscolhido = selectedSlot ? new Date(selectedSlot.endsAt ?? new Date(new Date(selectedSlot.startsAt).getTime() + calendar.duration_minutes * 60000).toISOString()) : null;
  const horaFim = fimEscolhido ? fimEscolhido.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: fusoExibido }) : "";
  const diaEscolhidoTexto = horaEscolhida ? diaLongo(horaEscolhida.dia) : "";
  const iniciais = (page.title || calendar.name).trim().charAt(0).toUpperCase();

  return (
    <div className="ap-raiz" style={{ "--marca": cor } as CSSProperties}>
      <main className="ap-caixa">
        {page.cover_image_url && <div className="ap-capa" style={{ backgroundImage: `url(${page.cover_image_url})` }} />}
        <header className="ap-topo">
          {page.logo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={page.logo_url} alt="" className="ap-logo-img" />
            : <span className="ap-logo">{iniciais}</span>}
          <h1>{page.title}</h1>
          {(page.subtitle || calendar.description) && <p className="ap-sub">{page.subtitle || calendar.description}</p>}
          <div className="ap-meta">
            <span><Clock size={15} />{formatDuration(calendar.duration_minutes)}</span>
            {local && <span><Icone size={15} />{local}</span>}
            {host && <span><User size={15} />{host.name}</span>}
          </div>
          {page.welcome_message && <p className="ap-boas">{page.welcome_message}</p>}
        </header>

        {step !== "success" && (
          <div className="ap-passos" aria-label={`Passo ${passo} de 3`}>
            {["Dia", "Horário", "Seus dados"].map((t, i) => (
              <div key={t} className={`ap-passo${passo > i ? " on" : ""}`}><i /><span>{t}</span></div>
            ))}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {step === "picking" && (
            <motion.section key="picking" className="ap-sec" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .2 }}>
              <div className="ap-linha-t"><b>Escolha o dia</b>
                <div className="ap-setas"><button type="button" onClick={() => rolarTira(-1)} aria-label="Dias anteriores"><ChevronLeft size={16} /></button><button type="button" onClick={() => rolarTira(1)} aria-label="Próximos dias"><ChevronRight size={16} /></button></div>
              </div>
              {semDias ? <p className="ap-aviso">Nenhum horário livre nos próximos dias. Volte mais tarde.</p> : (
                <div className="ap-tira" ref={tiraRef}>
                  {dias.map((d, i) => {
                    const p = partes(d), livre = isDayAvailable(d), on = d === selectedDate;
                    const mudaMes = i === 0 || partes(dias[i - 1]).m !== p.m;
                    return (
                      <button key={d} type="button" data-dia={d} disabled={!livre} className={`ap-dia${on ? " on" : ""}${livre ? "" : " x"}`} onClick={() => escolherDia(d)} aria-pressed={on} aria-label={diaLongo(d)}>
                        <small>{d === today ? "hoje" : SEMANA_CURTA[p.dow]}</small><b>{p.d}</b><em>{mudaMes || on ? MESES[p.m - 1].slice(0, 3) : "\u00a0"}</em>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedDate && (
                <div className="ap-horas-bloco">
                  <b className="ap-dia-t">{diaLongo(selectedDate)}</b>
                  {isFetchingSlots ? <div className="ap-horas">{Array.from({ length: 6 }).map((_, i) => <span key={i} className="ap-hora esq" />)}</div>
                    : slots.length === 0 ? <p className="ap-aviso">Esse dia já está cheio. Escolha outro.</p>
                    : <div className="ap-horas">{slots.map((s) => { const h = horaNoFuso(s.startsAt, fusoExibido, selectedDate); const on = selectedSlot?.startsAt === s.startsAt; return (
                        <button key={s.startsAt} type="button" className={`ap-hora${on ? " on" : ""}`} onClick={() => { setSelectedSlot(s); setErro(null); }}>{h.hora}{h.outroDia && <small>{h.outroDia}</small>}</button>
                      ); })}</div>}
                </div>
              )}
              <p className="ap-fuso"><Globe size={14} />Horários em {rotuloFuso}</p>
              {erro && <p className="ap-erro"><AlertCircle size={15} />{erro}</p>}
              <div className="ap-fixo"><button type="button" className="ap-btn" disabled={!selectedSlot} onClick={() => { setStep("form"); setErro(null); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{selectedSlot ? `Continuar com ${horaEscolhida?.hora}` : "Escolha um horário"}</button></div>
            </motion.section>
          )}

          {step === "form" && selectedSlot && (
            <motion.section key="form" className="ap-sec" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .2 }}>
              <div className="ap-escolha"><CalendarDays size={19} /><div><b>{diaEscolhidoTexto}</b><span>{horaEscolhida?.hora} às {horaFim} · {rotuloFuso}</span></div>
                <button type="button" onClick={() => { setStep("picking"); setErro(null); }}>Trocar</button></div>
              <form className="ap-form" onSubmit={enviar} ref={formRef} onInput={conferirForm} onChange={conferirForm}>
                <label>Nome<input className="ap-in" value={nome} onChange={(e) => setNome(e.target.value)} required autoComplete="name" placeholder="Seu nome completo" /></label>
                {vis("country") !== "hidden" && <div className="ap-campo"><span className="ap-rot">{rot("País", "country")}</span><PaisPicker value={pais} onChange={setPais} sugeridos={sugeridos} required={vis("country") === "required"} /></div>}
                {vis("phone") !== "hidden" && (
                  <div className="ap-campo"><label className="ap-rot" htmlFor="ap-telefone">{rot("WhatsApp", "phone")}</label>
                    <div className="ap-tel"><PaisPicker variante="ddi" value={pais} onChange={setPais} sugeridos={sugeridos} /><input id="ap-telefone" className="ap-in" type="tel" inputMode="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} required={vis("phone") === "required"} autoComplete="tel-national" placeholder={pais === "BR" ? "(83) 99999-9999" : "Seu número"} /></div>
                  </div>
                )}
                <label>E-mail<input className="ap-in" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="voce@email.com" /></label>
                {vis("company") !== "hidden" && <label>{rot("Empresa", "company")}<input className="ap-in" value={empresa} onChange={(e) => setEmpresa(e.target.value)} required={vis("company") === "required"} autoComplete="organization" /></label>}
                {vis("role") !== "hidden" && <label>{rot("Cargo", "role")}<input className="ap-in" value={cargo} onChange={(e) => setCargo(e.target.value)} required={vis("role") === "required"} autoComplete="organization-title" /></label>}
                {vis("city") !== "hidden" && <label>{rot("Cidade", "city")}<input className="ap-in" value={cidade} onChange={(e) => setCidade(e.target.value)} required={vis("city") === "required"} autoComplete="address-level2" /></label>}
                {campos.map((f) => (
                  <div key={f.id} className="ap-campo"><span className="ap-rot">{f.label}{!f.required && <em> (opcional)</em>}</span>
                    <CampoPersonalizado field={f} value={respostas[f.id]} onChange={(v) => setRespostas((r) => ({ ...r, [f.id]: v }))} />
                    {f.help && <small className="ap-ajuda">{f.help}</small>}
                  </div>
                ))}
                {vis("notes") !== "hidden" && <label>{rot("Quer adiantar algo?", "notes")}<textarea className="ap-in ap-area" rows={3} value={obs} onChange={(e) => setObs(e.target.value)} required={vis("notes") === "required"} placeholder="Conte em poucas palavras o que quer tratar" /></label>}
                {mostraLgpd && (
                  <label className="ap-lgpd"><input type="checkbox" checked={lgpdOk} onChange={(e) => setLgpdOk(e.target.checked)} required /><i>{lgpdOk && <Check size={13} strokeWidth={3} />}</i>
                    <span>{lgpd!.text || "Li e aceito a "}{lgpd!.link ? <a href={lgpd!.link} target="_blank" rel="noopener noreferrer">{lgpd!.title}</a> : <b>{lgpd!.title}</b>}</span></label>
                )}
                {erro && <p className="ap-erro"><AlertCircle size={15} />{erro}</p>}
                <div className="ap-fixo"><button type="submit" className="ap-btn" disabled={enviando || !formOk}>{enviando && <Loader2 size={17} className="animate-spin" />}{formOk || enviando ? "Confirmar agendamento" : "Preencha os campos para confirmar"}</button></div>
              </form>
            </motion.section>
          )}

          {step === "success" && success && (
            <motion.section key="ok" className="ap-sec ap-ok" initial={{ opacity: 0, scale: .98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .25 }}>
              <span className="ap-selo"><Check size={34} strokeWidth={2.6} /></span>
              <h2>{success.title}</h2>
              <p>{success.message}</p>
              <div className="ap-resumo">
                <div><CalendarDays size={17} /><b>{diaEscolhidoTexto}</b></div>
                <div><Clock size={17} />{horaEscolhida?.hora} às {horaFim} · {rotuloFuso}</div>
                {local && <div><Icone size={17} />{local}</div>}
                {host && <div><User size={17} />com {host.name}</div>}
              </div>
              {resultado && <button type="button" className="ap-btn" onClick={() => arquivoIcs(page.title || calendar.name, resultado.starts_at, resultado.ends_at, local)}><CalendarPlus size={17} />Salvar na minha agenda</button>}
              {success.redirect_url && success.button_label && <a href={success.redirect_url} className="ap-btn ap-btn-2">{success.button_label}</a>}
              {success.redirect_url && <small className="ap-ajuda">Redirecionando em instantes…</small>}
            </motion.section>
          )}
        </AnimatePresence>
      </main>
      <p className="ap-rodape">Agendamento por <b>Genesy</b></p>
    </div>
  );
}
