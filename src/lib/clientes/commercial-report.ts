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
import { canalContato, faixaTempo, lerPerguntas, resumirColeta, sugerirMapa } from "@/lib/apresentacoes/analise-comercial";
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
  /** Coletas do cliente com respostas (qualquer ordem), para a evolução. */
  history?: ReportGroup[];
}

/** Valor que um combinado acompanha na coleta seguinte. */
export type CheckKey = "adesao" | "r5" | "lig" | "rmais" | "retorno" | "objecao";
export interface ReportCheck {
  key: CheckKey;
  from: number;
  target: number;
  better: "up" | "down";
  /** Objeção acompanhada (key "objecao"). */
  label?: string;
}

export interface ReportAction {
  title: string;
  detail: string;
  owner?: string;
  goal?: string;
  check?: ReportCheck;
}

/** Combinado da coleta anterior e o que aconteceu nesta. */
export interface ReportFollowUp {
  title: string;
  goal: string;
  result: string;
  status: "hit" | "progress" | "miss" | "nodata";
}

export interface ReportVerdict {
  score: number;
  tone: Tom;
  label: string;
  headline: string;
  delta: number | null;
  parts: { label: string; value: number; weight: number }[];
}

export interface ReportTrend {
  labels: string[];
  lines: { label: string; values: (number | null)[] }[];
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
  /** referencia: rápido e pela ligação; acompanhar: lento, por mensagem ou com resposta pendente. */
  status: "referencia" | "acompanhar" | null;
  statusReason: string | null;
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
  /** Tamanho da amostra e o quanto confiar na leitura. */
  confidence: string;
  verdict: ReportVerdict | null;
  actions: ReportAction[];
  followUps: ReportFollowUp[];
  trend: ReportTrend | null;
  firstContact: {
    time: { r5: number; r30: number; r2h: number; rmais: number; total: number } | null;
    channel: { msg: number; lig: number; total: number } | null;
  };
  developments: { name: string; responses: number; averageScore: number | null; leads: number; spend: number; cpl: number | null; tone: Tom }[] | null;
  questions: ReportQuestion[];
  objections: { label: string; count: number; script: string | null }[];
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

/** Resposta sugerida para as objeções mais comuns do mercado imobiliário. */
const SCRIPTS: { re: RegExp; text: string }[] = [
  { re: /entrada|sinal|ato\b/, text: "Mostrar a entrada parcelada e simular com FGTS e subsídio. Perguntar: \"Quanto você consegue dar de entrada hoje?\" e montar o fluxo a partir desse número." },
  { re: /financ|credito|banco|renda|aprova|parcela/, text: "Oferecer a simulação de crédito na hora, com o correspondente. Pedir os dados básicos (renda, FGTS, idade) e voltar com o valor da parcela no mesmo dia." },
  { re: /preco|caro|valor|custo|orcamento|dinheiro/, text: "Não discutir o preço total: voltar ao que pesa para o cliente (local, planta, lazer) e mostrar a condição de pagamento. Perguntar: \"Se a parcela coubesse no seu orçamento, esse imóvel faria sentido para você?\"" },
  { re: /local|bairro|regiao|distan|longe|transito|acesso/, text: "Perguntar o que preocupa no local (trajeto, segurança, serviços) e mostrar o que fica perto, em minutos. Convidar para a visita no horário em que ele faria o trajeto." },
  { re: /prazo|entrega|obra|pronto|lancamento|planta\b/, text: "Mostrar o cronograma da obra e o histórico da construtora. Lembrar que, comprando na obra, a entrada é diluída até a entrega e o imóvel valoriza nesse período." },
  { re: /tamanho|metrag|pequen|quarto|vaga|planta/, text: "Perguntar quem vai morar e como usam a casa. Mostrar a planta com os móveis e, se não servir, oferecer outra tipologia do mesmo empreendimento." },
  { re: /pesquis|olhando|pressa|pensar|depois|momento/, text: "Perguntar o prazo e o que ele já viu. Combinar o próximo contato com dia e hora e mandar um material que ajude na comparação." },
  { re: /espos|marido|mulher|conjuge|familia|socio|decid/, text: "Convidar quem decide junto para a visita ou para uma ligação a três. Mandar um resumo curto do imóvel para ele mostrar em casa." },
  { re: /concorr|outro empreend|outra construt|outra imob/, text: "Perguntar o que ele gostou no outro e comparar ponto a ponto, sem falar mal do concorrente. Destacar o diferencial que pesa para o perfil dele." },
  { re: /respond|retorno|sumiu|visualiz|contato|atende/, text: "Ligar em horários diferentes e alternar ligação e mensagem: dia 1, 2, 4 e 7. Mensagem curta, com uma pergunta fácil de responder." },
];

export function scriptForObjection(label: string): string | null {
  const t = label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return SCRIPTS.find((x) => x.re.test(t))?.text ?? null;
}

/** Valores que os combinados acompanham. */
function checkValues(group: ReportGroup) {
  const b = basics(group);
  const fc = firstContactOf(group);
  const questions = questionsOf(group.collection);
  const retornoQ = questions.find((q) => (q.type === "rating" || q.type === "nps_scale") && /retorno/i.test(q.title));
  let retorno: number | null = null;
  if (retornoQ) {
    const nums = group.responses.map((r) => Number(r.answers?.[retornoQ.id])).filter((n) => Number.isFinite(n));
    const max = typeof retornoQ.maxRating === "number" && retornoQ.maxRating > 0 ? retornoQ.maxRating : retornoQ.type === "nps_scale" ? 10 : 5;
    const a = avg(nums);
    if (a !== null) retorno = round1((a / max) * 10);
  }
  const objections = new Map<string, number>();
  group.responses.forEach((r) => {
    const o = (r.objection ?? "").trim();
    if (o) objections.set(norm(o), (objections.get(norm(o)) ?? 0) + 1);
  });
  return {
    adesao: b.responseRate !== null ? Math.round(b.responseRate) : null,
    r5: fc.time?.r5 ?? null,
    lig: fc.channel?.lig ?? null,
    rmais: fc.time?.rmais ?? null,
    retorno,
    objections,
    responses: b.responses,
  };
}

function evaluate(check: ReportCheck, values: ReturnType<typeof checkValues>): { value: number | null; text: string } {
  if (check.key === "objecao") {
    const v = values.responses ? values.objections.get(norm(check.label ?? "")) ?? 0 : null;
    return { value: v, text: v === null ? "sem respostas" : plural(v, "citação", "citações") };
  }
  const v = values[check.key];
  return { value: v, text: v === null ? "sem dado" : check.key === "retorno" ? `${fmt1(v)}/10` : `${v}%` };
}

function followUpsOf(previous: CommercialReport, values: ReturnType<typeof checkValues>): ReportFollowUp[] {
  return previous.actions
    .filter((a): a is ReportAction & { check: ReportCheck } => !!a.check)
    .map((a) => {
      const { value, text } = evaluate(a.check, values);
      const { from, target, better } = a.check;
      const status: ReportFollowUp["status"] =
        value === null ? "nodata"
        : better === "up" ? (value >= target ? "hit" : value > from ? "progress" : "miss")
        : value <= target ? "hit" : value < from ? "progress" : "miss";
      const before = a.check.key === "objecao" ? String(from) : a.check.key === "retorno" ? fmt1(from) : `${from}%`;
      return { title: a.title, goal: (a.goal ?? "").replace(/\s*\(hoje [^)]*\)$/, ""), result: value === null ? text : `${before} → ${text}`, status };
    });
}

const roundUp10 = (v: number) => Math.min(100, Math.ceil(v / 10) * 10);
const shortDate = (iso: string) => {
  const [, m, d] = iso.slice(0, 10).split("-");
  return d && m ? `${d}/${m}` : iso;
};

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

/** "Objeção: transforme..." → título "Objeção" e o resto como detalhe. */
function toAction(text: string): ReportAction {
  const m = /^([^:.]{3,40}):\s*(.+)$/.exec(text);
  return m ? { title: m[1].trim(), detail: m[2].charAt(0).toUpperCase() + m[2].slice(1) } : { title: text, detail: "" };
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
  const objections = Array.from(objMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((o) => ({ ...o, script: kind === "comercial" ? scriptForObjection(o.label) : null }));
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

  const confidence = metrics.responses
    ? `Leitura com ${plural(metrics.responses, "resposta", "respostas")} de ${plural(metrics.brokers, "corretor", "corretores")}${metrics.responses < 5 || (metrics.responseRate !== null && metrics.responseRate < 50) ? ". Amostra pequena: use como sinal, não como conclusão." : "."}`
    : "Sem respostas nesta coleta.";

  const base = {
    kind,
    confidence,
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
        const time = latest(rows, qTime);
        const channel = latest(rows, qChannel);
        const expected = expectedBy[id] ?? null;
        const faixa = time ? faixaTempo(time) : null;
        const canal = channel ? canalContato(channel) : null;
        const pendente = expected !== null && rows.length < expected;
        const motivos = [
          faixa === "rmais" ? "mais de 2 h" : faixa === "r2h" ? "até 2 h" : null,
          canal === "msg" ? "mensagem primeiro" : null,
          pendente ? "análise pendente" : null,
        ].filter((x): x is string => !!x);
        const status: ReportBroker["status"] = faixa === "r5" && canal !== "msg" && !pendente ? "referencia" : motivos.length ? "acompanhar" : null;
        const statusReason = status === "referencia" ? (canal === "lig" ? "até 5 min, pela ligação" : "até 5 min") : motivos.length ? motivos.join(" · ") : null;
        return { name: rows[0]?.broker_name ?? "Corretor", status, statusReason, responses: rows.length, expected, averageScore: sc === null ? null : round1(sc), time, channel };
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

    const actions: ReportAction[] = [];
    if (time && time.r5 < 70)
      actions.push({
        title: "Primeiro contato em até 5 minutos",
        detail: `Hoje ${time.r5}% do time diz atender nesse tempo. Notificação de lead ligada no celular e ligação assim que o cadastro chegar.`,
        owner: "Todo o time",
        goal: `${roundUp10(time.r5 + 30)}% do time em até 5 min (hoje ${time.r5}%)`,
        check: { key: "r5", from: time.r5, target: roundUp10(time.r5 + 30), better: "up" },
      });
    if (channel && channel.msg > channel.lig)
      actions.push({
        title: "Ligar antes de mandar mensagem",
        detail: `${channel.msg}% do time começa pela mensagem. Na ligação dá para qualificar e marcar a visita na mesma conversa; a mensagem fica para quem não atende.`,
        owner: "Todo o time",
        goal: `${roundUp10(channel.lig + 30)}% começando pela ligação (hoje ${channel.lig}%)`,
        check: { key: "lig", from: channel.lig, target: roundUp10(channel.lig + 30), better: "up" },
      });
    if (time && time.rmais >= 20)
      actions.push({
        title: "Cobrir fora do horário e os picos",
        detail: `${time.rmais}% do time leva mais de 2 horas para o primeiro contato. Definir um plantão para noite, fim de semana e horários de pico.`,
        owner: "Gestor comercial",
        goal: `Ninguém acima de 2 h (hoje ${time.rmais}%)`,
        check: { key: "rmais", from: time.rmais, target: 0, better: "down" },
      });
    if (topObjection)
      actions.push({
        title: `Resposta combinada para "${topObjection.label}"`,
        detail: `Objeção mais citada (${plural(topObjection.count, "vez", "vezes")}). Treinar a resposta sugerida abaixo com o time e usar a mesma em todos os atendimentos.`,
        owner: "Gestor comercial com o time",
        goal: topObjection.count > 1 ? `Menos citações (hoje ${topObjection.count})` : "Resposta treinada com o time",
        check: topObjection.count > 1 ? { key: "objecao", from: topObjection.count, target: Math.floor(topObjection.count / 2), better: "down", label: topObjection.label } : undefined,
      });
    if (retorno && (retorno.value ?? 10) < 6)
      actions.push({
        title: "Cadência para quem não responde",
        detail: "Ligação no dia 1, mensagem no dia 2, nova ligação no dia 4 e no dia 7, em horários diferentes.",
        owner: "Todo o time",
        goal: `Retorno dos leads em ${fmt1(Math.min(10, (retorno.value ?? 0) + 1.5))}/10 (hoje ${fmt1(retorno.value ?? 0)})`,
        check: { key: "retorno", from: retorno.value ?? 0, target: Math.min(10, round1((retorno.value ?? 0) + 1.5)), better: "up" },
      });
    if (pending.length || (rate !== null && rate < 80))
      actions.push({
        title: "Todo o time responde a análise",
        detail: pending.length
          ? `${pending.length === 1 ? "Falta" : "Faltam"} ${listNames(pending.slice(0, 4).map((b) => b.name))}${pending.length > 4 ? ` e mais ${pending.length - 4}` : ""}. Sem a visão de todos, os combinados valem só para parte do time.`
          : "Sem a visão de todos, os combinados valem só para parte do time.",
        owner: "Gestor comercial",
        goal: `100% das respostas${rate !== null ? ` (hoje ${rate}%)` : ""}`,
        check: rate !== null ? { key: "adesao", from: rate, target: 100, better: "up" } : undefined,
      });
    if (!actions.length)
      actions.push({ title: "Manter o ritmo", detail: "Primeiro contato em até 5 minutos, pela ligação, e a resposta semanal da análise.", owner: "Todo o time" });

    // Nota do atendimento: média ponderada do que a coleta mede
    const parts = [
      time ? { label: "Velocidade", value: Math.round(time.r5 + time.r30 * 0.6 + time.r2h * 0.25), weight: 40 } : null,
      channel ? { label: "Ligação primeiro", value: channel.lig, weight: 25 } : null,
      rate !== null ? { label: "Adesão", value: rate, weight: 20 } : null,
      retorno ? { label: "Retorno dos leads", value: Math.round((retorno.value ?? 0) * 10), weight: 15 } : null,
    ].filter((x): x is { label: string; value: number; weight: number } => !!x);
    const scoreOf = (ps: typeof parts) => (ps.length ? Math.round(ps.reduce((sum, x) => sum + x.value * x.weight, 0) / ps.reduce((sum, x) => sum + x.weight, 0)) : null);
    const score = metrics.responses ? scoreOf(parts) : null;
    let verdict: ReportVerdict | null = null;
    if (score !== null) {
      const weakest = [...parts].sort((a, b) => a.value - b.value)[0];
      const HEAD: Record<string, string> = {
        Velocidade: "O maior ganho está na velocidade do primeiro contato.",
        "Ligação primeiro": "O maior ganho está em começar a conversa pela ligação.",
        Adesão: "O maior ganho está em todo o time responder a análise.",
        "Retorno dos leads": "O maior ganho está no retorno dos leads que não respondem.",
      };
      const prevReport = previous ? buildCommercialReport({ clientName: input.clientName, ...previous }, "comercial") : null;
      verdict = {
        score,
        tone: score >= 75 ? "ok" : score >= 50 ? "warn" : "crit",
        label: score >= 75 ? "Atendimento no caminho certo" : score >= 50 ? "Atendimento com ajustes a fazer" : "Atendimento precisa de prioridade",
        headline: weakest.value >= 80 ? "Todos os pontos estão perto da meta. O foco é manter o ritmo." : HEAD[weakest.label],
        delta: prevReport?.verdict ? score - prevReport.verdict.score : null,
        parts,
      };
    }

    const followUps = previous ? followUpsOf(buildCommercialReport({ clientName: input.clientName, ...previous }, "comercial"), checkValues(input)) : [];

    // Evolução: até 6 coletas, da mais antiga para a atual
    const serie = [...(input.history ?? []).filter((g) => g.collection.id !== collection.id && g.collection.period_end <= collection.period_end), { collection, responses }]
      .sort((a, b) => a.collection.period_end.localeCompare(b.collection.period_end))
      .slice(-6);
    let trend: ReportTrend | null = null;
    if (serie.length >= 2) {
      const vals = serie.map(checkValues);
      trend = {
        labels: serie.map((g) => shortDate(g.collection.period_end)),
        lines: [
          { label: "Adesão", values: vals.map((v) => v.adesao) },
          { label: "Até 5 min", values: vals.map((v) => v.r5) },
          { label: "Ligação primeiro", values: vals.map((v) => v.lig) },
        ].filter((l) => l.values.some((v) => v !== null)),
      };
    }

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
      verdict,
      actions: actions.slice(0, 5),
      followUps,
      trend,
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
    verdict: null,
    actions: Array.from(new Set(diag.recommendations.map(enxugar))).slice(0, 5).map(toAction),
    followUps: [],
    trend: null,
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
