"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Download, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { buildCommercialReport, toneForScore, type ReportGroup, type ReportKind, type ReportKpi, type ReportTrend, type Tom } from "@/lib/clientes/commercial-report";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { saveCommercialReportPdf } from "@/lib/commercial-intelligence-summary-pdf";

type Props = {
  kind: ReportKind;
  clientName: string;
  group: ReportGroup;
  previous: ReportGroup | null;
  history: ReportGroup[];
  onClose: () => void;
};

const TONE_TEXT: Record<Tom | "neutral", string> = {
  ok: "text-emerald-500",
  warn: "text-amber-500",
  crit: "text-rose-500",
  none: "text-[var(--muted-foreground)]",
  neutral: "text-[var(--text-title)]",
};
const TONE_BG: Record<Tom | "neutral", string> = {
  ok: "bg-emerald-500",
  warn: "bg-amber-500",
  crit: "bg-rose-500",
  none: "bg-[var(--muted-foreground)]",
  neutral: "bg-sky-500",
};
const FOLLOW: Record<"hit" | "progress" | "miss" | "nodata", { label: string; className: string }> = {
  hit: { label: "Atingido", className: "bg-emerald-500/10 text-emerald-500" },
  progress: { label: "Avançou", className: "bg-sky-500/10 text-sky-500" },
  miss: { label: "Não avançou", className: "bg-rose-500/10 text-rose-500" },
  nodata: { label: "Sem dado", className: "bg-[var(--hover)] text-[var(--muted-foreground)]" },
};
const TREND_COLORS = ["#0ea5e9", "#10b981", "#f59e0b"];
const num = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
const date = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

function Bar({ ratio, className }: { ratio: number; className: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hover)]">
      <div className={cn("h-full rounded-full", className)} style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }} />
    </div>
  );
}

function TrendChart({ trend }: { trend: ReportTrend }) {
  const data = trend.labels.map((label, i) => Object.fromEntries([["label", label], ...trend.lines.map((l) => [l.label, l.values[i]])]));
  return (
    <div className="space-y-2">
      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => `${v}%`} contentStyle={{ background: "var(--bg-modal, #111)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} />
            {trend.lines.map((l, i) => <Line key={l.label} type="linear" dataKey={l.label} stroke={TREND_COLORS[i % TREND_COLORS.length]} strokeWidth={2} dot={{ r: 3 }} connectNulls isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--muted-foreground)]">
        {trend.lines.map((l, i) => {
          const last = [...l.values].reverse().find((v) => v !== null);
          return <span key={l.label} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: TREND_COLORS[i % TREND_COLORS.length] }} />{l.label}{last !== undefined && last !== null ? ` ${last}%` : ""}</span>;
        })}
      </div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold text-[var(--text-title)]">{title}</h3>
        {hint && <span className="hidden shrink-0 text-[11px] text-[var(--muted-foreground)] sm:inline">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function Kpi({ k }: { k: ReportKpi }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--hover)] p-3.5">
      <p className="text-[11px] text-[var(--muted-foreground)]">{k.label}</p>
      <p className={cn("mt-1 text-xl font-semibold tabular-nums", TONE_TEXT[k.tone])}>{k.value}</p>
      <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{k.note}</p>
      {k.ratio !== undefined && <div className="mt-2"><Bar ratio={k.ratio} className={TONE_BG[k.tone]} /></div>}
      {k.delta && <p className={cn("mt-1.5 text-[11px] font-medium", k.delta.good === null ? "text-[var(--muted-foreground)]" : k.delta.good ? "text-emerald-500" : "text-rose-500")}>{k.delta.text}</p>}
    </div>
  );
}

function Stacked({ title, note, parts }: { title: string; note: string; parts: { label: string; pct: number; className: string }[] }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs"><span className="text-[var(--muted-foreground)]">{title}</span><span className="text-[11px] text-[var(--muted-foreground)]">{note}</span></div>
      <div className="flex h-6 overflow-hidden rounded-md bg-[var(--hover)]">
        {parts.filter((p) => p.pct > 0).map((p) => (
          <div key={p.label} className={cn("grid place-items-center text-[10px] font-semibold text-white", p.className)} style={{ width: `${p.pct}%` }}>{p.pct >= 8 ? `${p.pct}%` : ""}</div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--muted-foreground)]">
        {parts.map((p) => <span key={p.label} className="inline-flex items-center gap-1.5"><span className={cn("h-2 w-2 rounded-full", p.className)} />{p.label} {p.pct}%</span>)}
      </div>
    </div>
  );
}

export function CommercialReportModal({ kind, clientName, group, previous, history, onClose }: Props) {
  const [exporting, setExporting] = useState(false);
  const r = useMemo(() => buildCommercialReport({ clientName, ...group, previous, history }, kind), [clientName, group, previous, history, kind]);
  const { time, channel } = r.firstContact;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !exporting) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exporting, onClose]);

  // A página atrás não rola enquanto a janela está aberta; a rolagem é interna.
  useEffect(() => {
    const html = document.documentElement;
    const previous = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { html.style.overflow = previous; };
  }, []);

  async function exportPdf() {
    setExporting(true);
    try {
      await saveCommercialReportPdf({ clientName, ...group, previous, history }, kind);
      toast.success(`${r.title} exportada em PDF`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar o PDF");
    } finally {
      setExporting(false);
    }
  }

  const verdictEl = r.verdict && (
            <div className="space-y-2">
              <div className="grid gap-5 rounded-2xl border border-[var(--border)] bg-[var(--hover)] p-5 sm:grid-cols-[180px_1fr]">
                <div className="space-y-2 sm:border-r sm:border-[var(--border)] sm:pr-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted-foreground)]">Nota do atendimento</p>
                  <p className={cn("text-4xl font-semibold tabular-nums", TONE_TEXT[r.verdict.tone])}>{r.verdict.score}<span className="text-base font-normal text-[var(--muted-foreground)]">/100</span></p>
                  <Bar ratio={r.verdict.score / 100} className={TONE_BG[r.verdict.tone]} />
                  {r.verdict.delta !== null && <p className={cn("text-[11px] font-medium", r.verdict.delta === 0 ? "text-[var(--muted-foreground)]" : r.verdict.delta > 0 ? "text-emerald-500" : "text-rose-500")}>{r.verdict.delta === 0 ? "igual à anterior" : `${r.verdict.delta > 0 ? "+" : "-"}${Math.abs(r.verdict.delta)} vs anterior`}</p>}
                </div>
                <div className="space-y-2">
                  <p className={cn("text-base font-semibold", TONE_TEXT[r.verdict.tone])}>{r.verdict.label}</p>
                  <p className="text-sm font-semibold leading-6">{r.verdict.headline}</p>
                  <p className="text-sm leading-6 text-[var(--muted-foreground)]">{r.summary}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] text-[var(--muted-foreground)]">
                    {r.verdict.parts.map((p) => <span key={p.label}>{p.label} <span className="font-semibold text-[var(--text-title)] tabular-nums">{p.value}</span> <span className="opacity-70">· peso {p.weight}%</span></span>)}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-[var(--muted-foreground)]">{r.confidence}</p>
            </div>
          );
  const numerosEl = (
          <div className="space-y-2">
            <div className={cn("grid gap-3", r.kpis.length >= 4 ? "grid-cols-2 lg:grid-cols-4" : r.kpis.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2")}>
              {r.kpis.map((k) => <Kpi key={k.label} k={k} />)}
            </div>
            {r.comparedTo && <p className="text-[11px] text-[var(--muted-foreground)]">Comparação com a coleta anterior: {r.comparedTo}.</p>}
          </div>
  );
  const leituraEl = (
          <div className="rounded-xl border-l-2 border-sky-500 bg-sky-500/5 px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-sky-500">{r.summaryLabel}</p>
            <p className="mt-1.5 text-sm leading-6">{r.summary}</p>
          </div>
  );
  const followEl = r.followUps.length > 0 && (
            <Section title="Combinados da semana anterior" hint={r.comparedTo ?? undefined}>
              <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {r.followUps.map((f) => (
                  <div key={f.title} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[1.4fr_1.2fr_210px] sm:items-center sm:gap-4">
                    <span className="font-semibold">{f.title}</span>
                    <span className="text-[13px] text-[var(--muted-foreground)]">Meta: {f.goal}</span>
                    <span className="flex items-center gap-2 sm:justify-end">
                      <span className="tabular-nums">{f.result}</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", FOLLOW[f.status].className)}>{FOLLOW[f.status].label}</span>
                    </span>
                  </div>
                ))}
              </div>
            </Section>
          );
  const acoesEl = r.actions.length > 0 && (
            <Section title={kind === "comercial" ? "Combinados para a próxima semana" : "O que fazer agora"} hint="em ordem de prioridade">
              <ol className="space-y-3">
                {r.actions.map((a, i) => (
                  <li key={a.title} className="flex gap-3">
                    <span className={cn("mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold", i === 0 ? "bg-[var(--text-title)] text-[var(--background)]" : "bg-[var(--hover)]")}>{i + 1}</span>
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold leading-6">{a.title}</p>
                      {a.detail && <p className="text-sm leading-6 text-[var(--muted-foreground)]">{a.detail}</p>}
                      {(a.owner || a.goal) && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {a.owner && <span className="rounded-full bg-[var(--hover)] px-2.5 py-1 text-[11px]">Quem: {a.owner}</span>}
                          {a.goal && <span className="rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] text-sky-500">Meta: {a.goal}</span>}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </Section>
          );
  const trendEl = r.trend && r.trend.lines.length > 0 && (
            <Section title="Evolução" hint={`últimas ${r.trend.labels.length} coletas`}>
              <TrendChart trend={r.trend} />
            </Section>
          );
  const contatoEl = (time || channel) && (
            <Section title="Primeiro contato" hint={`${(time ?? channel)?.total ?? 0} corretores`}>
              <div className="space-y-4">
                {time && <Stacked title="Tempo até o primeiro contato" note="meta: 100% em até 5 min" parts={[{ label: "Até 5 min", pct: time.r5, className: "bg-emerald-600" }, { label: "Até 30 min", pct: time.r30, className: "bg-emerald-400" }, { label: "Até 2 h", pct: time.r2h, className: "bg-amber-500" }, { label: "Mais de 2 h", pct: time.rmais, className: "bg-rose-500" }]} />}
                {channel && <Stacked title="Como o time começa a conversa" note="meta: ligar primeiro" parts={[{ label: "Ligação", pct: channel.lig, className: "bg-emerald-600" }, { label: "Mensagem", pct: channel.msg, className: "bg-amber-500" }]} />}
              </div>
            </Section>
          );
  const empEl = r.developments && r.developments.length > 0 && (
            <Section title="Empreendimentos" hint="nota média dada pelos corretores">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead><tr className="border-b border-[var(--border)] text-left text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]"><th className="py-2 font-medium">Empreendimento</th><th className="py-2 font-medium">Nota</th><th className="py-2 text-right font-medium">Respostas</th><th className="py-2 text-right font-medium">Leads</th><th className="py-2 text-right font-medium">CPL</th></tr></thead>
                  <tbody>
                    {r.developments.map((d) => (
                      <tr key={d.name} className="border-b border-[var(--border)]">
                        <td className="py-2.5 font-medium">{d.name}</td>
                        <td className="py-2.5">{d.averageScore !== null ? <div className="flex items-center gap-2"><div className="w-24"><Bar ratio={d.averageScore / 10} className={TONE_BG[d.tone]} /></div><span className={cn("font-semibold tabular-nums", TONE_TEXT[d.tone])}>{num(d.averageScore)}</span></div> : <span className="text-xs text-[var(--muted-foreground)]">sem resposta</span>}</td>
                        <td className="py-2.5 text-right tabular-nums">{d.responses}</td>
                        <td className="py-2.5 text-right tabular-nums">{d.leads.toLocaleString("pt-BR")}</td>
                        <td className="py-2.5 text-right tabular-nums">{d.cpl !== null ? money(d.cpl) : "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          );
  const respEl = r.questions.length > 0 && (
            <Section title="O que o time respondeu">
              <div className="grid gap-3 sm:grid-cols-2">
                {r.questions.map((q, i) => (
                  <div key={q.title} className={cn("rounded-xl border border-[var(--border)] p-3.5", i === r.questions.length - 1 && i % 2 === 0 && "sm:col-span-2")}>
                    <p className="text-xs font-semibold">{q.title}</p>
                    {q.kind === "choice" ? (
                      <div className="mt-2.5 space-y-2">
                        {q.options?.map((o, i) => (
                          <div key={o.label} className="space-y-1">
                            <div className={cn("flex justify-between text-xs", i === 0 ? "font-semibold" : "text-[var(--muted-foreground)]")}><span className="truncate">{o.label}</span><span className="tabular-nums">{o.pct}%</span></div>
                            <Bar ratio={o.pct / 100} className={i === 0 ? "bg-sky-500" : "bg-sky-500/40"} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-2 flex items-end justify-between gap-3">
                        <div>
                          <p className={cn("text-xl font-semibold tabular-nums", q.kind === "rating" ? TONE_TEXT[toneForScore(q.value ?? 0)] : "")}>{q.kind === "rating" ? `${num(q.value ?? 0)}/10` : (q.value ?? 0).toLocaleString("pt-BR")}</p>
                          <p className="text-[11px] text-[var(--muted-foreground)]">{q.kind === "rating" ? "média" : "total"} de {q.answers} resposta{q.answers === 1 ? "" : "s"}</p>
                        </div>
                        {q.kind === "rating" && <div className="mb-2 w-1/2"><Bar ratio={(q.value ?? 0) / 10} className={TONE_BG[toneForScore(q.value ?? 0)]} /></div>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Section>
          );
  const objEl = r.objections.length > 0 && (
            <Section title={r.objections.some((o) => o.script) ? "Objeções e como responder" : "Objeções mais citadas"}>
              <div className="space-y-2">
                {r.objections.map((o) => (
                  <div key={o.label} className={cn(o.script && "rounded-xl border border-[var(--border)] p-3.5")}>
                    <div className="grid grid-cols-[1fr_96px_32px] items-center gap-3 text-sm sm:grid-cols-[1fr_120px_32px]">
                      <span className={cn("truncate", o.script && "font-semibold")}>{o.label}</span>
                      <Bar ratio={o.count / r.objections[0].count} className="bg-amber-500" />
                      <span className="text-right text-xs font-semibold tabular-nums">{o.count}x</span>
                    </div>
                    {o.script && <p className="mt-2 border-l-2 border-emerald-500/60 pl-3 text-[13px] leading-5 text-[var(--muted-foreground)]">{o.script}</p>}
                  </div>
                ))}
              </div>
            </Section>
          );
  const destEl = (r.highlights.length > 0 || r.risks.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { title: kind === "comercial" ? "O que está funcionando" : "Destaques", items: r.highlights, dot: "bg-emerald-500", text: "text-emerald-500" },
                { title: kind === "comercial" ? "Oportunidades" : "Pontos de atenção", items: r.risks, dot: "bg-amber-500", text: "text-amber-500" },
              ].map((col) => (
                <div key={col.title} className="rounded-xl bg-[var(--hover)] p-4">
                  <p className={cn("flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em]", col.text)}><span className={cn("h-1.5 w-1.5 rounded-full", col.dot)} />{col.title}</p>
                  {col.items.length ? <ul className="mt-2.5 space-y-2 text-sm leading-5">{col.items.map((it) => <li key={it}>{it}</li>)}</ul> : <p className="mt-2.5 text-sm text-[var(--muted-foreground)]">Nada a apontar nesta coleta.</p>}
                </div>
              ))}
            </div>
          );
  const falasEl = r.quotes.length > 0 && (
            <Section title="O que os corretores escreveram">
              <div className="space-y-3">
                {r.quotes.map((q) => (
                  <blockquote key={q.text} className="border-l-2 border-[var(--border)] pl-3">
                    <p className="text-sm">&ldquo;{q.text}&rdquo;</p>
                    <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{q.broker ? `${q.broker} · ` : ""}{q.question}</p>
                  </blockquote>
                ))}
              </div>
            </Section>
          );
  const corrEl = r.brokers && r.brokers.length > 0 && (
            <Section title="Corretores">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead><tr className="border-b border-[var(--border)] text-left text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]"><th className="py-2 font-medium">Corretor</th><th className="py-2 text-right font-medium">Respostas</th><th className="py-2 pl-6 font-medium">Primeiro contato</th><th className="py-2 font-medium">Começa por</th><th className="py-2 font-medium">Situação</th></tr></thead>
                  <tbody>
                    {r.brokers.map((b) => {
                      const pend = b.expected !== null && b.responses < b.expected;
                      const t = b.time?.toLowerCase() ?? "";
                      const tTone = !b.time ? "text-[var(--muted-foreground)]" : /5 ?min/.test(t) ? "text-emerald-500" : /30/.test(t) ? "" : /mais/.test(t) ? "text-rose-500" : "text-amber-500";
                      const lig = b.channel ? /liga/i.test(b.channel) : null;
                      return (
                        <tr key={b.name} className="border-b border-[var(--border)]">
                          <td className="py-2.5">{b.name}</td>
                          <td className={cn("py-2.5 text-right tabular-nums", pend ? "font-semibold text-rose-500" : "text-[var(--muted-foreground)]")}>{b.expected ? `${b.responses}/${b.expected}` : b.responses}</td>
                          <td className={cn("py-2.5 pl-6 font-medium", tTone)}>{b.time ?? "-"}</td>
                          <td className={cn("py-2.5 font-medium", lig === null ? "text-[var(--muted-foreground)]" : lig ? "text-emerald-500" : "text-amber-500")}>{b.channel ?? "-"}</td>
                          <td className="py-2.5">{b.status ? <div><span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", b.status === "referencia" ? "bg-emerald-500/10 text-emerald-500" : "bg-amber-500/10 text-amber-500")}>{b.status === "referencia" ? "Referência" : "Acompanhar"}</span><p className="mt-1 text-[11px] text-[var(--muted-foreground)]">{b.statusReason}</p></div> : <span className="text-[var(--muted-foreground)]">-</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Section>
          );

  // Portal no body: o módulo fica dentro de contêineres com transform, e um
  // "fixed" lá dentro seguiria a página em vez da tela.
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      className="lc-modal-backdrop fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6"
      onClick={(event) => { if (event.target === event.currentTarget && !exporting) onClose(); }}
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        role="dialog"
        aria-modal="true"
        aria-label={r.title}
        className="lc-modal-panel flex h-[min(880px,calc(100dvh-1.5rem))] w-full max-w-4xl flex-col overflow-hidden rounded-2xl text-[var(--text-title)] sm:h-[min(880px,calc(100dvh-3rem))]"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">{r.title}{kind === "comercial" ? " · para o cliente" : " · uso interno"}</p>
            <h2 className="mt-1 text-lg font-semibold leading-tight">{clientName}</h2>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{group.collection.name} · {date(group.collection.period_start)} a {date(group.collection.period_end)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden sm:block"><Button onClick={() => void exportPdf()} loading={exporting} loadingLabel="Gerando PDF…" icon={<Download />} signature>Exportar PDF</Button></div>
            <button type="button" onClick={onClose} disabled={exporting} aria-label="Fechar" className="grid h-[38px] w-[38px] place-items-center rounded-full border border-[var(--border)] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--text-title)] disabled:opacity-40"><X size={16} /></button>
          </div>
        </header>
        <div className="shrink-0 border-b border-[var(--border)] px-5 py-3 sm:hidden">
          <Button fullWidth onClick={() => void exportPdf()} loading={exporting} loadingLabel="Gerando PDF…" icon={<Download />} signature>Exportar PDF</Button>
        </div>

        <div className="min-h-0 flex-1 space-y-8 overflow-y-auto overscroll-contain px-5 py-6 sm:px-6">
          {kind === "comercial" ? (
            <>
              {verdictEl}
              {numerosEl}
              {!r.verdict && leituraEl}
              {followEl}
              {acoesEl}
              {trendEl}
              {contatoEl}
              {corrEl}
              {objEl}
              {destEl}
              {respEl}
              {falasEl}
            </>
          ) : (
            <>
              {numerosEl}
              {leituraEl}
              {acoesEl}
              {empEl}
              {respEl}
              {objEl}
              {destEl}
              {falasEl}
            </>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
