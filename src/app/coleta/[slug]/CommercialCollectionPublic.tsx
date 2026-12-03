"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Building2, Check, Loader2, Search, SkipForward, Star, UserPlus } from "lucide-react";
import type { FormStep, LogicRule } from "@/types";
import { COMMERCIAL_BROKER_NAME_MAX_LENGTH, COMMERCIAL_LONG_TEXT_MIN_LENGTH, cleanCommercialBrokerName, commercialBrokerNameKey, findCommercialBrokerByName, isCommercialAnswerValid, isValidCommercialBrokerName } from "@/lib/clientes/commercial-intelligence";
import { commercialQuestionPath, nextCommercialQuestionIndex } from "@/lib/clientes/commercial-question-logic";

type PublicCollection = { id: string; name: string; clientName?: string; period_end?: string; developments: Array<{ name: string }>; questions: FormStep[]; logicRules: LogicRule[] };
type Broker = { id: string; name: string; developmentNames: string[] };

export function CommercialCollectionPublic({ slug }: { slug: string }) {
  const [collection, setCollection] = useState<PublicCollection | null>(null);
  const [brokers, setBrokers] = useState<Broker[]>([]);
  const [brokerId, setBrokerId] = useState("");
  const [typedName, setTypedName] = useState("");
  const [identified, setIdentified] = useState(false);
  const [developmentIndex, setDevelopmentIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [questionHistory, setQuestionHistory] = useState<number[]>([]);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [submittedDevelopments, setSubmittedDevelopments] = useState(0);
  const [showDevelopmentIntro, setShowDevelopmentIntro] = useState(false);
  const [error, setError] = useState("");
  const autoAdvanceTimer = useRef<number | null>(null);

  useEffect(() => {
    fetch(`/api/commercial-collections/${slug}`).then(async (response) => {
      const json = await response.json(); if (!response.ok) throw new Error(json.error);
      const loadedBrokers = json.brokers as Broker[];
      const storageKey = json.collection.clientName ?? json.collection.id;
      // Quem já respondeu neste aparelho volta com o nome preenchido (e no topo da lista).
      const rememberedId = localStorage.getItem(`genesy-commercial-broker:${storageKey}`);
      const rememberedName = localStorage.getItem(`genesy-commercial-broker-name:${storageKey}`) ?? "";
      const remembered = loadedBrokers.find((broker) => broker.id === rememberedId) ?? findCommercialBrokerByName(loadedBrokers, rememberedName);
      setCollection(json.collection);
      setBrokers(remembered ? [remembered, ...loadedBrokers.filter((broker) => broker.id !== remembered.id)] : loadedBrokers);
      if (remembered) setBrokerId(remembered.id);
      else if (rememberedName) setTypedName(rememberedName);
    }).catch((reason) => setError(reason instanceof Error ? reason.message : "Não foi possível abrir a coleta")).finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => () => {
    if (autoAdvanceTimer.current !== null) window.clearTimeout(autoAdvanceTimer.current);
  }, []);

  const development = collection?.developments[developmentIndex];
  const question = collection?.questions[questionIndex];
  const brokerName = brokers.find((broker) => broker.id === brokerId)?.name ?? cleanCommercialBrokerName(typedName);
  const storageKey = collection?.clientName ?? collection?.id ?? "";
  const totalSteps = collection ? collection.developments.length * collection.questions.length : 0;
  const currentStep = collection ? developmentIndex * collection.questions.length + questionIndex + 1 : 0;
  const progress = totalSteps ? Math.round((currentStep / totalSteps) * 100) : 0;
  const currentValid = question ? isAnswerValid(question, answers[question.id]) : false;

  function rememberBroker(broker?: { id: string; name: string }) {
    if (!storageKey) return;
    if (broker?.id) {
      setBrokerId(broker.id);
      setBrokers((current) => current.some((item) => item.id === broker.id) ? current : [{ id: broker.id, name: broker.name, developmentNames: collection?.developments.map((item) => item.name) ?? [] }, ...current]);
      localStorage.setItem(`genesy-commercial-broker:${storageKey}`, broker.id);
    }
    const name = broker?.name ?? brokerName;
    if (name) localStorage.setItem(`genesy-commercial-broker-name:${storageKey}`, name);
  }

  function identify() {
    if (!collection) return;
    const selectedBroker = brokers.find((broker) => broker.id === brokerId) ?? findCommercialBrokerByName(brokers, typedName);
    if (!selectedBroker && !isValidCommercialBrokerName(typedName)) return;
    if (selectedBroker) {
      setBrokerId(selectedBroker.id);
      setCollection((current) => current ? { ...current, developments: current.developments.filter((development) => selectedBroker.developmentNames.includes(development.name)) } : current);
    }
    localStorage.setItem(`genesy-commercial-broker-name:${storageKey}`, selectedBroker?.name ?? cleanCommercialBrokerName(typedName));
    setIdentified(true);
    setShowDevelopmentIntro(true);
  }

  function advance(nextAnswers = answers) {
    if (!collection || !question || !isAnswerValid(question, nextAnswers[question.id])) return;
    setError("");
    const nextIndex = nextCommercialQuestionIndex(collection.questions, collection.logicRules, questionIndex, nextAnswers);
    if (nextIndex >= 0) {
      setQuestionHistory((history) => [...history, questionIndex]);
      setQuestionIndex(nextIndex);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    void submit(nextAnswers);
  }

  function answerAndAdvance(value: unknown) {
    if (!question) return;
    const nextAnswers = { ...answers, [question.id]: value };
    setAnswers(nextAnswers);
    if (autoAdvanceTimer.current !== null) window.clearTimeout(autoAdvanceTimer.current);
    autoAdvanceTimer.current = window.setTimeout(() => {
      autoAdvanceTimer.current = null;
      advance(nextAnswers);
    }, 360);
  }

  async function skipDevelopment() {
    if (!collection || saving) return;
    if (autoAdvanceTimer.current !== null) {
      window.clearTimeout(autoAdvanceTimer.current);
      autoAdvanceTimer.current = null;
    }
    setSaving(true);
    setError("");
    const response = await fetch(`/api/commercial-collections/${slug}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "skip", broker_id: brokerId || undefined, broker_name: brokerName, development_name: development?.name }),
    });
    const json = await response.json();
    setSaving(false);
    if (!response.ok) { setError(json.error ?? "Não foi possível registrar a não participação"); return; }
    rememberBroker(json.broker);
    setAnswers({});
    setQuestionIndex(0);
    setQuestionHistory([]);
    if (developmentIndex + 1 >= collection.developments.length) {
      setDone(true);
      return;
    }
    setDevelopmentIndex((value) => value + 1);
    setShowDevelopmentIntro(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(finalAnswers = answers) {
    const allValid = collection && commercialQuestionPath(collection.questions, collection.logicRules, finalAnswers).every((item) => isAnswerValid(item, finalAnswers[item.id]));
    if (!collection || !development || !brokerName || !allValid) return;
    setSaving(true); setError("");
    let respondentKey = localStorage.getItem("genesy-commercial-respondent-key");
    if (!respondentKey) { respondentKey = crypto.randomUUID(); localStorage.setItem("genesy-commercial-respondent-key", respondentKey); }
    const response = await fetch(`/api/commercial-collections/${slug}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ broker_id: brokerId || undefined, broker_name: brokerName, development_name: development.name, answers: finalAnswers, respondent_key: respondentKey }) });
    const json = await response.json(); setSaving(false);
    if (!response.ok) { setError(json.error ?? "Não foi possível salvar"); return; }
    setSubmittedDevelopments((value) => value + 1);
    rememberBroker(json.broker);
    if (developmentIndex + 1 >= collection.developments.length) setDone(true);
    else { setDevelopmentIndex((value) => value + 1); setQuestionIndex(0); setQuestionHistory([]); setAnswers({}); setShowDevelopmentIntro(true); window.scrollTo({ top: 0, behavior: "smooth" }); }
  }

  if (loading) return <main className="grid min-h-dvh place-items-center bg-[#050607] text-white"><Loader2 className="animate-spin text-[#aeb7bd]" /></main>;
  if (error && !collection) return <BrandShell><div className="text-center"><BrandMark /><Building2 className="mx-auto mb-4 mt-8 text-[#707b82]" /><h1 className="text-xl font-semibold">Coleta indisponível</h1><p className="mt-2 text-sm text-[#8d969c]">{error}</p></div></BrandShell>;
  if (!collection) return null;
  if (done) return <BrandShell><div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/[.045] p-8 text-center shadow-2xl backdrop-blur-xl"><BrandMark /><div className="mx-auto mt-8 grid h-14 w-14 place-items-center rounded-full border border-emerald-300/25 bg-emerald-400/10 text-emerald-300"><Check /></div><h1 className="mt-5 text-2xl font-semibold">{submittedDevelopments ? "Feedback enviado" : "Formulário encerrado"}</h1><p className="mt-2 text-sm leading-6 text-[#8d969c]">{submittedDevelopments ? `Obrigado, ${brokerName}. Suas respostas já fazem parte da Análise Comercial.` : `Tudo certo, ${brokerName}. Nenhuma resposta foi registrada.`}</p></div></BrandShell>;

  if (!identified) return <BrandShell><div className="w-full max-w-md"><div className="mb-7 text-center"><BrandMark /><h1 className="mt-6 text-2xl font-semibold">Antes de começar, quem é você?</h1><p className="mt-2 text-sm text-[#8d969c]">{brokers.length ? "Escolha seu nome ou digite, se for a primeira vez. Nas próximas, ele já vem preenchido." : "Digite seu nome. Nas próximas vezes, ele já vem preenchido."}</p></div><section className="rounded-3xl border border-white/10 bg-white/[.045] p-6 shadow-[0_28px_90px_rgba(0,0,0,.48)] backdrop-blur-xl"><BrokerChooser brokers={brokers} value={brokerId} onChange={(id) => setBrokerId(id)} typedName={typedName} onTypedNameChange={(name) => { setTypedName(name); setBrokerId(""); }} onSubmit={identify} /><button disabled={!brokerId && !isValidCommercialBrokerName(typedName)} onClick={identify} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#c3c9cd]/20 bg-[#b0b8c1] px-5 py-3 text-sm font-semibold text-[#08090a] shadow-[0_1px_10px_rgba(176,184,193,.10)] transition hover:bg-[#c3c9cd] active:bg-[#a4adb4] disabled:opacity-40">Continuar <ArrowRight size={16} /></button></section></div></BrandShell>;

  if (showDevelopmentIntro && development) return <BrandShell><motion.div initial={{ y: 14 }} animate={{ y: 0 }} className="w-full max-w-lg text-center"><BrandMark /><p className="mt-8 text-[10px] font-semibold uppercase tracking-[.28em] text-[#8d969c]">{developmentIndex === 0 ? "Vamos começar" : "Próxima campanha"}</p><h1 className="mt-5 text-2xl font-semibold leading-tight text-[#f2f3f4] sm:text-4xl">{developmentIndex === 0 ? <>Ok, vamos começar pela campanha do <span className="text-[#b8c0c5]">{development.name}</span>.</> : <>Agora você responderá sobre a campanha do <span className="text-[#b8c0c5]">{development.name}</span>.</>}</h1><p className="mx-auto mt-4 max-w-md text-sm leading-6 text-[#7f898f]">Responda às perguntas a seguir com base na sua experiência com este empreendimento.</p><div className="mx-auto mt-8 flex max-w-sm flex-col gap-3"><button type="button" onClick={() => setShowDevelopmentIntro(false)} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-[#c3c9cd]/20 bg-[#b0b8c1] px-6 py-3 text-sm font-semibold text-[#08090a] shadow-[0_1px_10px_rgba(176,184,193,.10)] transition hover:bg-[#c3c9cd] active:bg-[#a4adb4]">Responder sobre este empreendimento <ArrowRight size={16} /></button><button type="button" onClick={skipDevelopment} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-rose-400/20 bg-gradient-to-r from-rose-950/70 via-rose-900/55 to-red-950/70 px-5 py-3 text-xs font-medium text-rose-100 shadow-[0_12px_34px_rgba(244,63,94,.10)] transition hover:border-rose-300/35 hover:brightness-110"><SkipForward size={14} />{developmentIndex + 1 >= collection.developments.length ? "Não participo desta campanha · Encerrar" : "Não participo desta campanha · Pular"}</button></div></motion.div></BrandShell>;

  return <main className="min-h-dvh bg-[#050607] bg-[radial-gradient(circle_at_12%_5%,rgba(176,184,192,.10),transparent_32%),radial-gradient(circle_at_90%_90%,rgba(96,106,112,.08),transparent_30%)] px-4 py-8 text-white sm:py-12">
    <div className="mx-auto max-w-2xl">
      <header className="mb-7"><BrandMark align="left" /><h1 className="mt-6 text-2xl font-semibold sm:text-3xl">{commercialPeriodTitle(collection.period_end)}</h1><p className="mt-2 text-sm text-[#8d969c]">{collection.clientName} · leva menos de 3 minutos</p></header>
      <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-[#707b82] to-[#c3c9cd] transition-all" style={{ width: `${progress}%` }} /></div>
      <section className="rounded-3xl border border-white/10 bg-white/[.045] p-5 shadow-[0_24px_80px_rgba(0,0,0,.42)] backdrop-blur-xl sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-3"><span className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#8d969c]">Pergunta {questionIndex + 1} de {collection.questions.length}</span><span className="text-[10px] text-[#707b82]">{progress}% concluído</span></div>
        <div className="min-h-[260px] overflow-hidden"><AnimatePresence mode="wait">{question && <motion.div key={`${development?.name}-${question.id}`} initial={{ opacity: 0, x: 22 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -22 }} transition={{ duration: 0.2 }}><p className="mb-4 text-[10px] font-semibold uppercase tracking-[.22em] text-[#aeb7bd]">Campanha · {development?.name}</p><Question question={question} value={answers[question.id]} onChange={(value) => setAnswers((current) => ({ ...current, [question.id]: value }))} onAutoAdvance={question.type === "rating" || question.type === "single_choice" ? answerAndAdvance : undefined} /></motion.div>}</AnimatePresence></div>
        {error && <p className="mt-5 text-sm text-rose-300">{error}</p>}
        <div className="mt-8 flex items-center justify-between gap-3"><button type="button" disabled={!questionHistory.length || saving} onClick={() => { const previous = questionHistory.at(-1); if (previous === undefined) return; setQuestionHistory((history) => history.slice(0, -1)); setQuestionIndex(previous); setError(""); }} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-[#8d969c] disabled:invisible"><ArrowLeft size={16} /> Voltar</button>{question && question.type !== "rating" && question.type !== "single_choice" && <button type="button" disabled={!brokerName || !currentValid || saving} onClick={() => advance()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#c3c9cd]/20 bg-[#b0b8c1] px-5 py-3 text-sm font-semibold text-[#08090a] transition hover:bg-[#c3c9cd] active:bg-[#a4adb4] disabled:cursor-not-allowed disabled:opacity-40">{saving ? <Loader2 size={16} className="animate-spin" /> : nextCommercialQuestionIndex(collection.questions, collection.logicRules, questionIndex, answers) < 0 && developmentIndex + 1 === collection.developments.length ? <Check size={16} /> : <ArrowRight size={16} />}{nextCommercialQuestionIndex(collection.questions, collection.logicRules, questionIndex, answers) < 0 && developmentIndex + 1 === collection.developments.length ? "Enviar respostas" : "Continuar"}</button>}</div>
      </section>
    </div>
  </main>;
}

function Question({ question, value, onChange, onAutoAdvance }: { question: FormStep; value: unknown; onChange: (value: unknown) => void; onAutoAdvance?: (value: unknown) => void }) {
  const ratingValues = question.maxRating === 10
    ? Array.from({ length: 11 }, (_, index) => index)
    : Array.from({ length: question.maxRating ?? 5 }, (_, index) => index + 1);
  const currentRating = typeof value === "number" ? value : undefined;
  const longTextLength = typeof value === "string" ? value.trim().length : 0;
  return <div className="block"><h2 className="mb-2 text-2xl font-semibold leading-tight text-[#f2f3f4] sm:text-3xl">{question.title}{question.required && <span className="ml-1 text-[#aeb7bd]">*</span>}</h2>{question.description && <p className="mb-5 text-sm leading-6 text-[#8d969c]">{question.description}</p>}
    {question.type === "rating" && question.maxRating === 10 ? <div className="mt-7"><div className="flex flex-nowrap gap-1 sm:gap-2" role="radiogroup" aria-label="Nota de 0 a 10">{ratingValues.map((rating) => { const selected = currentRating === rating; const color = scoreColor(rating); return <div key={rating} className="relative min-w-0 flex-1">{selected && <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-xl" style={{ background: color, filter: "blur(9px)" }} initial={{ opacity: .35, scale: .9 }} animate={{ opacity: [.25, .68, .25], scale: [.92, 1.22, .92] }} transition={{ duration: 1.55, repeat: Infinity, ease: "easeInOut" }} />}<motion.button type="button" role="radio" aria-checked={selected} aria-label={`Nota ${rating}`} whileHover={{ scale: 1.08 }} whileTap={{ scale: .92 }} onClick={() => onAutoAdvance?.(rating)} className="relative flex aspect-square w-full items-center justify-center rounded-xl text-[11px] font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/50 sm:text-sm" style={{ background: selected ? color : "rgba(255,255,255,.045)", border: `1px solid ${selected ? color : "rgba(255,255,255,.11)"}`, color: selected ? "#fff" : "#aeb7bd" }}>{rating}</motion.button></div>; })}</div><div className="mt-4 h-1.5 rounded-full bg-gradient-to-r from-red-500 via-amber-400 to-emerald-400" /><div className="mt-2 flex justify-between text-[11px] text-[#7f898f]"><span>Baixa percepção</span><span>Alta percepção</span></div></div>
      : question.type === "rating" ? <div className="mt-7 flex gap-3" role="radiogroup" aria-label={`Avaliação de 1 a ${question.maxRating ?? 5}`}>{ratingValues.map((rating) => <motion.button key={rating} type="button" role="radio" aria-checked={currentRating === rating} aria-label={`${rating} estrela${rating === 1 ? "" : "s"}`} whileHover={{ scale: 1.14 }} whileTap={{ scale: .9 }} onClick={() => onAutoAdvance?.(rating)} className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-amber-300/50"><Star size={38} className="transition-colors" style={{ color: currentRating !== undefined && rating <= currentRating ? "#f59e0b" : "#687279", fill: currentRating !== undefined && rating <= currentRating ? "#f59e0b" : "transparent" }} /></motion.button>)}</div>
      : question.type === "single_choice" || question.type === "multiple_choice" ? <div className="mt-6 grid gap-2.5">{question.choices?.map((choice) => { const selected = question.type === "multiple_choice" ? Array.isArray(value) && value.includes(choice.value) : value === choice.value; return <motion.button key={choice.id} type="button" role={question.type === "multiple_choice" ? "checkbox" : "radio"} aria-checked={selected} whileHover={{ x: 3 }} whileTap={{ scale: .985 }} onClick={() => question.type === "multiple_choice" ? onChange(selected ? (value as string[]).filter((item) => item !== choice.value) : [...(Array.isArray(value) ? value : []), choice.value]) : onAutoAdvance?.(choice.value)} className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-base transition-colors ${selected ? "border-[#aeb7bd] bg-white/10 text-white shadow-[0_8px_30px_rgba(175,184,190,.08)]" : "border-white/10 bg-white/[.025] text-[#c3c9cd] hover:border-white/25 hover:bg-white/[.045]"}`}><span className={`grid h-4 w-4 shrink-0 place-items-center border ${question.type === "multiple_choice" ? "rounded" : "rounded-full"} ${selected ? "border-[#cbd1d4] bg-[#aeb7bd]" : "border-[#687279]"}`}>{selected && <span className={`${question.type === "multiple_choice" ? "h-1.5 w-1.5 rounded-sm" : "h-1.5 w-1.5 rounded-full"} bg-[#08090a]`} />}</span>{choice.label}</motion.button>; })}</div>
      : question.type === "number" ? <input type="number" min={0} value={String(value ?? "")} onChange={(event) => onChange(event.target.value === "" ? "" : Number(event.target.value))} className="mt-6 w-full rounded-xl border border-white/10 bg-[#101214]/90 px-4 py-4 text-base outline-none backdrop-blur-xl transition focus:border-[#9ca7ad] focus:shadow-[0_0_36px_rgba(174,183,189,.08)]" />
      : question.type === "long_text" ? <div className="mt-6"><textarea rows={5} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} placeholder={question.placeholder ?? "Conte com detalhes o que você percebeu..."} aria-describedby={`${question.id}-length-hint`} className="w-full resize-y rounded-xl border border-white/10 bg-[#101214]/90 px-4 py-4 text-base leading-6 outline-none backdrop-blur-xl transition placeholder:text-[#596168] focus:border-[#9ca7ad] focus:shadow-[0_0_36px_rgba(174,183,189,.08)]" /><div id={`${question.id}-length-hint`} className={`mt-2 flex items-start justify-between gap-4 text-[11px] ${longTextLength >= COMMERCIAL_LONG_TEXT_MIN_LENGTH ? "text-emerald-400" : "text-amber-300/80"}`}><span>{longTextLength >= COMMERCIAL_LONG_TEXT_MIN_LENGTH ? "Resposta completa." : "Conte um pouco mais para dar uma resposta completa."}</span><span className="shrink-0 tabular-nums">{longTextLength}/{COMMERCIAL_LONG_TEXT_MIN_LENGTH}</span></div></div>
      : <textarea rows={4} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} placeholder={question.placeholder ?? "Digite sua resposta..."} className="mt-6 w-full resize-y rounded-xl border border-white/10 bg-[#101214]/90 px-4 py-4 text-base leading-6 outline-none backdrop-blur-xl transition placeholder:text-[#596168] focus:border-[#9ca7ad] focus:shadow-[0_0_36px_rgba(174,183,189,.08)]" />}
  </div>;
}

function scoreColor(score: number) {
  return score <= 6 ? "#ef4444" : score <= 8 ? "#f59e0b" : "#22c55e";
}

function isAnswerValid(question: FormStep, answer: unknown) {
  return isCommercialAnswerValid(question, answer);
}

function commercialPeriodTitle(periodEnd?: string) {
  if (!periodEnd) return "Diagnóstico Comercial";
  const date = new Date(`${periodEnd}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "Diagnóstico Comercial";
  const week = Math.min(5, Math.ceil(date.getDate() / 7));
  const month = date.toLocaleDateString("pt-BR", { month: "long" });
  const capitalizedMonth = month.charAt(0).toUpperCase() + month.slice(1);
  return `Diagnóstico Comercial | ${week}ª semana de ${capitalizedMonth}`;
}

function BrandShell({ children }: { children: React.ReactNode }) {
  return <main className="grid min-h-dvh place-items-center bg-[#050607] bg-[radial-gradient(circle_at_18%_8%,rgba(176,184,192,.11),transparent_34%),radial-gradient(circle_at_86%_92%,rgba(88,98,104,.09),transparent_32%)] p-6 text-white">{children}</main>;
}

function BrandMark({ align = "center" }: { align?: "center" | "left" }) {
  return <img src="/genesy-logoname.svg" alt="Genesy" className={`h-auto w-28 ${align === "center" ? "mx-auto" : ""}`} />;
}

function BrokerChooser({ brokers, value, onChange, typedName, onTypedNameChange, onSubmit }: { brokers: Broker[]; value: string; onChange: (id: string) => void; typedName: string; onTypedNameChange: (name: string) => void; onSubmit: () => void }) {
  const key = commercialBrokerNameKey(typedName);
  const visible = key ? brokers.filter((broker) => commercialBrokerNameKey(broker.name).includes(key)) : brokers;
  const exactMatch = findCommercialBrokerByName(brokers, typedName);
  const isNewName = !value && !exactMatch && isValidCommercialBrokerName(typedName);
  const hasBrokers = brokers.length > 0;
  return <div>
    <label htmlFor="commercial-broker-name" className="mb-2 block text-xs font-medium text-[#c3c9cd]">{hasBrokers ? "Corretor" : "Seu nome"}</label>
    <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/10 bg-[#101214] px-3 transition focus-within:border-[#9ca7ad]">{hasBrokers && <Search size={15} className="text-[#707b82]" />}<input id="commercial-broker-name" value={typedName} onChange={(event) => onTypedNameChange(event.target.value.slice(0, COMMERCIAL_BROKER_NAME_MAX_LENGTH))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onSubmit(); } }} placeholder={hasBrokers ? "Busque ou digite seu nome" : "Nome e sobrenome"} autoComplete="name" autoFocus={!hasBrokers && !typedName} className="min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#596168]" /></div>
    {(hasBrokers || isNewName) && <div role="radiogroup" aria-label="Corretor" className="max-h-[46dvh] space-y-2 overflow-y-auto pr-0.5">
      {visible.map((broker) => {
        const selected = broker.id === value || (!value && broker.id === exactMatch?.id);
        const initials = broker.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
        return <button key={broker.id} type="button" role="radio" aria-checked={selected} onClick={() => onChange(broker.id)} className={`flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 text-left text-sm transition-colors ${selected ? "border-[#aeb7bd] bg-white/10 text-white" : "border-white/10 bg-white/[.025] text-[#c3c9cd] hover:border-white/25 hover:bg-white/[.045]"}`}>
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${selected ? "bg-[#b0b8c1] text-[#08090a]" : "bg-white/[.06] text-[#aeb7bd]"}`}>{initials}</span>
          <span className="min-w-0 flex-1 truncate font-medium">{broker.name}</span>
          {selected && <Check size={16} className="shrink-0 text-[#e4e7e9]" />}
        </button>;
      })}
      {isNewName && <div className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-[#aeb7bd] bg-white/10 px-3 text-left text-sm text-white"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#b0b8c1] text-[#08090a]"><UserPlus size={15} /></span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{cleanCommercialBrokerName(typedName)}</span><span className="block text-[11px] text-[#8d969c]">{hasBrokers ? "Primeira vez? Continue com este nome." : "Continue com este nome."}</span></span><Check size={16} className="shrink-0 text-[#e4e7e9]" /></div>}
      {hasBrokers && !visible.length && !isNewName && <p className="py-6 text-center text-xs text-[#8d969c]">Nenhum nome encontrado. Digite seu nome completo para continuar.</p>}
    </div>}
  </div>;
}
