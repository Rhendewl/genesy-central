/**
 * PDF do alinhamento comercial: um guia curto para o time do cliente, não um
 * resumo da apresentação. Página 1: as três regras e onde o time está hoje
 * (números da Análise Comercial). Página 2: o que fazer com cada lead
 * (cadência), como abrir a ligação e como vamos medir. Uma fonte só, no rodapé.
 * Usa os textos editados na apresentação (cadência, roteiro, metas e falas).
 */
import type { jsPDF as JsPDF } from "jspdf";
import { alinhamento, fmtNum, preencher, tokens, tokensAlinhamento, diagnosticar } from "./calc";
import { carregarAssets, type PdfEntrada } from "./pdf";
import { SLIDES_ALINHAMENTO } from "./slides-alinhamento";

type RGB = [number, number, number];
const BG: RGB = [5, 6, 7];
const CARD: RGB = [14, 17, 20];
const LINE: RGB = [36, 41, 45];
const INK: RGB = [243, 245, 246];
const SOFT: RGB = [176, 184, 193];
const STEEL: RGB = [124, 135, 142];
const SILVER: RGB = [201, 206, 212];
const OK: RGB = [34, 208, 125];
const WARN: RGB = [255, 176, 32];
const CRIT: RGB = [255, 77, 79];

const W = 210;
const H = 297;
const M = 18;
const CW = W - M * 2;

/** Textos padrão dos slides do alinhamento (data-e → data-def). */
let PADRAO: Record<string, string> | null = null;
function textosPadrao() {
  if (PADRAO) return PADRAO;
  const des = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  PADRAO = {};
  for (const s of SLIDES_ALINHAMENTO) {
    for (const m of Array.from(s.html.matchAll(/data-e="([^"]+)" data-def="([^"]*)"/g))) PADRAO[m[1]] = des(m[2]);
  }
  return PADRAO;
}

function nomeArquivo(cliente: string) {
  const limpo = (cliente || "cliente").replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 60);
  return `Genesy - Guia de atendimento - ${limpo}.pdf`;
}

/** Cor do número em relação à meta (100% = meta). */
const corMeta = (pct: number | null, meta: number): RGB => (pct === null ? STEEL : pct >= meta ? OK : pct >= meta / 2 ? WARN : CRIT);

export function montarPdfAlinhamento(JsPdf: typeof JsPDF, e: PdfEntrada, a: Awaited<ReturnType<typeof carregarAssets>>): JsPDF {
  const doc = new JsPdf({ unit: "mm", format: "a4", orientation: "portrait" });
  doc.addFileToVFS("firs-light.ttf", a.light);
  doc.addFont("firs-light.ttf", "Firs", "normal");
  doc.addFileToVFS("firs-medium.ttf", a.medium);
  doc.addFont("firs-medium.ttf", "Firs", "bold");

  const vals = { ...tokens(e.dados, diagnosticar(e.diag, e.premissas)), ...tokensAlinhamento(e.diag) };
  const padrao = textosPadrao();
  const t = (key: string) => preencher(e.edicoes.textos[key]?.t ?? padrao[key] ?? "", vals).replace(/\s*\n\s*/g, " ").trim();
  const editado = (key: string) => !!e.edicoes.textos[key]?.t && e.edicoes.textos[key]?.t !== padrao[key];
  const cliente = e.dados.cliente || "Cliente";
  const al = alinhamento(e.diag);
  let pagina = 0;

  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const draw = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);
  const font = (size: number, cor: RGB, peso: "normal" | "bold" = "normal") => {
    doc.setFont("Firs", peso);
    doc.setFontSize(size);
    doc.setTextColor(cor[0], cor[1], cor[2]);
  };
  const texto = (s: string, x: number, y: number, size: number, cor: RGB, peso: "normal" | "bold" = "normal", maxW = CW, lh = 1.35) => {
    font(size, cor, peso);
    const linhas = doc.splitTextToSize(s, maxW) as string[];
    doc.text(linhas, x, y, { baseline: "top", lineHeightFactor: lh });
    return y + linhas.length * size * 0.3528 * lh;
  };
  const altura = (s: string, size: number, maxW: number, lh = 1.35, peso: "normal" | "bold" = "normal") => {
    font(size, INK, peso);
    return (doc.splitTextToSize(s, maxW) as string[]).length * size * 0.3528 * lh;
  };
  const eyebrow = (s: string, x: number, y: number, cor: RGB = STEEL) => {
    font(7.5, cor, "bold");
    doc.text(s.toUpperCase(), x, y, { baseline: "top", charSpace: 0.55 });
  };
  const larguraEyebrow = (s: string) => {
    font(7.5, STEEL, "bold");
    return doc.getTextWidth(s.toUpperCase()) + Math.max(0, s.length - 1) * 0.55;
  };
  const card = (x: number, y: number, w: number, h: number, borda: RGB = LINE, fundo: RGB = CARD) => {
    fill(fundo);
    draw(borda);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, w, h, 3.2, 3.2, "FD");
  };
  const barra = (x: number, y: number, w: number, pct: number, cor: RGB) => {
    fill([30, 34, 38]);
    doc.roundedRect(x, y, w, 1.8, 0.9, 0.9, "F");
    if (pct > 0) {
      fill(cor);
      doc.roundedRect(x, y, Math.max(1.8, (w * Math.min(100, pct)) / 100), 1.8, 0.9, 0.9, "F");
    }
  };
  const bolinha = (n: string, cx: number, cy: number, cor: RGB, r = 4.2) => {
    fill(cor);
    doc.circle(cx, cy, r, "F");
    font(10, BG, "bold");
    doc.text(n, cx - doc.getTextWidth(n) / 2, cy - 1.75, { baseline: "top" });
  };
  const secao = (titulo: string, y: number) => {
    eyebrow(titulo, M, y);
    return y + 7;
  };
  const novaPagina = () => {
    if (pagina > 0) doc.addPage();
    pagina += 1;
    fill(BG);
    doc.rect(0, 0, W, H, "F");
    doc.addImage(a.logo, "PNG", M, 14, 27, 5.9);
    const rot = "Guia de atendimento";
    eyebrow(rot, W - M - larguraEyebrow(rot), 15.6);
    draw(LINE);
    doc.setLineWidth(0.2);
    doc.line(M, H - 16, W - M, H - 16);
    font(7.5, STEEL);
    doc.text("genesycompany.com", M, H - 11, { baseline: "top" });
    const rod = `${cliente} · ${pagina}`;
    doc.text(rod, W - M - doc.getTextWidth(rod), H - 11, { baseline: "top" });
    return 32;
  };

  // ── Página 1: as regras e onde o time está ──────────────────────────────
  novaPagina();
  let y = 40;
  eyebrow(`Alinhamento comercial · ${vals.hoje}`, M, y);
  y = texto("Guia de atendimento", M, y + 7, 28, INK, "normal", CW, 1.05);
  y = texto(cliente, M, y, 28, SILVER, "normal", CW, 1.05);
  y = texto("O que combinamos na reunião e o que cada pessoa do time faz a partir de hoje.", M, y + 4, 10.5, SOFT, "normal", CW * 0.8);

  // As três regras
  y += 8;
  const regras: [string, string][] = [
    ["Ligue em até 5 minutos.", "O lead acabou de se cadastrar e ainda está com o anúncio na mão. Depois disso, ele esfria e conversa com quem chegou antes."],
    ["Ligação primeiro, mensagem depois.", "Mensagem não substitui a ligação: ela serve para avisar quem você é quando o lead não atende e para seguir a conversa."],
    ["Registre cada tentativa no CRM.", "Com o motivo de perda anotado, dá para ajustar a campanha e trazer leads melhores."],
  ];
  const hRegras = 11 + regras.reduce((s, [, d]) => s + 6.5 + altura(d, 9, CW - 30) + 4.5, 0);
  card(M, y, CW, hRegras, [22, 92, 60], [10, 22, 17]);
  eyebrow("As três regras", M + 8, y + 7, OK);
  let yr = y + 15;
  regras.forEach(([titulo, desc], i) => {
    bolinha(String(i + 1), M + 12.2, yr + 3.2, OK);
    texto(titulo, M + 21, yr, 12.5, INK, "bold", CW - 30, 1.2);
    yr = texto(desc, M + 21, yr + 6.5, 9, SOFT, "normal", CW - 30) + 4.5;
  });
  y += hRegras + 9;

  // Onde estamos hoje
  y = secao("Onde o time está hoje", y);
  const lig = al.contato?.lig ?? null;
  const r5 = al.tempo?.r5 ?? null;
  const cards: { v: string; k: string; meta?: string; pct?: number | null; cor: RGB }[] = [
    { v: al.corretores === null ? "—" : String(al.corretores), k: "pessoas do time responderam o diagnóstico", cor: INK },
    { v: al.qualidade === null ? "—" : `${fmtNum(al.qualidade, 1)}/10`, k: "nota que o time dá para a qualidade dos leads", cor: INK },
    { v: r5 === null ? "—" : `${r5}%`, k: "fazem o primeiro contato em até 5 minutos", meta: "Meta: 100%", pct: r5, cor: corMeta(r5, 100) },
    { v: lig === null ? "—" : `${lig}%`, k: "começam a conversa por ligação", meta: "Meta: 80%", pct: lig, cor: corMeta(lig, 80) },
  ];
  const gap = 4;
  const wc = (CW - gap * 3) / 4;
  const hc = 40;
  cards.forEach((c, i) => {
    const x = M + i * (wc + gap);
    card(x, y, wc, hc);
    texto(c.v, x + 5, y + 6, 20, c.cor, "normal", wc - 10, 1);
    texto(c.k, x + 5, y + 16.5, 7.5, SOFT, "normal", wc - 10, 1.3);
    if (c.meta) {
      barra(x + 5, y + hc - 9.5, wc - 10, c.pct ?? 0, c.cor);
      font(7, STEEL, "bold");
      doc.text(c.meta, x + 5, y + hc - 6.5, { baseline: "top" });
    }
  });
  y += hc + 6;

  if (al.tempo) {
    const depois = 100 - al.tempo.r5;
    y = texto(
      `Hoje, ${depois}% dos leads esperam mais de 5 minutos pelo primeiro contato${al.tempo.rmais ? `, e ${al.tempo.rmais}% esperam mais de 2 horas` : ""}.`,
      M,
      y,
      10,
      INK,
      "normal",
      CW,
    );
    y += 4;
  }

  // Falas do time (só as reais, editadas na apresentação)
  const falas = ["ald.f1", "ald.f2", "ald.f3"].filter(editado).map(t);
  if (falas.length && y < H - 50) {
    y += 3;
    y = secao("O que o time disse", y);
    // Um cartão só, uma fala por linha, para caber junto com os números.
    const cabem = falas.filter((_, i) => y + 8 + falas.slice(0, i + 1).reduce((s, f) => s + altura(f, 9.5, CW - 16) + 3, 0) < H - 22);
    const hF = 6 + cabem.reduce((s, f) => s + altura(f, 9.5, CW - 16) + 3, 0);
    card(M, y, CW, hF);
    let yf = y + 4.5;
    cabem.forEach((f) => {
      fill(STEEL);
      doc.rect(M + 6, yf + 0.4, 0.8, altura(f, 9.5, CW - 16) - 0.8, "F");
      yf = texto(f, M + 10, yf, 9.5, INK, "normal", CW - 16) + 3;
    });
    y += hF;
  }

  // ── Página 2: o que fazer ───────────────────────────────────────────────
  y = novaPagina() + 6;
  y = texto("O que fazer com cada lead", M, y, 20, INK, "normal", CW, 1.1) + 7;

  // Cadência
  const passos = [1, 2, 3, 4].map((n) => [t(`alk.t${n}`), t(`alk.s${n}`)] as const);
  const hPasso = (s: string) => Math.max(10, altura(s, 9.5, CW - 62) + 5);
  const hCad = passos.reduce((s, [, d]) => s + hPasso(d), 0) + 10;
  card(M, y, CW, hCad);
  let yp = y + 6;
  passos.forEach(([quando, oque], i) => {
    bolinha(String(i + 1), M + 10, yp + 3, i === 0 ? OK : SILVER, 3.8);
    texto(quando, M + 18, yp + 0.6, 10.5, INK, "bold", 36, 1.2);
    texto(oque, M + 56, yp + 0.6, 9.5, SOFT, "normal", CW - 62);
    if (i < passos.length - 1) {
      draw(LINE);
      doc.setLineWidth(0.2);
      doc.line(M + 18, yp + hPasso(oque) - 2.5, M + CW - 6, yp + hPasso(oque) - 2.5);
    }
    yp += hPasso(oque);
  });
  y += hCad + 4;
  y = texto(t("alk.f"), M, y, 9, STEEL, "normal", CW) + 10;

  // Abertura da ligação
  y = secao("Abertura da ligação: os primeiros 30 segundos", y);
  const roteiro: [string, string][] = [
    ["Apresente-se", t("als.c1")],
    ["Qualifique", t("als.c2")],
    ["Marque a visita", t("als.c3")],
  ];
  const hRot = roteiro.reduce((s, [, f]) => s + altura(`“${f}”`, 9.5, CW - 52) + 7, 0) + 6;
  card(M, y, CW, hRot);
  let yo = y + 5;
  roteiro.forEach(([rot, fala], i) => {
    texto(`${i + 1}. ${rot}`, M + 6, yo, 9.5, OK, "bold", 38);
    yo = texto(`“${fala}”`, M + 46, yo, 9.5, INK, "normal", CW - 52) + 7;
  });
  y += hRot + 10;

  // Como vamos medir
  y = secao("Como vamos medir (comparamos em 30 dias)", y);
  const linhas: [string, string][] = [
    [t("alm.1"), r5 === null ? "—" : `${r5}%`],
    [t("alm.2"), lig === null ? "—" : `${lig}%`],
    [t("alm.3"), al.corretores === null ? "—" : `${al.corretores} responderam`],
  ];
  const wHoje = 34;
  const hLinha = (s: string) => Math.max(11, altura(s, 9.5, CW - wHoje - 14) + 6);
  const hMed = 9 + linhas.reduce((s, [l]) => s + hLinha(l), 0);
  card(M, y, CW, hMed);
  font(7, STEEL, "bold");
  doc.text("META", M + 6, y + 4, { baseline: "top", charSpace: 0.4 });
  doc.text("HOJE", M + CW - 6 - doc.getTextWidth("HOJE") - 1.2, y + 4, { baseline: "top", charSpace: 0.4 });
  let ym = y + 9;
  linhas.forEach(([l, hoje]) => {
    draw(LINE);
    doc.setLineWidth(0.2);
    doc.line(M + 6, ym, M + CW - 6, ym);
    texto(l, M + 6, ym + 3, 9.5, INK, "normal", CW - wHoje - 14);
    font(11, SILVER, "bold");
    doc.text(hoje, M + CW - 6 - doc.getTextWidth(hoje), ym + 3, { baseline: "top" });
    ym += hLinha(l);
  });
  y += hMed + 8;

  if (y < H - 30) {
    texto(
      "Por que funciona: ligar em até 5 minutos dá 21 vezes mais chance de qualificar o lead do que ligar em 30 minutos (Lead Response Management Study, MIT e InsideSales).",
      M,
      y,
      8,
      STEEL,
      "normal",
      CW,
    );
  }
  return doc;
}

export async function baixarPdfAlinhamento(e: PdfEntrada) {
  const [{ jsPDF }, assets] = await Promise.all([import("jspdf"), carregarAssets()]);
  const doc = montarPdfAlinhamento(jsPDF, e, assets);
  doc.save(nomeArquivo(e.dados.cliente));
}
