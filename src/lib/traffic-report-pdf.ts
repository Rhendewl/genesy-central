/**
 * Relatório de tráfego pago para o cliente: uma página A4, direta.
 * Topo com o período, três cartões (investimento, leads, custo por lead),
 * rosca com a divisão da verba entre as campanhas e funil do anúncio ao lead.
 * Cartões e textos na paleta da marca; cores só na rosca. Sem jargão técnico.
 */
import { jsPDF } from "jspdf";
import type { TrafficReportData } from "@/types/traffic-report";

type RGB = [number, number, number];
export type TrafficReportPdfAssets = { logoDark: string; logoLight: string; lightFont: string; mediumFont: string };
export type TrafficReportFileHandle = {
  createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>;
};

const W = 210;
const M = 16;
const CW = W - M * 2;
const INK: RGB = [12, 14, 16];
const MUTED: RGB = [104, 112, 120];
const SOFT: RGB = [156, 163, 170];
const LINE: RGB = [228, 231, 234];
const WHITE: RGB = [255, 255, 255];
/** Cores das campanhas na rosca; a última (cinza) fica para "Outras". */
const SLICES: RGB[] = [[39, 140, 230], [20, 184, 166], [139, 92, 246], [245, 158, 11], [236, 72, 153], [148, 163, 184]];

const moneyFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
const money = (v: number) => moneyFmt.format(v);
const int = (v: number) => Math.round(v).toLocaleString("pt-BR");
const dec = (v: number, d = 1) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const clean = (v: unknown) => String(v ?? "").replace(/[‐-―]/g, "-").replace(/[“”]/g, '"').trim();
const fullDate = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "novembro de 2026" quando o período é o mês inteiro; senão as duas datas. */
function periodLabel(since: string, until: string) {
  const [ys, ms, ds] = since.split("-").map(Number);
  const [yu, mu, du] = until.split("-").map(Number);
  const lastDay = new Date(Date.UTC(yu, mu, 0)).getUTCDate();
  if (ys === yu && ms === mu && ds === 1 && du === lastDay) return `${MONTHS[ms - 1]} de ${ys}`;
  return `${fullDate(since)} a ${fullDate(until)}`;
}

function bufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    const chunk = bytes.subarray(index, index + 0x8000);
    for (let offset = 0; offset < chunk.length; offset += 1) binary += String.fromCharCode(chunk[offset]);
  }
  return btoa(binary);
}

async function logoDataUrl(color: string) {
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
    context.globalCompositeOperation = "source-in";
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function loadTrafficReportAssets(): Promise<TrafficReportPdfAssets> {
  const [logoDark, logoLight, light, medium] = await Promise.all([
    logoDataUrl("#111417"),
    logoDataUrl("#ffffff"),
    fetch("/brand/tt-firs-neue-light.ttf"),
    fetch("/brand/tt-firs-neue-medium.ttf"),
  ]);
  if (!light.ok || !medium.ok) throw new Error("Não foi possível carregar a fonte da marca");
  return { logoDark, logoLight, lightFont: bufferToBase64(await light.arrayBuffer()), mediumFont: bufferToBase64(await medium.arrayBuffer()) };
}

export function createTrafficReportPdf(data: TrafficReportData, assets: TrafficReportPdfAssets) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  pdf.addFileToVFS("tt-firs-light.ttf", assets.lightFont);
  pdf.addFont("tt-firs-light.ttf", "TTFirsNeue", "normal");
  pdf.addFileToVFS("tt-firs-medium.ttf", assets.mediumFont);
  pdf.addFont("tt-firs-medium.ttf", "TTFirsNeue", "bold");
  const m = data.metrics;

  const set = (c: RGB, size: number, style: "normal" | "bold" = "normal") => { pdf.setTextColor(...c); pdf.setFont("TTFirsNeue", style); pdf.setFontSize(size); };
  const wrap = (t: unknown, w: number) => pdf.splitTextToSize(clean(t), w) as string[];
  const fill = (c: RGB) => pdf.setFillColor(...c);
  const stroke = (c: RGB) => pdf.setDrawColor(...c);
  /** Polígono preenchido a partir de pontos absolutos. */
  const polygon = (pts: [number, number][], c: RGB) => {
    fill(c);
    const deltas = pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]);
    pdf.lines(deltas, pts[0][0], pts[0][1], [1, 1], "F", true);
  };
  const sectionTitle = (y: number, title: string, hint: string) => {
    set(INK, 14, "bold"); pdf.text(title, M, y);
    set(MUTED, 8.4); pdf.text(hint, M, y + 5.6);
  };

  // ---------- Topo ----------
  const heroH = 84;
  fill(INK); pdf.rect(0, 0, W, heroH, "F");
  pdf.addImage(assets.logoLight, "PNG", M, 15, 32, 6.98);
  set(SOFT, 7.2, "bold"); pdf.text("RELATÓRIO DE TRÁFEGO PAGO", W - M, 19.6, { align: "right" });
  set(WHITE, 28, "bold");
  const title = wrap(data.clientName, CW).slice(0, 2);
  pdf.text(title, M, 42);
  const ty = 42 + (title.length - 1) * 10.8;
  set(SOFT, 10.5);
  pdf.text(`Resultados de ${periodLabel(data.since, data.until)}`, M, ty + 9);

  // ---------- Cartões ----------
  const cards = [
    { label: "Investimento", value: money(m.spend), note: "aplicado nos anúncios", dark: true },
    { label: "Leads", value: int(m.leads), note: "pessoas que pediram contato", dark: false },
    { label: "Custo por lead", value: m.leads ? money(m.cpl) : "-", note: "quanto custou cada contato", dark: false },
  ];
  const gap = 5;
  const cw3 = (CW - gap * 2) / 3;
  const ch = 44;
  const cy = heroH - 22;
  cards.forEach((c, i) => {
    const x = M + i * (cw3 + gap);
    fill(c.dark ? [28, 31, 35] : WHITE);
    stroke(c.dark ? WHITE : LINE);
    pdf.setLineWidth(c.dark ? 0.5 : 0.35);
    pdf.roundedRect(x, cy, cw3, ch, 4, 4, "FD");
    set(c.dark ? SOFT : MUTED, 8, "bold"); pdf.text(c.label.toUpperCase(), x + 6, cy + 10);
    const size = c.value.length > 12 ? 17 : c.value.length > 9 ? 20 : 24;
    set(c.dark ? WHITE : INK, size, "bold"); pdf.text(c.value, x + 6, cy + 26);
    set(c.dark ? SOFT : MUTED, 7.8); pdf.text(c.note, x + 6, cy + 35);
  });
  let y = cy + ch + 16;

  // ---------- Rosca: divisão da verba ----------
  sectionTitle(y, "Para onde foi o investimento", "Quanto da verba cada campanha recebeu");
  y += 14;
  const sorted = [...data.campaigns].filter((c) => c.spend > 0).sort((a, b) => b.spend - a.spend);
  const maxSlices = 5;
  const slices = sorted.length > maxSlices + 1
    ? [...sorted.slice(0, maxSlices).map((c) => ({ name: c.name, spend: c.spend, leads: c.leads })), { name: `Outras ${sorted.length - maxSlices} campanhas`, spend: sorted.slice(maxSlices).reduce((s, c) => s + c.spend, 0), leads: sorted.slice(maxSlices).reduce((s, c) => s + c.leads, 0) }]
    : sorted.map((c) => ({ name: c.name, spend: c.spend, leads: c.leads }));
  const total = slices.reduce((s, c) => s + c.spend, 0) || 1;
  const sliceColor = (i: number, name: string) => (name.startsWith("Outras ") && i === slices.length - 1 ? SLICES[5] : SLICES[i % 5]);
  const R = 28;
  const r = 17.5;
  const cx = M + R + 2;
  const cyd = y + R + 2;
  let angle = -Math.PI / 2;
  slices.forEach((s, i) => {
    const span = (s.spend / total) * Math.PI * 2;
    const steps = Math.max(2, Math.ceil(span / 0.05));
    const outer: [number, number][] = [];
    const inner: [number, number][] = [];
    for (let k = 0; k <= steps; k += 1) {
      const a = angle + (span * k) / steps;
      outer.push([cx + R * Math.cos(a), cyd + R * Math.sin(a)]);
      inner.push([cx + r * Math.cos(a), cyd + r * Math.sin(a)]);
    }
    polygon([...outer, ...inner.reverse()], sliceColor(i, s.name));
    angle += span;
  });
  if (slices.length > 1) {
    stroke(WHITE); pdf.setLineWidth(0.9);
    let a = -Math.PI / 2;
    slices.forEach((s) => {
      pdf.line(cx + (r - 0.5) * Math.cos(a), cyd + (r - 0.5) * Math.sin(a), cx + (R + 0.5) * Math.cos(a), cyd + (R + 0.5) * Math.sin(a));
      a += (s.spend / total) * Math.PI * 2;
    });
    pdf.setLineWidth(0.25);
  }
  set(MUTED, 7.4); pdf.text("total investido", cx, cyd - 3, { align: "center" });
  set(INK, m.spend >= 100000 ? 10 : 11.5, "bold"); pdf.text(money(m.spend).replace(/,\d{2}$/, ""), cx, cyd + 3.4, { align: "center" });

  const lx = M + R * 2 + 16;
  const lw = W - M - lx;
  const rowH = Math.min(12.5, (R * 2 + 4) / Math.max(slices.length, 1));
  let ly = cyd - (slices.length * rowH) / 2 + rowH / 2;
  slices.forEach((s, i) => {
    fill(sliceColor(i, s.name)); pdf.roundedRect(lx, ly - 3.4, 3.4, 3.4, 0.8, 0.8, "F");
    set(INK, 9, "bold"); pdf.text(wrap(s.name, lw - 34)[0] ?? "", lx + 6, ly - 0.6);
    set(MUTED, 7.4); pdf.text(`${int(s.leads)} lead${s.leads === 1 ? "" : "s"}${s.leads ? ` · ${money(s.spend / s.leads)} por lead` : ""}`, lx + 6, ly + 3.4);
    set(INK, 9, "bold"); pdf.text(`${dec((s.spend / total) * 100, 0)}%`, W - M, ly - 0.6, { align: "right" });
    set(MUTED, 7.4); pdf.text(money(s.spend), W - M, ly + 3.4, { align: "right" });
    if (i < slices.length - 1) { stroke(LINE); pdf.setLineWidth(0.2); pdf.line(lx, ly + rowH / 2 + 0.4, W - M, ly + rowH / 2 + 0.4); }
    ly += rowH;
  });
  y = cyd + R + 15;

  // ---------- Funil ----------
  sectionTitle(y, "Do anúncio ao contato", "Quantas pessoas avançaram em cada etapa");
  y += 15;
  const steps = [
    { label: "Pessoas alcançadas", value: m.reach, note: "viram o anúncio" },
    { label: "Cliques", value: m.clicks, note: m.reach ? `${dec((m.clicks / m.reach) * 100)}% das pessoas clicaram` : "" },
    { label: "Leads", value: m.leads, note: m.clicks ? `${dec((m.leads / m.clicks) * 100)}% dos cliques viraram contato` : "" },
  ];
  const fw = 112;
  const fx = M;
  const sh = 15;
  const gapF = 2.2;
  const widths = [fw, fw * 0.74, fw * 0.5, fw * 0.36];
  const tones: RGB[] = [[214, 219, 224], [120, 129, 138], [12, 14, 16]];
  steps.forEach((s, i) => {
    const top = widths[i];
    const bot = widths[i + 1];
    const yy = y + i * (sh + gapF);
    const cxF = fx + fw / 2;
    polygon([[cxF - top / 2, yy], [cxF + top / 2, yy], [cxF + bot / 2, yy + sh], [cxF - bot / 2, yy + sh]], tones[i]);
    const dark = i > 0;
    set(dark ? WHITE : INK, 13, "bold"); pdf.text(int(s.value), cxF, yy + sh / 2 + 1.6, { align: "center" });
    const tx = fx + fw + 10;
    stroke(LINE); pdf.setLineWidth(0.3); pdf.line(cxF + (top + bot) / 4 + 2, yy + sh / 2, tx - 3, yy + sh / 2);
    set(INK, 9.4, "bold"); pdf.text(s.label, tx, yy + sh / 2 - 0.8);
    set(MUTED, 8); pdf.text(wrap(s.note, W - M - tx)[0] ?? "", tx, yy + sh / 2 + 4);
  });

  // ---------- Rodapé ----------
  stroke(LINE); pdf.setLineWidth(0.25); pdf.line(M, 284, W - M, 284);
  set(SOFT, 6.8);
  pdf.text(`GENESY · ${data.accountName ? `${clean(data.accountName)} · ` : ""}${fullDate(data.since)} a ${fullDate(data.until)}`, M, 289);
  pdf.text(`Gerado em ${new Date(data.generatedAt).toLocaleDateString("pt-BR")}`, W - M, 289, { align: "right" });
  return pdf;
}

export async function saveTrafficReportPdf(data: TrafficReportData, fileHandle: TrafficReportFileHandle) {
  const blob = await createTrafficReportPdfBlob(data);
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
}

export async function createTrafficReportPdfBlob(data: TrafficReportData) {
  const assets = await loadTrafficReportAssets();
  const pdf = createTrafficReportPdf(data, assets);
  return pdf.output("blob");
}
