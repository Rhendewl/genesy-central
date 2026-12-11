/**
 * PDF da Análise Comercial (A4, fundo claro). Ordem pensada para quem lê
 * com pressa: números do período, leitura, o que fazer agora, primeiro
 * contato; depois o detalhe por empreendimento, as respostas do time,
 * objeções, falas e corretores. A análise vem de `buildCommercialReport`.
 */
import { jsPDF } from "jspdf";
import type { CommercialCollection, CommercialResponse } from "@/types/commercial-intelligence";
import { buildCommercialReport, toneForScore, type CommercialReport, type Tom } from "@/lib/clientes/commercial-report";

type RGB = [number, number, number];
type SummaryGroup = { collection: CommercialCollection; responses: CommercialResponse[] };
type SummaryInput = {
  clientName: string;
  collection: CommercialCollection;
  responses: CommercialResponse[];
  /** Coleta anterior, para mostrar a variação dos números. */
  previous?: SummaryGroup | null;
};
type SummaryAssets = { logo: string; lightFont: string; mediumFont: string };

const W = 210;
const H = 297;
const M = 16;
const CW = W - M * 2;
const BOTTOM = 279;
const INK: RGB = [17, 20, 23];
const MUTED: RGB = [96, 104, 112];
const SOFT: RGB = [150, 157, 164];
const LINE: RGB = [226, 230, 234];
const SURFACE: RGB = [246, 248, 249];
const BLUE: RGB = [39, 140, 230];
const BLUE_SOFT: RGB = [236, 246, 255];
const GREEN: RGB = [24, 143, 91];
const AMBER: RGB = [201, 129, 20];
const RED: RGB = [208, 66, 60];
const TONE: Record<Tom, RGB> = { ok: GREEN, warn: AMBER, crit: RED, none: SOFT };

const moneyFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
const money = (v: number) => moneyFmt.format(v);
const num = (v: number, d = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
const date = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
};

function cleanText(value: unknown) {
  return String(value ?? "")
    .replace(/[‐-―]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .trim();
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    const chunk = bytes.subarray(index, index + 0x8000);
    for (let offset = 0; offset < chunk.length; offset += 1) binary += String.fromCharCode(chunk[offset]);
  }
  return btoa(binary);
}

async function loadLogoDataUrl() {
  const response = await fetch("/brand/genesy-all-preto.svg");
  if (!response.ok) throw new Error("Não foi possível carregar a logomarca");
  const url = URL.createObjectURL(await response.blob());
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 1370;
    canvas.height = 299;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a logomarca");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadDefaultAssets(): Promise<SummaryAssets> {
  const [logo, lightResponse, mediumResponse] = await Promise.all([
    loadLogoDataUrl(),
    fetch("/brand/tt-firs-neue-light.ttf"),
    fetch("/brand/tt-firs-neue-medium.ttf"),
  ]);
  if (!lightResponse.ok || !mediumResponse.ok) throw new Error("Não foi possível carregar a fonte da marca");
  return {
    logo,
    lightFont: arrayBufferToBase64(await lightResponse.arrayBuffer()),
    mediumFont: arrayBufferToBase64(await mediumResponse.arrayBuffer()),
  };
}

export function calculateCommercialSummaryMetrics(collection: CommercialCollection, responses: CommercialResponse[]) {
  const scored = responses.filter((response) => typeof response.score === "number");
  const leads = collection.developments.reduce((sum, development) => sum + development.leads, 0);
  const spend = collection.developments.reduce((sum, development) => sum + development.spend, 0);
  return {
    responses: responses.length,
    developments: collection.developments.length,
    averageScore: scored.length ? scored.reduce((sum, response) => sum + Number(response.score), 0) / scored.length : null,
    leads,
    spend,
    cpl: leads ? spend / leads : null,
    responseRate: collection.expected_responses ? responses.length / collection.expected_responses * 100 : null,
  };
}

export function commercialSummaryFilename(clientName: string, periodEnd: string) {
  const safeName = clientName.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/(^-|-$)/g, "").toLowerCase() || "cliente";
  return `resumo-analise-comercial-${safeName}-${periodEnd}.pdf`;
}

export function createCommercialIntelligenceSummaryPdf(input: SummaryInput, assets: SummaryAssets) {
  const { clientName, collection } = input;
  const r: CommercialReport = buildCommercialReport(input);
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  pdf.addFileToVFS("tt-firs-light.ttf", assets.lightFont);
  pdf.addFont("tt-firs-light.ttf", "TTFirsNeue", "normal");
  pdf.addFileToVFS("tt-firs-medium.ttf", assets.mediumFont);
  pdf.addFont("tt-firs-medium.ttf", "TTFirsNeue", "bold");

  let y = M;
  const set = (color: RGB, size: number, style: "normal" | "bold" = "normal") => {
    pdf.setTextColor(...color);
    pdf.setFont("TTFirsNeue", style);
    pdf.setFontSize(size);
  };
  /** Altura de uma linha de texto (mm) para o tamanho em pt. */
  const lh = (size: number) => size * 0.3528 * 1.38;
  const wrap = (text: unknown, width: number) => pdf.splitTextToSize(cleanText(text), width) as string[];
  const fill = (c: RGB) => pdf.setFillColor(...c);
  const stroke = (c: RGB) => pdf.setDrawColor(...c);

  const pageHeader = () => {
    pdf.addImage(assets.logo, "PNG", M, 12, 25, 5.45);
    set(SOFT, 7, "bold");
    pdf.text(`ANÁLISE COMERCIAL  ·  ${cleanText(clientName).toUpperCase()}`, W - M, 15.8, { align: "right" });
    stroke(LINE);
    pdf.setLineWidth(0.25);
    pdf.line(M, 21, W - M, 21);
    y = 30;
  };
  const newPage = () => {
    pdf.addPage("a4", "portrait");
    pageHeader();
  };
  const ensure = (h: number) => {
    if (y + h > BOTTOM) newPage();
  };
  const section = (title: string, hint?: string, need = 30) => {
    ensure(need);
    set(INK, 12.5, "bold");
    pdf.text(title, M, y);
    if (hint) {
      set(SOFT, 7.6);
      pdf.text(hint, W - M, y, { align: "right" });
    }
    y += 6.5;
  };
  const bar = (x: number, yy: number, w: number, h: number, ratio: number, color: RGB, track: RGB = SURFACE) => {
    fill(track);
    pdf.roundedRect(x, yy, w, h, h / 2, h / 2, "F");
    const fw = Math.max(0, Math.min(1, ratio)) * w;
    if (fw > 0.4) {
      fill(color);
      pdf.roundedRect(x, yy, Math.max(fw, h), h, h / 2, h / 2, "F");
    }
  };

  // ---------- Capa / página 1 ----------
  pdf.addImage(assets.logo, "PNG", M, 14, 32, 6.98);
  set(SOFT, 7.4, "bold");
  pdf.text("ANÁLISE COMERCIAL", W - M, 17, { align: "right" });
  set(MUTED, 7.4);
  pdf.text(`Período ${date(collection.period_start)} a ${date(collection.period_end)}`, W - M, 21.2, { align: "right" });
  y = 38;
  set(INK, 24, "bold");
  const titleLines = wrap(clientName, CW);
  pdf.text(titleLines, M, y);
  y += titleLines.length * lh(24) + 0.5;
  set(MUTED, 9.5);
  const m = r.metrics;
  const sub = [
    cleanText(collection.name),
    `${m.responses} resposta${m.responses === 1 ? "" : "s"} de ${m.brokers} corretor${m.brokers === 1 ? "" : "es"}`,
    `${m.developments} empreendimento${m.developments === 1 ? "" : "s"}`,
  ].filter(Boolean).join("  ·  ");
  pdf.text(wrap(sub, CW), M, y);
  y += 9;

  // KPIs
  const deltaText = (v: number | null, unit: string, betterUp: boolean): { text: string; color: RGB } | null => {
    if (v === null || v === 0) return v === 0 ? { text: `igual à anterior`, color: SOFT } : null;
    const up = v > 0;
    const good = up === betterUp;
    return { text: `${up ? "+" : "-"}${num(Math.abs(v))}${unit} vs anterior`, color: good ? GREEN : RED };
  };
  const kpis: { label: string; value: string; note: string; color: RGB; ratio?: number; delta?: { text: string; color: RGB } | null }[] = [
    {
      label: "Percepção dos leads",
      value: m.averageScore !== null ? `${num(m.averageScore)}/10` : "-",
      note: m.averageScore !== null ? (m.averageScore >= 7 ? "boa" : m.averageScore >= 5 ? "mediana" : "baixa") : "sem nota",
      color: TONE[toneForScore(m.averageScore)],
      ratio: m.averageScore !== null ? m.averageScore / 10 : undefined,
      delta: deltaText(r.deltas.averageScore, "", true),
    },
    {
      label: "Adesão do time",
      value: m.responseRate !== null ? `${Math.round(m.responseRate)}%` : String(m.responses),
      note: m.expected ? `${m.responses} de ${m.expected} respostas` : "respostas",
      color: m.responseRate === null ? INK : m.responseRate >= 80 ? GREEN : m.responseRate >= 50 ? AMBER : RED,
      ratio: m.responseRate !== null ? m.responseRate / 100 : undefined,
      delta: deltaText(r.deltas.responseRate, " p.p.", true),
    },
    { label: "Leads no período", value: m.leads.toLocaleString("pt-BR"), note: `${money(m.spend)} investidos`, color: INK },
    {
      label: "Custo por lead",
      value: m.cpl !== null ? money(m.cpl) : "-",
      note: "anúncios Meta",
      color: INK,
      delta: deltaText(r.deltas.cpl, "%", false),
    },
  ];
  const gap = 4;
  const kw = (CW - gap * 3) / 4;
  const kh = 30;
  kpis.forEach((k, i) => {
    const x = M + i * (kw + gap);
    fill(SURFACE);
    pdf.roundedRect(x, y, kw, kh, 2.5, 2.5, "F");
    set(MUTED, 7.4);
    pdf.text(k.label, x + 4, y + 6.5);
    set(k.color, k.value.length > 9 ? 14 : 17, "bold");
    pdf.text(k.value, x + 4, y + 15.5);
    set(SOFT, 7);
    pdf.text(wrap(k.note, kw - 8)[0] ?? "", x + 4, y + 20.6);
    if (k.ratio !== undefined) bar(x + 4, y + 23.2, kw - 8, 1.4, k.ratio, k.color, [232, 235, 238]);
    if (k.delta) {
      set(k.delta.color, 6.6, "bold");
      pdf.text(k.delta.text, x + 4, y + (k.ratio !== undefined ? 27.6 : 25.6));
    }
  });
  y += kh + 4;
  if (r.deltas.previousName) {
    set(SOFT, 6.8);
    pdf.text(`Comparação com a coleta anterior: ${cleanText(r.deltas.previousName)}.`, M, y);
    y += 6;
  } else y += 2;

  // Leitura
  {
    set(INK, 9.6);
    const t = wrap(r.summary, CW - 12);
    const h = t.length * lh(9.6) + 10;
    fill(BLUE_SOFT);
    pdf.roundedRect(M, y, CW, h, 2.5, 2.5, "F");
    fill(BLUE);
    pdf.rect(M, y + 3, 1.2, h - 6, "F");
    set(BLUE, 7, "bold");
    pdf.text(r.aiDiagnosis ? "LEITURA DO PERÍODO · DIAGNÓSTICO" : "LEITURA DO PERÍODO", M + 6, y + 6);
    set(INK, 9.6);
    pdf.text(t, M + 6, y + 6 + lh(9.6) + 0.8);
    y += h + 9;
  }

  // O que fazer agora
  if (r.actions.length) {
    section("O que fazer agora", "em ordem de prioridade", 24);
    r.actions.forEach((a, i) => {
      set(INK, 9.2);
      const t = wrap(a, CW - 12);
      const h = t.length * lh(9.2) + 4.5;
      ensure(h);
      fill(i === 0 ? INK : SURFACE);
      pdf.circle(M + 3.3, y + 2.4, 3.3, "F");
      set(i === 0 ? [255, 255, 255] : INK, 8, "bold");
      pdf.text(String(i + 1), M + 3.3, y + 3.5, { align: "center" });
      set(INK, 9.2);
      pdf.text(t, M + 10, y + 3.4);
      y += h;
    });
    y += 5;
  }

  // Primeiro contato
  const { time, channel } = r.firstContact;
  if (time || channel) {
    section("Primeiro contato", `${(time ?? channel)?.total ?? 0} corretores`, 34);
    const stacked = (label: string, parts: { label: string; pct: number; color: RGB }[], note: string) => {
      ensure(20);
      set(MUTED, 8);
      pdf.text(label, M, y);
      set(SOFT, 7.2);
      pdf.text(note, W - M, y, { align: "right" });
      y += 2.8;
      let x = M;
      const bh = 6;
      fill(SURFACE);
      pdf.roundedRect(M, y, CW, bh, 1.5, 1.5, "F");
      parts.forEach((p) => {
        const w = (p.pct / 100) * CW;
        if (w <= 0) return;
        fill(p.color);
        pdf.rect(x, y, w, bh, "F");
        if (w > 11) {
          set([255, 255, 255], 7.2, "bold");
          pdf.text(`${p.pct}%`, x + w / 2, y + 4.1, { align: "center" });
        }
        x += w;
      });
      y += bh + 4.2;
      let lx = M;
      parts.forEach((p) => {
        fill(p.color);
        pdf.circle(lx + 1.2, y - 1, 1.1, "F");
        set(MUTED, 7.2);
        const txt = `${p.label} ${p.pct}%`;
        pdf.text(txt, lx + 3.4, y);
        lx += pdf.getTextWidth(txt) + 9;
      });
      y += 8;
    };
    if (time)
      stacked(
        "Tempo até o primeiro contato",
        [
          { label: "Até 5 min", pct: time.r5, color: GREEN },
          { label: "Até 30 min", pct: time.r30, color: [120, 190, 120] },
          { label: "Até 2 h", pct: time.r2h, color: AMBER },
          { label: "Mais de 2 h", pct: time.rmais, color: RED },
        ],
        "meta: 100% em até 5 min",
      );
    if (channel)
      stacked(
        "Como o time começa a conversa",
        [
          { label: "Ligação", pct: channel.lig, color: GREEN },
          { label: "Mensagem", pct: channel.msg, color: AMBER },
        ],
        "meta: ligar primeiro",
      );
  }

  // Empreendimentos
  if (r.developments.length) {
    section("Empreendimentos", "nota média dada pelos corretores", 30);
    const cols = [
      { t: "Empreendimento", x: M, w: 58, a: "left" as const },
      { t: "Nota", x: M + 60, w: 44, a: "left" as const },
      { t: "Respostas", x: M + 124, w: 0, a: "right" as const },
      { t: "Leads", x: M + 142, w: 0, a: "right" as const },
      { t: "CPL", x: W - M, w: 0, a: "right" as const },
    ];
    set(SOFT, 7, "bold");
    cols.forEach((c) => pdf.text(c.t.toUpperCase(), c.x, y, { align: c.a }));
    y += 2.5;
    stroke(LINE);
    pdf.line(M, y, W - M, y);
    y += 5.2;
    r.developments.forEach((d) => {
      ensure(9);
      set(INK, 9, "bold");
      pdf.text(wrap(d.name, 56)[0] ?? "", M, y);
      if (d.averageScore !== null) {
        bar(M + 60, y - 2.2, 30, 2.4, d.averageScore / 10, TONE[d.tone]);
        set(TONE[d.tone], 9, "bold");
        pdf.text(num(d.averageScore), M + 93, y);
      } else {
        set(SOFT, 8.4);
        pdf.text("sem resposta", M + 60, y);
      }
      set(INK, 9);
      pdf.text(String(d.responses), M + 124, y, { align: "right" });
      pdf.text(d.leads.toLocaleString("pt-BR"), M + 142, y, { align: "right" });
      pdf.text(d.cpl !== null ? money(d.cpl) : "-", W - M, y, { align: "right" });
      y += 3.2;
      stroke(LINE);
      pdf.line(M, y, W - M, y);
      y += 5.4;
    });
    y += 5;
  }

  // O que o time respondeu
  if (r.questions.length) {
    section("O que o time respondeu", undefined, 40);
    const colW = (CW - 8) / 2;
    const heightOf = (q: CommercialReport["questions"][number]) => {
      set(INK, 8.6, "bold");
      const tl = wrap(q.title, colW - 8).length;
      const body = q.kind === "choice" ? (q.options?.length ?? 0) * 6.4 + 1 : 14;
      return 6 + tl * lh(8.6) + body + 3;
    };
    for (let i = 0; i < r.questions.length; i += 2) {
      const pair = r.questions.slice(i, i + 2);
      const h = Math.max(...pair.map(heightOf));
      ensure(h + 4);
      pair.forEach((q, j) => {
        const x = M + j * (colW + 8);
        stroke(LINE);
        pdf.setLineWidth(0.3);
        pdf.roundedRect(x, y, colW, h, 2.5, 2.5, "S");
        set(INK, 8.6, "bold");
        const tl = wrap(q.title, colW - 8);
        pdf.text(tl, x + 4, y + 6);
        let yy = y + 6 + tl.length * lh(8.6) + 1.5;
        if (q.kind === "choice") {
          q.options?.forEach((o, k) => {
            set(k === 0 ? INK : MUTED, 7.8, k === 0 ? "bold" : "normal");
            pdf.text(wrap(o.label, colW - 26)[0] ?? "", x + 4, yy);
            pdf.text(`${o.pct}%`, x + colW - 4, yy, { align: "right" });
            bar(x + 4, yy + 1.3, colW - 8, 1.6, o.pct / 100, k === 0 ? BLUE : [168, 205, 238]);
            yy += 6.4;
          });
        } else {
          const v = q.value ?? 0;
          const tone = q.kind === "rating" ? TONE[toneForScore(v)] : INK;
          set(tone, 17, "bold");
          const big = q.kind === "rating" ? `${num(v)}/10` : v.toLocaleString("pt-BR");
          pdf.text(big, x + 4, yy + 6.5);
          set(SOFT, 7.2);
          pdf.text(q.kind === "rating" ? `média de ${q.answers} resposta${q.answers === 1 ? "" : "s"}` : `total em ${q.answers} resposta${q.answers === 1 ? "" : "s"}`, x + 4, yy + 11);
          if (q.kind === "rating") bar(x + colW / 2, yy + 4.6, colW / 2 - 4, 1.8, v / 10, tone);
        }
      });
      y += h + 4;
    }
    y += 4;
  }

  // Objeções
  if (r.objections.length) {
    section("Objeções mais citadas", undefined, 26);
    const max = r.objections[0].count;
    r.objections.forEach((o) => {
      set(INK, 8.8);
      const t = wrap(o.label, CW - 60);
      const h = Math.max(t.length * lh(8.8), 4) + 3.6;
      ensure(h);
      set(INK, 8.8);
      pdf.text(t, M, y);
      bar(W - M - 46, y - 2.3, 36, 2.6, o.count / max, AMBER);
      set(INK, 8.8, "bold");
      pdf.text(`${o.count}x`, W - M, y, { align: "right" });
      y += h;
    });
    y += 5;
  }

  // Destaques e pontos de atenção
  if (r.highlights.length || r.risks.length) {
    const colW = (CW - 8) / 2;
    const blockH = (items: string[]) => {
      set(INK, 8.4);
      return items.reduce((s, it) => s + wrap(it, colW - 8).length * lh(8.4) + 2.6, 0);
    };
    const h = Math.max(blockH(r.highlights), blockH(r.risks)) + 12;
    ensure(h + 8);
    const column = (x: number, title: string, items: string[], color: RGB) => {
      fill(SURFACE);
      pdf.roundedRect(x, y, colW, h, 2.5, 2.5, "F");
      fill(color);
      pdf.circle(x + 5, y + 5.6, 1.2, "F");
      set(color, 8, "bold");
      pdf.text(title.toUpperCase(), x + 8, y + 6.6);
      let yy = y + 12.6;
      items.forEach((it) => {
        set(INK, 8.4);
        const t = wrap(it, colW - 8);
        pdf.text(t, x + 4, yy);
        yy += t.length * lh(8.4) + 2.6;
      });
      if (!items.length) {
        set(SOFT, 8.4);
        pdf.text("Nada a destacar.", x + 4, yy);
      }
    };
    column(M, "Destaques", r.highlights, GREEN);
    column(M + colW + 8, "Pontos de atenção", r.risks, AMBER);
    y += h + 9;
  }

  // Falas
  if (r.quotes.length) {
    section("O que os corretores escreveram", undefined, 24);
    r.quotes.forEach((q) => {
      set(INK, 9);
      const t = wrap(`"${q.text}"`, CW - 8);
      const h = t.length * lh(9) + 7.5;
      ensure(h);
      fill(LINE);
      pdf.rect(M, y - 3, 0.8, h - 3.4, "F");
      set(INK, 9);
      pdf.text(t, M + 5, y);
      set(SOFT, 7);
      pdf.text(wrap(`${q.broker ? `${q.broker} · ` : ""}${q.question}`, CW - 8)[0] ?? "", M + 5, y + t.length * lh(9) + 0.6);
      y += h;
    });
    y += 4;
  }

  // Corretores
  if (r.brokers.length) {
    section("Corretores", "respostas e nota média", 24);
    const colW = (CW - 8) / 2;
    const rows = Math.ceil(r.brokers.length / 2);
    for (let i = 0; i < rows; i += 1) {
      ensure(8);
      [r.brokers[i], r.brokers[i + rows]].forEach((b, j) => {
        if (!b) return;
        const x = M + j * (colW + 8);
        set(INK, 8.6);
        pdf.text(wrap(b.name, colW - 40)[0] ?? "", x, y);
        const pend = b.expected !== null && b.responses < b.expected;
        set(pend ? RED : MUTED, 8.2, pend ? "bold" : "normal");
        pdf.text(b.expected ? `${b.responses}/${b.expected}` : String(b.responses), x + colW - 14, y, { align: "right" });
        set(TONE[toneForScore(b.averageScore)], 8.6, "bold");
        pdf.text(b.averageScore !== null ? num(b.averageScore) : "-", x + colW, y, { align: "right" });
        stroke(LINE);
        pdf.line(x, y + 2.4, x + colW, y + 2.4);
      });
      y += 7.2;
    }
  }

  // Rodapé
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    stroke(LINE);
    pdf.setLineWidth(0.25);
    pdf.line(M, 285, W - M, 285);
    set(SOFT, 6.8);
    pdf.text(`GENESY · Análise comercial · ${cleanText(collection.name)}`, M, 289.5);
    pdf.text(`${page}/${pages}`, W - M, 289.5, { align: "right" });
  }
  return pdf;
}

export async function saveCommercialIntelligenceSummaryPdf(input: SummaryInput) {
  const assets = await loadDefaultAssets();
  createCommercialIntelligenceSummaryPdf(input, assets).save(commercialSummaryFilename(input.clientName, input.collection.period_end));
}
