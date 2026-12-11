/**
 * Leitura de uma coleta da Análise Comercial para o PDF: números do período
 * comparados à coleta anterior, primeiro contato (tempo e mensagem × ligação),
 * empreendimentos, o que o time respondeu (qualquer modelo de formulário),
 * objeções, falas, análise e próximos passos. Funções puras, sem jsPDF.
 */
import type { FormStep } from "@/types";
import type { CommercialCollection, CommercialDiagnosis, CommercialResponse } from "@/types/commercial-intelligence";
import { lerPerguntas, resumirColeta, sugerirMapa } from "@/lib/apresentacoes/analise-comercial";
import { buildCommercialDiagnosis } from "./commercial-intelligence";

export type Tom = "ok" | "warn" | "crit" | "none";

export interface ReportInput {
  clientName: string;
  collection: CommercialCollection;
  responses: CommercialResponse[];
  /** Coleta anterior do mesmo cliente, para comparar. */
  previous?: { collection: CommercialCollection; responses: CommercialResponse[] } | null;
}

export interface ReportQuestion {
  title: string;
  kind: "choice" | "rating" | "number";
  /** choice: opções com contagem e %; rating: média de 0 a 10; number: soma. */
  options?: { label: string; count: number; pct: number }[];
  total?: number;
  value?: number;
  answers: number;
}

export interface CommercialReport {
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
  deltas: { averageScore: number | null; cpl: number | null; responseRate: number | null; previousName: string | null };
  summary: string;
  firstContact: {
    time: { r5: number; r30: number; r2h: number; rmais: number; total: number } | null;
    channel: { msg: number; lig: number; total: number } | null;
  };
  developments: { name: string; responses: number; averageScore: number | null; leads: number; spend: number; cpl: number | null; tone: Tom }[];
  questions: ReportQuestion[];
  objections: { label: string; count: number }[];
  quotes: { question: string; text: string; broker: string }[];
  brokers: { name: string; responses: number; expected: number | null; averageScore: number | null }[];
  highlights: string[];
  risks: string[];
  actions: string[];
  aiDiagnosis: boolean;
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null);
const round1 = (v: number) => Math.round(v * 10) / 10;

export function toneForScore(score: number | null): Tom {
  if (score === null) return "none";
  return score >= 7 ? "ok" : score >= 5 ? "warn" : "crit";
}

function scoresOf(responses: CommercialResponse[]) {
  return responses.map((r) => r.score).filter((s): s is number => typeof s === "number");
}

function basics(collection: CommercialCollection, responses: CommercialResponse[]) {
  const leads = collection.developments.reduce((s, d) => s + (d.leads || 0), 0);
  const spend = collection.developments.reduce((s, d) => s + (d.spend || 0), 0);
  const expected = collection.expected_responses ?? null;
  const sc = avg(scoresOf(responses));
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

function answerLabels(question: FormStep, value: unknown): string[] {
  const list = Array.isArray(value) ? value : [value];
  return list
    .filter((v) => v !== null && v !== undefined && v !== "")
    .map((v) => {
      const s = String(v);
      return question.choices?.find((c) => c.value === s || c.id === s || c.label === s)?.label ?? s;
    });
}

const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
const fmt1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Tira o prefixo "Prioridade N ·" e o texto de regra das recomendações automáticas. */
function enxugar(s: string) {
  return s.replace(/^Prioridade \d+\s*·\s*/i, "").replace(/^Regra de decisão:\s*/i, "").trim();
}

export function buildCommercialReport({ collection, responses, previous }: ReportInput): CommercialReport {
  const metrics = basics(collection, responses);
  const prev = previous ? basics(previous.collection, previous.responses) : null;
  const questions: FormStep[] = ((collection.meta_snapshot as { questions?: FormStep[] } | null)?.questions ?? []).filter((q) => q && q.id);

  // Primeiro contato: perguntas reconhecidas pelas opções ("Até 5 minutos", "Ligação"...).
  const acPerguntas = lerPerguntas(questions);
  const mapa = sugerirMapa(acPerguntas);
  const resumo = resumirColeta(
    acPerguntas,
    responses.map((r) => ({ corretor: r.broker_id, respostas: r.answers ?? {}, em: r.completed_at })),
    mapa,
  );
  const d = resumo.diag;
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

  // Empreendimentos
  const developments = collection.developments
    .map((dev) => {
      const rows = responses.filter((r) => r.development_name === dev.name);
      const sc = avg(scoresOf(rows));
      const averageScore = sc === null ? null : round1(sc);
      return { name: dev.name, responses: rows.length, averageScore, leads: dev.leads || 0, spend: dev.spend || 0, cpl: dev.leads ? dev.spend / dev.leads : null, tone: toneForScore(averageScore) };
    })
    .sort((a, b) => (b.averageScore ?? -1) - (a.averageScore ?? -1) || b.leads - a.leads);

  // O que o time respondeu (fora as perguntas já mostradas em primeiro contato)
  const usadas = new Set([mapa.tempo, mapa.contato].filter(Boolean));
  const report: ReportQuestion[] = [];
  for (const q of questions) {
    if (usadas.has(q.id)) continue;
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
      report.push({ title: q.title, kind: "choice", options, total, answers: total });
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

  // Objeções: campo de objeção da resposta; repetições somadas sem diferenciar maiúsculas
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

  // Falas: respostas de texto curtas (sem repetir as objeções), uma por pergunta antes de repetir
  const textQs = questions.filter((q) => q.type === "long_text" || q.type === "short_text");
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

  // Corretores
  const expectedBy = collection.expected_by_broker ?? {};
  const brokerIds = Array.from(new Set([...responses.map((r) => r.broker_id), ...Object.keys(expectedBy)]));
  const brokers = brokerIds
    .map((id) => {
      const rows = responses.filter((r) => r.broker_id === id);
      const sc = avg(scoresOf(rows));
      return { name: rows[0]?.broker_name ?? "Corretor", responses: rows.length, expected: expectedBy[id] ?? null, averageScore: sc === null ? null : round1(sc) };
    })
    .filter((b) => b.responses > 0 || b.expected)
    .sort((a, b) => b.responses - a.responses || a.name.localeCompare(b.name));

  // Análise: diagnóstico de IA quando existe; senão, o diagnóstico automático
  const canonical = responses.map((r) => (r.objection ? { ...r, objection: objMap.get(norm(r.objection))?.label ?? r.objection } : r));
  const diag: CommercialDiagnosis = collection.ai_diagnosis ?? buildCommercialDiagnosis(collection.developments, canonical);
  const actions: string[] = [];
  if (time && time.r5 < 70)
    actions.push(`Primeiro contato em até 5 minutos: hoje ${time.r5}% do time diz atender nesse tempo. Notificação ligada no celular e ligação na hora do cadastro.`);
  if (channel && channel.msg > channel.lig)
    actions.push(`Ligar antes de mandar mensagem: ${channel.msg}% do time começa pela mensagem. A ligação qualifica e marca a visita na mesma conversa.`);
  if (metrics.responseRate !== null && metrics.responseRate < 80)
    actions.push(`Subir a adesão da análise: ${Math.round(metrics.responseRate)}% das respostas esperadas chegaram. Sem a visão de todos, a campanha é ajustada no escuro.`);
  diag.recommendations.map(enxugar).forEach((r) => actions.push(r));

  const deltas = {
    averageScore: prev && prev.averageScore !== null && metrics.averageScore !== null ? round1(metrics.averageScore - prev.averageScore) : null,
    cpl: prev && prev.cpl !== null && metrics.cpl !== null && prev.cpl > 0 ? Math.round(((metrics.cpl - prev.cpl) / prev.cpl) * 100) : null,
    responseRate: prev && prev.responseRate !== null && metrics.responseRate !== null ? Math.round(metrics.responseRate - prev.responseRate) : null,
    previousName: previous?.collection.name ?? null,
  };

  const summary = collection.ai_diagnosis?.executiveSummary?.trim() || resumoAutomatico(metrics, developments, time, channel);

  return {
    metrics,
    deltas,
    summary,
    firstContact: { time, channel },
    developments,
    questions: report.slice(0, 6),
    objections,
    quotes,
    brokers,
    highlights: diag.highlights.slice(0, 3),
    risks: diag.risks.slice(0, 3),
    actions: Array.from(new Set(actions)).slice(0, 5),
    aiDiagnosis: !!collection.ai_diagnosis,
  };
}

function resumoAutomatico(
  m: CommercialReport["metrics"],
  devs: CommercialReport["developments"],
  time: CommercialReport["firstContact"]["time"],
  channel: CommercialReport["firstContact"]["channel"],
) {
  if (!m.responses) return `Ainda não há respostas nesta coleta. Foram ${m.leads} leads e ${money(m.spend)} em anúncios no período.`;
  const partes = [
    `${m.responses} resposta${m.responses === 1 ? "" : "s"} de ${m.brokers} corretor${m.brokers === 1 ? "" : "es"}${m.averageScore !== null ? `, percepção média de ${fmt1(m.averageScore)}/10` : ""}.`,
  ];
  const melhor = devs.find((d) => d.averageScore !== null);
  const pior = [...devs].reverse().find((d) => d.averageScore !== null);
  if (melhor && pior && melhor.name !== pior.name && (melhor.averageScore as number) - (pior.averageScore as number) >= 1) partes.push(`${melhor.name} tem a melhor leitura (${fmt1(melhor.averageScore as number)}) e ${pior.name} a mais baixa (${fmt1(pior.averageScore as number)}).`);
  if (time) partes.push(`${time.r5}% do time diz fazer o primeiro contato em até 5 minutos.`);
  if (channel) partes.push(`${channel.lig}% do time começa pela ligação.`);
  return partes.join(" ");
}

/** Coleta anterior (pela data de fim) entre as coletas com respostas. */
export function previousGroup<T extends { collection: CommercialCollection }>(groups: T[], current: CommercialCollection): T | null {
  return (
    groups
      .filter((g) => g.collection.period_end < current.period_end)
      .sort((a, b) => b.collection.period_end.localeCompare(a.collection.period_end))[0] ?? null
  );
}
