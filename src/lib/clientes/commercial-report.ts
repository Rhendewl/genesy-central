/**
 * Leitura de uma coleta da Análise Comercial em dois recortes:
 *
 * - "comercial": para mandar ao cliente. Fala do time: adesão, primeiro
 *   contato, visitas, dificuldades, objeções e corretores. Sem verba nem CPL.
 * - "marketing": uso interno. Leads, investimento, CPL, percepção dos leads
 *   por empreendimento e o diagnóstico (IA ou automático).
 *
 * Funções puras, sem jsPDF nem React: a tela e o PDF desenham o mesmo objeto.
 */
import type { FormStep } from "@/types";
import type { CommercialCollection, CommercialDiagnosis, CommercialResponse } from "@/types/commercial-intelligence";
import { lerPerguntas, resumirColeta, sugerirMapa } from "@/lib/apresentacoes/analise-comercial";
import { buildCommercialDiagnosis } from "./commercial-intelligence";

export type Tom = "ok" | "warn" | "crit" | "none";
export type ReportKind = "comercial" | "marketing";

export interface ReportGroup {
  collection: CommercialCollection;
  responses: CommercialResponse[];
}

export interface ReportInput extends ReportGroup {
  clientName: string;
  /** Coleta anterior do mesmo cliente, para comparar. */
  previous?: ReportGroup | null;
}

export interface ReportKpi {
  label: string;
  value: string;
  note: string;
  tone: Tom | "neutral";
  /** 0 a 1, desenha a barra do cartão. */
  ratio?: number;
  /** good: true melhorou, false piorou, null igual ou neutro. */
  delta?: { text: string; good: boolean | null } | null;
}

export interface ReportQuestion {
  title: string;
  kind: "choice" | "rating" | "number";
  options?: { label: string; count: number; pct: number }[];
  value?: number;
  answers: number;
}

export interface ReportBroker {
  name: string;
  responses: number;
  expected: number | null;
  averageScore: number | null;
  /** Faixa de tempo do primeiro contato que o corretor marcou (mais recente). */
  time: string | null;
  /** Como o corretor começa a conversa (mais recente). */
  channel: string | null;
}

export interface CommercialReport {
  kind: ReportKind;
  title: string;
  metrics: {
    responses: number;
    expected: number | null;
    responseRate: number | null;
    brokers: number;
    averageScore: number | null;
    leads: number;
    spend: number;
    cpl: number | null;
    developments: number;
  };
  kpis: ReportKpi[];
  comparedTo: string | null;
  summary: string;
  summaryLabel: string;
  actions: string[];
  firstContact: {
    time: { r5: number; r30: number; r2h: number; rmais: number; total: number } | null;
    channel: { msg: number; lig: number; total: number } | null;
  };
  developments: { name: string; responses: number; averageScore: number | null; leads: number; spend: number; cpl: number | null; tone: Tom }[] | null;
  questions: ReportQuestion[];
  objections: { label: string; count: number }[];
  quotes: { question: string; text: string; broker: string }[];
  brokers: ReportBroker[] | null;
  highlights: string[];
  risks: string[];
  aiDiagnosis: boolean;
}

export const REPORT_TITLES: Record<ReportKind, string> = {
  comercial: "Análise comercial",
  marketing: "Análise de marketing",
};

/** Perguntas sobre o trabalho do time (atendimento, retorno, visitas...). */
const COMERCIAL = /atend|contato|retorno|visita|reuni|agend|dificuldade|follow|liga[cç]|whats|mensage|proposta|negocia|venda|fechament|respond|cadastro|abordag/i;
const VISITAS = /visita|reuni|agend/i;

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null);
const round1 = (v: number) => Math.round(v * 10) / 10;
const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
const fmt1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;
const listNames = (names: string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`);

export function toneForScore(score: number | null): Tom {
  if (score === null) return "none";
  return score >= 7 ? "ok" : score >= 5 ? "warn" : "crit";
}
const toneForPct = (pct: number | null, good: number, ok: number): Tom => (pct === null ? "none" : pct >= good ? "ok" : pct >= ok ? "warn" : "crit");

function questionsOf(collection: CommercialCollection): FormStep[] {
  return ((collection.meta_snapshot as { questions?: FormStep[] } | null)?.questions ?? []).filter((q) => q && q.id);
}

function answerLabels(question: FormStep, value: unknown): string[] {
  const list = Array.isArray(value) ? value : [value];
  return list
    .filter((v) => v !== null && v !== undefined && v !== "")
    .map((v) => {
      const s = String(v);
      return question.choices?.find((c) => c.value === s || c.id === s || c.label === s)?.label ?? s;
    });
}

function basics({ collection, responses }: ReportGroup) {
  const leads = collection.developments.reduce((s, d) => s + (d.leads || 0), 0);
  const spend = collection.developments.reduce((s, d) => s + (d.spend || 0), 0);
  const expected = collection.expected_responses ?? null;
  const sc = avg(responses.map((r) => r.score).filter((s): s is number => typeof s === "number"));
  return {
    responses: responses.length,
    expected,
    responseRate: expected ? Math.min(100, (responses.length / expected) * 100) : null,
    brokers: new Set(responses.map((r) => r.broker_id)).size,
    averageScore: sc === null ? null : round1(sc),
    leads,
    spend,
    cpl: leads ? spend / leads : null,
    developments: collection.developments.length,
  };
}

function firstContactOf({ collection, responses }: ReportGroup) {
  const ac = lerPerguntas(questionsOf(collection));
  const mapa = sugerirMapa(ac);
  const d = resumirColeta(ac, responses.map((r) => ({ corretor: r.broker_id, respostas: r.answers ?? {}, em: r.completed_at })), mapa).diag;
  const pct = (parts: number[]) => {
    const total = parts.reduce((s, v) => s + v, 0);
    return { total, p: parts.map((v) => (total ? Math.round((v / total) * 100) : 0)) };
  };
  let time: CommercialReport["firstContact"]["time"] = null;
  if (d.alR5 !== null) {
    const { total, p } = pct([d.alR5 ?? 0, d.alR30 ?? 0, d.alR2h ?? 0, d.alRmais ?? 0]);
    if (total) time = { r5: p[0], r30: p[1], r2h: p[2], rmais: p[3], total };
  }
  let channel: CommercialReport["firstContact"]["channel"] = null;
  if (d.alMsg !== null) {
    const { total, p } = pct([d.alMsg ?? 0, d.alLig ?? 0]);
    if (total) channel = { msg: p[0], lig: p[1], total };
  }
  return { time, channel, timeId: mapa.tempo, channelId: mapa.contato };
}

function visitsOf({ collection, responses }: ReportGroup) {
  const q = questionsOf(collection).find((x) => x.type === "number" && VISITAS.test(x.title));
  if (!q) return null;
  const nums = responses.map((r) => Number(r.answers?.[q.id])).filter((n) => Number.isFinite(n));
  return nums.length ? nums.reduce((s, v) => s + v, 0) : null;
}

function delta(v: number | null, unit: string, betterUp: boolean): ReportKpi["delta"] {
  if (v === null) return null;
  if (v === 0) return { text: "igual à anterior", good: null };
  const up = v > 0;
  return { text: `${up ? "+" : "-"}${fmt1(Math.abs(v))}${unit} vs anterior`, good: up === betterUp };
}
const diff = (a: number | null | undefined, b: number | null | undefined) => (a === null || a === undefined || b === null || b === undefined ? null : round1(a - b));
const pctChange = (a: number | null, b: number | null | undefined) => (a === null || b === null || b === undefined || b <= 0 ? null : Math.round(((a - b) / b) * 100));

/** Tira o prefixo "Prioridade N ·" e o rótulo de regra das recomendações automáticas. */
function enxugar(s: string) {
  const t = s.replace(/^Prioridade \d+\s*·\s*/i, "").replace(/^Regra de decisão:\s*/i, "").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function buildCommercialReport(input: ReportInput, kind: ReportKind = "comercial"): CommercialReport {
  const { collection, responses, previous } = input;
  const metrics = basics(input);
  const prev = previous ? basics(previous) : null;
  const questions = questionsOf(collection);
  const fc = firstContactOf(input);
  const prevFc = previous ? firstContactOf(previous) : null;
  const { time, channel } = fc;
  const isCom = (q: FormStep) => COMERCIAL.test(q.title);
  const inScope = (q: FormStep) => q.id !== fc.timeId && q.id !== fc.channelId && (kind === "comercial" ? isCom(q) : !isCom(q));

  // Respostas por pergunta do recorte
  const report: ReportQuestion[] = [];
  for (const q of questions.filter(inScope)) {
    const valores = responses.map((r) => r.answers?.[q.id]).filter((v) => v !== undefined && v !== null && v !== "");
    if (!valores.length) continue;
    if (q.type === "single_choice" || q.type === "multiple_choice") {
      const counts = new Map<string, number>();
      valores.forEach((v) => answerLabels(q, v).forEach((l) => counts.set(l, (counts.get(l) ?? 0) + 1)));
      const total = valores.length;
      const options = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([label, count]) => ({ label, count, pct: Math.round((count / total) * 100) }));
      report.push({ title: q.title, kind: "choice", options, answers: total });
    } else if (q.type === "rating" || q.type === "nps_scale") {
      const nums = valores.map(Number).filter((n) => Number.isFinite(n));
      const max = typeof q.maxRating === "number" && q.maxRating > 0 ? q.maxRating : q.type === "nps_scale" ? 10 : 5;
      const a = avg(nums);
      if (a !== null) report.push({ title: q.title, kind: "rating", value: round1((a / max) * 10), answers: nums.length });
    } else if (q.type === "number") {
      const nums = valores.map(Number).filter((n) => Number.isFinite(n));
      if (nums.length) report.push({ title: q.title, kind: "number", value: nums.reduce((s, v) => s + v, 0), answers: nums.length });
    }
  }

  // Objeções: repetições somadas sem diferenciar maiúsculas e acentos
  const objMap = new Map<string, { label: string; count: number }>();
  responses.forEach((r) => {
    const o = (r.objection ?? "").trim();
    if (!o) return;
    const k = norm(o);
    const cur = objMap.get(k);
    if (cur) cur.count += 1;
    else objMap.set(k, { label: o, count: 1 });
  });
  const objections = Array.from(objMap.values()).sort((a, b) => b.count - a.count).slice(0, 5);
  const topObjection = objections[0] ?? null;

  // Falas do recorte, alternando perguntas, sem repetir objeções
  const textQs = questions.filter((q) => (q.type === "long_text" || q.type === "short_text") && inScope(q));
  const vistos = new Set<string>(Array.from(objMap.keys()));
  const porPergunta = textQs.map((q) =>
    responses
      .map((r) => ({ question: q.title, text: typeof r.answers?.[q.id] === "string" ? String(r.answers[q.id]).trim().replace(/\s+/g, " ") : "", broker: r.broker_name ?? "" }))
      .filter((x) => x.text.length >= 12 && x.text.length <= 180),
  );
  const quotes: CommercialReport["quotes"] = [];
  for (let i = 0; quotes.length < 4 && porPergunta.some((l) => l.length > i); i += 1) {
    for (const lista of porPergunta) {
      const x = lista[i];
      if (!x || vistos.has(norm(x.text))) continue;
      vistos.add(norm(x.text));
      quotes.push(x);
      if (quotes.length >= 4) break;
    }
  }

  const visitsQ = questions.find((x) => x.type === "number" && VISITAS.test(x.title));
  const shown = kind === "comercial" && visitsQ ? report.filter((q) => q.title !== visitsQ.title) : report;

  const base = {
    kind,
    title: REPORT_TITLES[kind],
    metrics,
    comparedTo: previous?.collection.name ?? null,
    firstContact: { time, channel },
    questions: shown.slice(0, 6),
    objections,
    quotes,
  };

  if (kind === "comercial") {
    // Corretores: respostas e o que cada um marcou sobre o primeiro contato
    const qTime = questions.find((q) => q.id === fc.timeId);
    const qChannel = questions.find((q) => q.id === fc.channelId);
    const expectedBy = collection.expected_by_broker ?? {};
    const ids = Array.from(new Set([...responses.map((r) => r.broker_id), ...Object.keys(expectedBy)]));
    const latest = (rows: CommercialResponse[], q: FormStep | undefined) => {
      if (!q) return null;
      const row = [...rows].sort((a, b) => b.completed_at.localeCompare(a.completed_at)).find((r) => answerLabels(q, r.answers?.[q.id]).length);
      return row ? answerLabels(q, row.answers?.[q.id])[0] : null;
    };
    const brokers: ReportBroker[] = ids
      .map((id) => {
        const rows = responses.filter((r) => r.broker_id === id);
        const sc = avg(rows.map((r) => r.score).filter((s): s is number => typeof s === "number"));
        return { name: rows[0]?.broker_name ?? "Corretor", responses: rows.length, expected: expectedBy[id] ?? null, averageScore: sc === null ? null : round1(sc), time: latest(rows, qTime), channel: latest(rows, qChannel) };
      })
      .filter((b) => b.responses > 0 || b.expected)
      .sort((a, b) => b.responses - a.responses || a.name.localeCompare(b.name));
    const pending = brokers.filter((b) => b.expected !== null && b.responses < b.expected);
    const complete = brokers.filter((b) => b.expected !== null && b.responses >= b.expected);
    const visits = visitsOf(input);
    const prevVisits = previous ? visitsOf(previous) : null;
    const retorno = report.find((q) => q.kind === "rating" && /retorno/i.test(q.title));
    const lowRatings = report.filter((q) => q.kind === "rating" && (q.value ?? 10) < 6);
    const rate = metrics.responseRate !== null ? Math.round(metrics.responseRate) : null;
    const prevRate = prev?.responseRate !== null && prev?.responseRate !== undefined ? Math.round(prev.responseRate) : null;

    const kpis: ReportKpi[] = [
      {
        label: "Adesão do time",
        value: rate !== null ? `${rate}%` : String(metrics.responses),
        note: metrics.expected ? `${metrics.responses} de ${metrics.expected} respostas` : plural(metrics.responses, "resposta", "respostas"),
        tone: toneForPct(rate, 80, 50),
        ratio: rate !== null ? rate / 100 : undefined,
        delta: delta(diff(rate, prevRate), " p.p.", true),
      },
    ];
    if (time)
      kpis.push({ label: "Contato em até 5 min", value: `${time.r5}%`, note: "do time · meta 100%", tone: toneForPct(time.r5, 80, 50), ratio: time.r5 / 100, delta: delta(diff(time.r5, prevFc?.time?.r5), " p.p.", true) });
    if (channel)
      kpis.push({ label: "Começam pela ligação", value: `${channel.lig}%`, note: "do time · meta 100%", tone: toneForPct(channel.lig, 80, 50), ratio: channel.lig / 100, delta: delta(diff(channel.lig, prevFc?.channel?.lig), " p.p.", true) });
    if (visits !== null)
      kpis.push({ label: "Visitas ou reuniões", value: visits.toLocaleString("pt-BR"), note: "informadas pelo time", tone: "neutral", delta: delta(diff(visits, prevVisits), "", true) });
    if (kpis.length < 4) kpis.push({ label: "Corretores", value: String(metrics.brokers), note: "responderam nesta coleta", tone: "neutral" });

    const actions: string[] = [];
    if (time && time.r5 < 70) actions.push(`Primeiro contato em até 5 minutos. Hoje ${time.r5}% do time diz atender nesse tempo. Notificação de lead ligada no celular e ligação assim que o cadastro chegar.`);
    if (channel && channel.msg > channel.lig) actions.push(`Ligar antes de mandar mensagem. ${channel.msg}% do time começa pela mensagem. Na ligação dá para qualificar e marcar a visita na mesma conversa.`);
    if (time && time.rmais >= 20) actions.push(`Definir quem atende fora do horário e nos picos. ${time.rmais}% do time leva mais de 2 horas para o primeiro contato.`);
    if (topObjection) actions.push(`Combinar com o time uma resposta para "${topObjection.label}", a objeção mais citada (${plural(topObjection.count, "vez", "vezes")}), e usar a mesma em todos os atendimentos.`);
    if (retorno && (retorno.value ?? 10) < 6) actions.push(`Cadência para quem não responde: ligação no dia 1, mensagem no dia 2, nova ligação no dia 4 e no dia 7. O retorno dos leads ficou em ${fmt1(retorno.value ?? 0)}/10.`);
    if (pending.length) actions.push(`Todos os corretores respondem a análise da semana. ${pending.length === 1 ? "Falta" : "Faltam"} ${listNames(pending.slice(0, 4).map((b) => b.name))}${pending.length > 4 ? ` e mais ${pending.length - 4}` : ""}.`);
    if (!actions.length) actions.push("Manter o primeiro contato em até 5 minutos, pela ligação, e a resposta semanal da análise.");

    const highlights = [
      rate !== null && rate >= 80 ? `${metrics.responses} de ${metrics.expected} respostas esperadas chegaram.` : null,
      complete.length ? `${listNames(complete.slice(0, 3).map((b) => b.name))}${complete.length > 3 ? ` e mais ${complete.length - 3}` : ""} ${complete.length === 1 ? "respondeu" : "responderam"} tudo.` : null,
      time && time.r5 >= 50 ? `${time.r5}% do time diz atender em até 5 minutos.` : null,
      channel && channel.lig >= 50 ? `${channel.lig}% do time começa pela ligação.` : null,
    ].filter((x): x is string => !!x);
    const risks = [
      time && time.rmais > 0 ? `${time.rmais}% do time leva mais de 2 horas no primeiro contato.` : null,
      channel && channel.msg > channel.lig ? `${channel.msg}% do time começa por mensagem.` : null,
      pending.length ? `${plural(pending.length, "corretor ainda não respondeu", "corretores ainda não responderam")} tudo.` : null,
      ...lowRatings.map((q) => `"${q.title.replace(/\?$/, "")}" ficou em ${fmt1(q.value ?? 0)}/10.`),
    ].filter((x): x is string => !!x);

    const partes: string[] = [];
    if (!metrics.responses) partes.push("Ainda não há respostas do time nesta coleta.");
    else {
      partes.push(`${plural(metrics.responses, "resposta", "respostas")} de ${plural(metrics.brokers, "corretor", "corretores")}${metrics.expected ? `, de ${metrics.expected} esperadas` : ""}.`);
      if (time) partes.push(`${time.r5}% do time diz fazer o primeiro contato em até 5 minutos${time.rmais ? ` e ${time.rmais}% leva mais de 2 horas` : ""}.`);
      if (channel) partes.push(`${channel.lig}% começa pela ligação.`);
      if (visits) partes.push(`${plural(visits, "lead avançou", "leads avançaram")} para visita ou reunião.`);
      if (topObjection) partes.push(`A objeção mais citada foi "${topObjection.label}".`);
    }

    return {
      ...base,
      kpis: kpis.slice(0, 4),
      summary: partes.join(" "),
      summaryLabel: "Resumo da semana",
      actions: actions.slice(0, 5),
      developments: null,
      brokers,
      highlights: highlights.slice(0, 4),
      risks: risks.slice(0, 4),
      aiDiagnosis: false,
    };
  }

  // Marketing
  const developments = collection.developments
    .map((dev) => {
      const rows = responses.filter((r) => r.development_name === dev.name);
      const sc = avg(rows.map((r) => r.score).filter((s): s is number => typeof s === "number"));
      const averageScore = sc === null ? null : round1(sc);
      return { name: dev.name, responses: rows.length, averageScore, leads: dev.leads || 0, spend: dev.spend || 0, cpl: dev.leads ? dev.spend / dev.leads : null, tone: toneForScore(averageScore) };
    })
    .sort((a, b) => (b.averageScore ?? -1) - (a.averageScore ?? -1) || b.leads - a.leads);
  const canonical = responses.map((r) => (r.objection ? { ...r, objection: objMap.get(norm(r.objection))?.label ?? r.objection } : r));
  const diag: CommercialDiagnosis = collection.ai_diagnosis ?? buildCommercialDiagnosis(collection.developments, canonical);
  const spendDelta = delta(pctChange(metrics.spend, prev?.spend), "%", true);
  const kpis: ReportKpi[] = [
    {
      label: "Percepção dos leads",
      value: metrics.averageScore !== null ? `${fmt1(metrics.averageScore)}/10` : "-",
      note: metrics.averageScore !== null ? `nota média de ${plural(metrics.responses, "resposta", "respostas")}` : "sem nota",
      tone: toneForScore(metrics.averageScore),
      ratio: metrics.averageScore !== null ? metrics.averageScore / 10 : undefined,
      delta: delta(diff(metrics.averageScore, prev?.averageScore), "", true),
    },
    { label: "Leads", value: metrics.leads.toLocaleString("pt-BR"), note: plural(metrics.developments, "empreendimento", "empreendimentos"), tone: "neutral", delta: delta(pctChange(metrics.leads, prev?.leads), "%", true) },
    // Investimento maior não é melhor nem pior: a variação fica neutra.
    { label: "Investimento", value: money(metrics.spend), note: "anúncios Meta", tone: "neutral", delta: spendDelta ? { ...spendDelta, good: null } : null },
    { label: "Custo por lead", value: metrics.cpl !== null ? money(metrics.cpl) : "-", note: "média do período", tone: "neutral", delta: delta(pctChange(metrics.cpl, prev?.cpl), "%", false) },
  ];

  return {
    ...base,
    firstContact: { time: null, channel: null },
    kpis,
    summary: diag.executiveSummary,
    summaryLabel: collection.ai_diagnosis ? "Leitura do período · diagnóstico IA" : "Leitura do período",
    actions: Array.from(new Set(diag.recommendations.map(enxugar))).slice(0, 5),
    developments,
    brokers: null,
    highlights: diag.highlights.slice(0, 3),
    risks: diag.risks.slice(0, 3),
    aiDiagnosis: !!collection.ai_diagnosis,
  };
}

/** Coleta anterior (pela data de fim) entre as coletas com respostas. */
export function previousGroup<T extends { collection: CommercialCollection }>(groups: T[], current: CommercialCollection): T | null {
  return (
    groups
      .filter((g) => g.collection.period_end < current.period_end)
      .sort((a, b) => b.collection.period_end.localeCompare(a.collection.period_end))[0] ?? null
  );
}
