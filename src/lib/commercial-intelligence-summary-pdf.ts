/**
 * PDFs da Análise Comercial (A4, fundo claro), um para cada recorte de
 * `buildCommercialReport`: "comercial" (para o cliente, sobre o time) e
 * "marketing" (uso interno, sobre leads, verba e CPL). Ordem pensada para
 * quem lê com pressa: números, leitura, o que fazer agora; depois o detalhe.
 */
import { jsPDF } from "jspdf";
import type { CommercialCollection, CommercialResponse } from "@/types/commercial-intelligence";
import { buildCommercialReport, toneForScore, type CommercialReport, type ReportKind, type ReportKpi, type Tom } from "@/lib/clientes/commercial-report";

type RGB = [number, number, number];
type SummaryGroup = { collection: CommercialCollection; responses: CommercialResponse[] };
type SummaryInput = {
  clientName: string;
  collection: CommercialCollection;
  responses: CommercialResponse[];
  /** Coleta anterior, para mostrar a variação dos números e os combinados. */
  previous?: SummaryGroup | null;
  /** Coletas com respostas, para a evolução. */
  history?: SummaryGroup[];
};
type SummaryAssets = { logo: string; lightFont: string; mediumFont: string };

const W = 210;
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

/** Nome do arquivo: analise-comercial-<cliente>-<data>.pdf ou analise-marketing-... */
export function commercialReportFilename(kind: ReportKind, clientName: string, periodEnd: string) {
  const safeName = clientName.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/(^-|-$)/g, "").toLowerCase() || "cliente";
  return `analise-${kind}-${safeName}-${periodEnd}.pdf`;
}

export function createCommercialReportPdf(input: SummaryInput, assets: SummaryAssets, kind: ReportKind = "comercial") {
  const { clientName, collection } = input;
  const r: CommercialReport = buildCommercialReport(input, kind);
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  pdf.addFileToVFS("tt-firs-light.ttf", assets.lightFont);
  pdf.addFont("tt-firs-light.ttf", "TTFirsNeue", "normal");
  pdf.addFileToVFS("tt-firs-medium.ttf", assets.mediumFont);
  pdf.addFont("tt-firs-medium.ttf", "TTFirsNeue", "bold");
  const label = r.title.toUpperCase();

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
  const kpiColor = (k: ReportKpi): RGB => (k.tone === "neutral" ? INK : TONE[k.tone]);

  const pageHeader = () => {
    pdf.addImage(assets.logo, "PNG", M, 12, 25, 5.45);
    set(SOFT, 7, "bold");
    pdf.text(`${label}  ·  ${cleanText(clientName).toUpperCase()}`, W - M, 15.8, { align: "right" });
    stroke(LINE);
    pdf.setLineWidth(0.25);
    pdf.line(M, 21, W - M, 21);
    y = 30;
  };
  const ensure = (h: number) => {
    if (y + h > BOTTOM) {
      pdf.addPage("a4", "portrait");
      pageHeader();
    }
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

  // ---------- Topo ----------
  pdf.addImage(assets.logo, "PNG", M, 14, 32, 6.98);
  set(SOFT, 7.4, "bold");
  pdf.text(label, W - M, 17, { align: "right" });
  set(MUTED, 7.4);
  pdf.text(`Período ${date(collection.period_start)} a ${date(collection.period_end)}`, W - M, 21.2, { align: "right" });
  y = 38;
  set(INK, 24, "bold");
  const titleLines = wrap(clientName, CW);
  pdf.text(titleLines, M, y);
  y += titleLines.length * lh(24) + 0.5;
  set(MUTED, 9.5);
  const m = r.metrics;
  const sub = (kind === "comercial"
    ? [cleanText(collection.name), `${m.responses} resposta${m.responses === 1 ? "" : "s"} de ${m.brokers} corretor${m.brokers === 1 ? "" : "es"}`]
    : [cleanText(collection.name), `${m.developments} empreendimento${m.developments === 1 ? "" : "s"}`, `${m.responses} resposta${m.responses === 1 ? "" : "s"} do time`]
  ).filter(Boolean).join("  ·  ");
  pdf.text(wrap(sub, CW), M, y);
  y += 9;

  const numeros = () => {
    // Números
    const gap = 4;
    const n = Math.max(1, r.kpis.length);
    const kw = (CW - gap * (n - 1)) / n;
    const kh = 30;
    r.kpis.forEach((k, i) => {
      const x = M + i * (kw + gap);
      const color = kpiColor(k);
      fill(SURFACE);
      pdf.roundedRect(x, y, kw, kh, 2.5, 2.5, "F");
      set(MUTED, 7.4);
      pdf.text(k.label, x + 4, y + 6.5);
      set(color, k.value.length > 9 ? 14 : 17, "bold");
      pdf.text(k.value, x + 4, y + 15.5);
      set(SOFT, 7);
      pdf.text(wrap(k.note, kw - 8)[0] ?? "", x + 4, y + 20.6);
      if (k.ratio !== undefined) bar(x + 4, y + 23.2, kw - 8, 1.4, k.ratio, color, [232, 235, 238]);
      if (k.delta) {
        set(k.delta.good === null ? SOFT : k.delta.good ? GREEN : RED, 6.6, "bold");
        pdf.text(k.delta.text, x + 4, y + (k.ratio !== undefined ? 27.6 : 25.6));
      }
    });
    y += kh + 4;
    if (r.comparedTo) {
      set(SOFT, 6.8);
      pdf.text(`Comparação com a coleta anterior: ${cleanText(r.comparedTo)}.`, M, y);
      y += 6;
    } else y += 2;
  };

  // Nota do atendimento (comercial) ou leitura do período (marketing)
  const verdictBox = () => {
    const v = r.verdict;
    if (!v) return false;
    const color = TONE[v.tone];
    set(INK, 9.4);
    const st = wrap(r.summary, CW - 62);
    const h = Math.max(44, st.length * lh(9.4) + 24);
    fill(SURFACE);
    pdf.roundedRect(M, y, CW, h, 3, 3, "F");
    // nota
    set(SOFT, 6.8, "bold");
    pdf.text("NOTA DO ATENDIMENTO", M + 6, y + 8);
    set(color, 30, "bold");
    pdf.text(String(v.score), M + 6, y + 21);
    const sw = pdf.getTextWidth(String(v.score));
    set(SOFT, 10);
    pdf.text("/100", M + 7 + sw, y + 21);
    bar(M + 6, y + 25, 40, 1.8, v.score / 100, color, [228, 232, 236]);
    if (v.delta !== null) {
      set(v.delta === 0 ? SOFT : v.delta > 0 ? GREEN : RED, 7, "bold");
      pdf.text(v.delta === 0 ? "igual à anterior" : `${v.delta > 0 ? "+" : "-"}${Math.abs(v.delta)} vs anterior`, M + 6, y + 31);
    }
    set(SOFT, 5.9);
    pdf.text(wrap(v.parts.map((p) => `${p.label} ${p.weight}%`).join(" · "), 44), M + 6, y + h - 7);
    // texto
    const tx = M + 56;
    stroke(LINE);
    pdf.line(tx - 4, y + 6, tx - 4, y + h - 6);
    set(color, 11, "bold");
    pdf.text(v.label, tx, y + 9);
    set(INK, 9.4, "bold");
    const hl = wrap(v.headline, CW - 62);
    pdf.text(hl, tx, y + 15);
    set(MUTED, 9.4);
    pdf.text(st, tx, y + 15 + hl.length * lh(9.4) + 1.5);
    y += h + 3;
    set(SOFT, 6.8);
    pdf.text(r.confidence, M, y + 1.5);
    y += 9;
    return true;
  };

  // Combinados da coleta anterior
  const followUps = () => {
    if (!r.followUps.length) return;
    section("Combinados da semana anterior", r.comparedTo ? cleanText(r.comparedTo) : undefined, 26);
    const STATUS: Record<string, { t: string; c: RGB }> = {
      hit: { t: "Atingido", c: GREEN },
      progress: { t: "Avançou", c: BLUE },
      miss: { t: "Não avançou", c: RED },
      nodata: { t: "Sem dado", c: SOFT },
    };
    set(SOFT, 7, "bold");
    pdf.text("COMBINADO", M, y);
    pdf.text("META", M + 72, y);
    pdf.text("RESULTADO", M + 132, y);
    y += 2.5;
    stroke(LINE);
    pdf.line(M, y, W - M, y);
    y += 5.2;
    r.followUps.forEach((f) => {
      set(INK, 8.6);
      const t = wrap(f.title, 68);
      set(MUTED, 8.2);
      const g = wrap(f.goal, 56);
      const h = Math.max(t.length, g.length) * lh(8.6) + 4.4;
      ensure(h);
      set(INK, 8.6, "bold");
      pdf.text(t, M, y);
      set(MUTED, 8.2);
      pdf.text(g, M + 72, y);
      set(INK, 8.6, "bold");
      pdf.text(f.result, M + 132, y);
      const st = STATUS[f.status];
      set(st.c, 8.2, "bold");
      pdf.text(st.t, W - M, y, { align: "right" });
      y += h - 3;
      stroke(LINE);
      pdf.line(M, y, W - M, y);
      y += 5.2;
    });
    y += 4;
  };

  // Evolução
  const trend = () => {
    const t = r.trend;
    if (!t || !t.lines.length) return;
    section("Evolução", `últimas ${t.labels.length} coletas`, 62);
    const COLORS: RGB[] = [BLUE, GREEN, AMBER];
    const ch = 34;
    const x0 = M + 8;
    const x1 = W - M - 4;
    const yTop = y + 2;
    const yBot = yTop + ch;
    [0, 50, 100].forEach((v) => {
      const yy = yBot - (v / 100) * ch;
      stroke(LINE);
      pdf.setLineWidth(0.2);
      pdf.line(x0, yy, x1, yy);
      set(SOFT, 6.4);
      pdf.text(`${v}%`, x0 - 2, yy + 1, { align: "right" });
    });
    const px = (i: number) => (t.labels.length === 1 ? (x0 + x1) / 2 : x0 + (i / (t.labels.length - 1)) * (x1 - x0));
    t.labels.forEach((l, i) => {
      set(SOFT, 6.6);
      pdf.text(l, px(i), yBot + 4.5, { align: "center" });
    });
    t.lines.forEach((line, k) => {
      const c = COLORS[k % COLORS.length];
      stroke(c);
      fill(c);
      pdf.setLineWidth(0.7);
      let prev: [number, number] | null = null;
      line.values.forEach((v, i) => {
        if (v === null) {
          prev = null;
          return;
        }
        const pt: [number, number] = [px(i), yBot - (Math.max(0, Math.min(100, v)) / 100) * ch];
        if (prev) pdf.line(prev[0], prev[1], pt[0], pt[1]);
        pdf.circle(pt[0], pt[1], 0.9, "F");
        prev = pt;
      });
    });
    pdf.setLineWidth(0.25);
    y = yBot + 10;
    let lx = M;
    t.lines.forEach((line, k) => {
      const c = COLORS[k % COLORS.length];
      const last = [...line.values].reverse().find((v) => v !== null);
      fill(c);
      pdf.circle(lx + 1.2, y - 1, 1.1, "F");
      set(MUTED, 7.4);
      const txt = `${line.label}${last !== undefined && last !== null ? ` ${last}%` : ""}`;
      pdf.text(txt, lx + 3.4, y);
      lx += pdf.getTextWidth(txt) + 10;
    });
    y += 9;
  };

  const leituraBox = () => {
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
      pdf.text(r.summaryLabel.toUpperCase(), M + 6, y + 6);
      set(INK, 9.6);
      pdf.text(t, M + 6, y + 6 + lh(9.6) + 0.8);
      y += h + 9;
    }

  };
  const acoes = () => {
    // Combinados / o que fazer agora
    if (r.actions.length) {
      section(kind === "comercial" ? "Combinados para a próxima semana" : "O que fazer agora", "em ordem de prioridade", 30);
      r.actions.forEach((a, i) => {
        set(INK, 9.4, "bold");
        const tt = wrap(a.title, CW - 12);
        set(INK, 8.8);
        const dt = a.detail ? wrap(a.detail, CW - 12) : [];
        const meta = [a.owner ? `Quem: ${a.owner}` : null, a.goal ? `Meta: ${a.goal}` : null].filter(Boolean).join("   ·   ");
        const h = tt.length * lh(9.4) + dt.length * lh(8.8) + (meta ? 5.2 : 0) + 5;
        ensure(h);
        fill(i === 0 ? INK : SURFACE);
        pdf.circle(M + 3.3, y + 2.4, 3.3, "F");
        set(i === 0 ? [255, 255, 255] : INK, 8, "bold");
        pdf.text(String(i + 1), M + 3.3, y + 3.5, { align: "center" });
        let yy = y + 3.4;
        set(INK, 9.4, "bold");
        pdf.text(tt, M + 10, yy);
        yy += tt.length * lh(9.4);
        if (dt.length) {
          set(MUTED, 8.8);
          pdf.text(dt, M + 10, yy);
          yy += dt.length * lh(8.8);
        }
        if (meta) {
          set(BLUE, 7.6, "bold");
          pdf.text(meta, M + 10, yy + 1.2);
        }
        y += h;
      });
      y += 4;
    }
  };
  const contato = () => {
    // Primeiro contato
    const { time, channel } = r.firstContact;
    if (time || channel) {
      section("Primeiro contato", `${(time ?? channel)?.total ?? 0} corretores`, 34);
      const stacked = (title: string, parts: { label: string; pct: number; color: RGB }[], note: string) => {
        ensure(20);
        set(MUTED, 8);
        pdf.text(title, M, y);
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

  };
  const empreendimentos = () => {
    // Empreendimentos (marketing)
    if (r.developments?.length) {
      section("Empreendimentos", "nota média dada pelos corretores", 30);
      const cols = [
        { t: "Empreendimento", x: M, a: "left" as const },
        { t: "Nota", x: M + 60, a: "left" as const },
        { t: "Respostas", x: M + 124, a: "right" as const },
        { t: "Leads", x: M + 142, a: "right" as const },
        { t: "CPL", x: W - M, a: "right" as const },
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

  };
  const respostas = () => {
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
        const cardW = pair.length === 1 ? CW : colW;
        const h = Math.max(...pair.map(heightOf));
        ensure(h + 4);
        pair.forEach((q, j) => {
          const x = M + j * (colW + 8);
          stroke(LINE);
          pdf.setLineWidth(0.3);
          pdf.roundedRect(x, y, cardW, h, 2.5, 2.5, "S");
          set(INK, 8.6, "bold");
          const tl = wrap(q.title, cardW - 8);
          pdf.text(tl, x + 4, y + 6);
          let yy = y + 6 + tl.length * lh(8.6) + 1.5;
          if (q.kind === "choice") {
            q.options?.forEach((o, k) => {
              set(k === 0 ? INK : MUTED, 7.8, k === 0 ? "bold" : "normal");
              pdf.text(wrap(o.label, cardW - 26)[0] ?? "", x + 4, yy);
              pdf.text(`${o.pct}%`, x + cardW - 4, yy, { align: "right" });
              bar(x + 4, yy + 1.3, cardW - 8, 1.6, o.pct / 100, k === 0 ? BLUE : [168, 205, 238]);
              yy += 6.4;
            });
          } else {
            const v = q.value ?? 0;
            const tone = q.kind === "rating" ? TONE[toneForScore(v)] : INK;
            set(tone, 17, "bold");
            pdf.text(q.kind === "rating" ? `${num(v)}/10` : v.toLocaleString("pt-BR"), x + 4, yy + 6.5);
            set(SOFT, 7.2);
            pdf.text(q.kind === "rating" ? `média de ${q.answers} resposta${q.answers === 1 ? "" : "s"}` : `total em ${q.answers} resposta${q.answers === 1 ? "" : "s"}`, x + 4, yy + 11);
            if (q.kind === "rating") bar(x + cardW / 2, yy + 4.6, cardW / 2 - 4, 1.8, v / 10, tone);
          }
        });
        y += h + 4;
      }
      y += 4;
    }

  };
  const objecoes = () => {
    // Objeções
    if (r.objections.length) {
      const withScript = r.objections.some((o) => o.script);
      section(withScript ? "Objeções e como responder" : "Objeções mais citadas", undefined, 26);
      const max = r.objections[0].count;
      r.objections.forEach((o) => {
        set(INK, 9, "bold");
        const t = wrap(o.label, CW - 60);
        set(MUTED, 8.4);
        const sc = o.script ? wrap(o.script, CW - 6) : [];
        const h = Math.max(t.length * lh(9), 4) + (sc.length ? sc.length * lh(8.4) + 3 : 0) + 4.2;
        ensure(h);
        set(INK, 9, "bold");
        pdf.text(t, M, y);
        bar(W - M - 46, y - 2.3, 36, 2.6, o.count / max, AMBER);
        pdf.text(`${o.count}x`, W - M, y, { align: "right" });
        let yy = y + t.length * lh(9) + 0.6;
        if (sc.length) {
          fill(GREEN);
          pdf.rect(M, yy - 2.6, 0.7, sc.length * lh(8.4) + 0.6, "F");
          set(MUTED, 8.4);
          pdf.text(sc, M + 4, yy);
          yy += sc.length * lh(8.4);
        }
        y += h;
        if (sc.length) {
          stroke(LINE);
          pdf.line(M, y - 3.2, W - M, y - 3.2);
          y += 1.5;
        }
      });
      y += 4;
    }
  };
  const destaques = () => {
    // Destaques e pontos de atenção
    if (r.highlights.length || r.risks.length) {
      const colW = (CW - 8) / 2;
      const blockH = (items: string[]) => {
        set(INK, 8.4);
        return items.reduce((s, it) => s + wrap(it, colW - 8).length * lh(8.4) + 2.6, 0);
      };
      const h = Math.max(blockH(r.highlights), blockH(r.risks), 6) + 12;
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
          pdf.text("Nada a apontar nesta coleta.", x + 4, yy);
        }
      };
      column(M, kind === "comercial" ? "O que está funcionando" : "Destaques", r.highlights, GREEN);
      column(M + colW + 8, kind === "comercial" ? "Oportunidades" : "Pontos de atenção", r.risks, AMBER);
      y += h + 9;
    }

  };
  const falas = () => {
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

  };
  const corretores = () => {
    // Corretores (comercial)
    if (r.brokers?.length) {
      // A tabela inteira vai para a próxima página quando não cabe e lá cabe toda.
      const tableH = 16 + r.brokers.length * 9.8;
      section("Corretores", undefined, y + tableH > BOTTOM && tableH < BOTTOM - 30 ? tableH : 24);
      const cTime = M + 62;
      const cChan = M + 100;
      const cStat = M + 140;
      set(SOFT, 7, "bold");
      pdf.text("CORRETOR", M, y);
      pdf.text("RESPOSTAS", M + 56, y, { align: "right" });
      pdf.text("SITUAÇÃO", cStat, y);
      pdf.text("PRIMEIRO CONTATO", cTime, y);
      pdf.text("COMEÇA POR", cChan, y);
      y += 2.5;
      stroke(LINE);
      pdf.line(M, y, W - M, y);
      y += 5.2;
      const timeTone = (t: string | null): RGB => {
        if (!t) return SOFT;
        const s = t.toLowerCase();
        return /5 ?min/.test(s) ? GREEN : /30/.test(s) ? INK : /mais/.test(s) ? RED : AMBER;
      };
      r.brokers.forEach((b) => {
        set(SOFT, 6.8);
        const reason = b.status ? wrap(b.statusReason ?? "", W - M - cStat) : [];
        const extra = Math.max(0, reason.length - 1) * 2.9;
        ensure(9.5 + extra);
        set(INK, 8.8);
        pdf.text(wrap(b.name, 38)[0] ?? "", M, y);
        const pend = b.expected !== null && b.responses < b.expected;
        set(pend ? RED : MUTED, 8.6, pend ? "bold" : "normal");
        pdf.text(b.expected ? `${b.responses}/${b.expected}` : String(b.responses), M + 56, y, { align: "right" });
        set(timeTone(b.time), 8.6, b.time ? "bold" : "normal");
        pdf.text(wrap(b.time ?? "-", cChan - cTime - 2)[0] ?? "-", cTime, y);
        const lig = b.channel ? /liga/i.test(b.channel) : null;
        set(lig === null ? SOFT : lig ? GREEN : AMBER, 8.6, b.channel ? "bold" : "normal");
        pdf.text(wrap(b.channel ?? "-", cStat - cChan - 2)[0] ?? "-", cChan, y);
        if (b.status) {
          set(b.status === "referencia" ? GREEN : AMBER, 8.4, "bold");
          pdf.text(b.status === "referencia" ? "Referência" : "Acompanhar", cStat, y);
          set(SOFT, 6.8);
          pdf.text(reason, cStat, y + 3.3);
        } else {
          set(SOFT, 8.4);
          pdf.text("-", cStat, y);
        }
        y += 4.6 + extra;
        stroke(LINE);
        pdf.line(M, y, W - M, y);
        y += 5.2;
      });
      y += 4;
    }

  };

  if (kind === "comercial") {
    const hasVerdict = verdictBox();
    numeros();
    if (!hasVerdict) leituraBox();
    followUps();
    acoes();
    trend();
    contato();
    corretores();
    objecoes();
    destaques();
    respostas();
    falas();
  } else {
    numeros();
    leituraBox();
    acoes();
    empreendimentos();
    respostas();
    objecoes();
    destaques();
    falas();
  }

  // Rodapé
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    stroke(LINE);
    pdf.setLineWidth(0.25);
    pdf.line(M, 285, W - M, 285);
    set(SOFT, 6.8);
    pdf.text(`GENESY · ${r.title} · ${cleanText(collection.name)}`, M, 289.5);
    pdf.text(`${page}/${pages}`, W - M, 289.5, { align: "right" });
  }
  return pdf;
}

export async function saveCommercialReportPdf(input: SummaryInput, kind: ReportKind) {
  const assets = await loadDefaultAssets();
  createCommercialReportPdf(input, assets, kind).save(commercialReportFilename(kind, input.clientName, input.collection.period_end));
}
