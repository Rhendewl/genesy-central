// ─────────────────────────────────────────────────────────────────────────────
// Inteligência Imobiliária — resumo em PDF (A4, 4 páginas).
//
// Página 1: as quatro respostas em uma página. Páginas 2 a 4: onde vende (mapa
// e ranking), o que vende e quem compra, como vender (ganchos, criativos e
// abordagem). Gerado no navegador com jsPDF e a fonte da marca.
// ─────────────────────────────────────────────────────────────────────────────

import { jsPDF } from "jspdf";
import { temperaturaBairros, type PacoteInteligencia } from "./agregacao";
import { chaveLugar } from "./campos-venda";
import { GANCHO_POR_ID, type CriativoResumo } from "./criativos";
import { BAIRROS_JP, CABEDELO_PATH, MAPA_H, MAPA_W, PONTOS_CABEDELO } from "./mapa-jp";
import { PERFIS, PORQUE_TIPOLOGIA, ROTULO_PARTICIPACAO } from "./perfis";
import { ganchoVencedor, type PilarId, type RespostaPilar } from "./respostas";

type RGB = [number, number, number];
const W = 210, H = 297, M = 14, CW = W - M * 2;
const INK: RGB = [17, 20, 23];
const SUB: RGB = [55, 65, 75];
const MUTED: RGB = [110, 118, 126];
const LINE: RGB = [226, 230, 234];
const SURFACE: RGB = [246, 248, 250];
const PILAR: Record<PilarId, RGB> = { onde: [220, 38, 38], oque: [29, 143, 224], quem: [77, 124, 15], como: [217, 119, 6] };
const PILAR_FUNDO: Record<PilarId, RGB> = { onde: [254, 242, 242], oque: [239, 248, 255], quem: [247, 254, 231], como: [255, 251, 235] };
const ESCALA: RGB[] = [[37, 99, 235], [6, 182, 212], [250, 204, 21], [249, 115, 22], [220, 38, 38]];

const limpo = (v: unknown) => String(v ?? "").replace(/[  ]/g, " ").trim();
const brl = (v: number | null | undefined) => (v == null ? "—" : limpo(v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 })));
const pct = (v: number | null | undefined, sinal = false) => (v == null ? "—" : `${sinal && v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);

function calor(t: number): RGB {
  const x = Math.max(0, Math.min(100, t)) / 25, i = Math.min(3, Math.floor(x)), f = x - i;
  return ESCALA[i].map((v, j) => Math.round(v + (ESCALA[i + 1][j] - v) * f)) as RGB;
}
const hex = (c: RGB) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

function paraBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)));
  return btoa(s);
}

async function svgParaPng(svg: string, largura: number, altura: number): Promise<string> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível desenhar o mapa");
    ctx.drawImage(img, 0, 0, largura, altura);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function carregarAssets() {
  const [logoSvg, leve, media] = await Promise.all([fetch("/brand/genesy-all-preto.svg"), fetch("/brand/tt-firs-neue-light.ttf"), fetch("/brand/tt-firs-neue-medium.ttf")]);
  if (!logoSvg.ok || !leve.ok || !media.ok) throw new Error("Não foi possível carregar a marca para o PDF");
  return {
    logo: await svgParaPng(await logoSvg.text(), 1370, 299),
    leve: paraBase64(await leve.arrayBuffer()),
    media: paraBase64(await media.arrayBuffer()),
  };
}

/** Mapa de temperatura, com cores fixas (sem variáveis de tema), para o PDF. */
function svgDoMapa(temp: Map<string, number>, rotulos: Set<string>) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const bairros = BAIRROS_JP.map((b) => {
    const t = temp.get(b.id);
    return `<path d="${b.d}" fill="${t == null ? "#eef1f4" : hex(calor(t))}" stroke="#ffffff" stroke-width="1.1"/>`;
  }).join("");
  const pontos = PONTOS_CABEDELO.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="7" fill="#64748b" stroke="#fff" stroke-width="2"/><text x="${p.id === "jacare" ? p.x - 48 : p.x + 11}" y="${p.y + 4}" font-size="13" font-family="Arial" font-weight="700" fill="#111417" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(p.nome)}</text>`).join("");
  const nomes = BAIRROS_JP.filter((b) => rotulos.has(b.id)).map((b) => `<text x="${b.lx}" y="${b.ly + 4}" text-anchor="middle" font-size="12" font-family="Arial" font-weight="700" fill="#111417" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(b.nome)}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAPA_W} ${MAPA_H}" width="${MAPA_W * 2}" height="${MAPA_H * 2}"><rect width="100%" height="100%" fill="#f6f9fc"/><path d="${CABEDELO_PATH}" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="1"/>${bairros}${pontos}${nomes}<text x="405" y="70" text-anchor="middle" font-size="14" font-family="Arial" font-weight="700" letter-spacing="3" fill="#94a3b8">CABEDELO</text><text x="190" y="640" text-anchor="middle" font-size="14" font-family="Arial" font-weight="700" letter-spacing="3" fill="#94a3b8">JOÃO PESSOA</text></svg>`;
}

export async function salvarResumoPdf(d: PacoteInteligencia, respostas: Record<PilarId, RespostaPilar>) {
  const assets = await carregarAssets();
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  pdf.addFileToVFS("tt-firs-light.ttf", assets.leve);
  pdf.addFont("tt-firs-light.ttf", "Firs", "normal");
  pdf.addFileToVFS("tt-firs-medium.ttf", assets.media);
  pdf.addFont("tt-firs-medium.ttf", "Firs", "bold");

  const data = new Date(d.atualizadoEm);
  const dataTexto = data.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Fortaleza" });
  let pagina = 1;

  const fonte = (size: number, bold = false, cor: RGB = INK) => { pdf.setFont("Firs", bold ? "bold" : "normal"); pdf.setFontSize(size); pdf.setTextColor(...cor); };
  /** Escreve com quebra de linha e devolve o y logo abaixo. */
  const texto = (t: string, x: number, y: number, largura: number, size: number, bold = false, cor: RGB = INK, entre = 1.32) => {
    fonte(size, bold, cor);
    const linhas = pdf.splitTextToSize(limpo(t), largura) as string[];
    const passo = size * 0.3528 * entre;
    linhas.forEach((l, i) => pdf.text(l, x, y + i * passo, { baseline: "top" }));
    return y + linhas.length * passo;
  };
  const alturaTexto = (t: string, largura: number, size: number, bold = false, entre = 1.32) => {
    fonte(size, bold);
    return (pdf.splitTextToSize(limpo(t), largura) as string[]).length * size * 0.3528 * entre;
  };
  const cabecalho = (titulo: string) => {
    pdf.addImage(assets.logo, "PNG", M, 11, 27, 5.9);
    texto("Inteligência Imobiliária", W - M - 70, 10.6, 70, 8, true, INK);
    fonte(7.5, false, MUTED);
    pdf.text(limpo(`João Pessoa e Cabedelo · ${dataTexto}`), W - M, 15.6, { align: "right", baseline: "top" });
    pdf.setDrawColor(...LINE); pdf.setLineWidth(0.3); pdf.line(M, 22, W - M, 22);
    return titulo ? texto(titulo, M, 27, CW, 17, true) + 2 : 27;
  };
  const rodape = () => {
    fonte(7, false, MUTED);
    pdf.text("Fontes: FipeZAP, Índice Creci 360°, IVV Paraíba, imprensa local, VGV e anúncios dos clientes Genesy.", M, H - 9, { baseline: "top" });
    pdf.text(String(pagina), W - M, H - 9, { align: "right", baseline: "top" });
  };
  const novaPagina = () => { rodape(); pdf.addPage(); pagina += 1; };
  const selo = (pilar: PilarId, rotulo: string, x: number, y: number) => {
    fonte(7.5, true, PILAR[pilar]);
    const w = pdf.getTextWidth(rotulo) + 6;
    pdf.setFillColor(...PILAR_FUNDO[pilar]); pdf.roundedRect(x, y, w, 5.6, 2.8, 2.8, "F");
    pdf.text(rotulo, x + 3, y + 1.2, { baseline: "top" });
    return w;
  };
  const barra = (x: number, y: number, largura: number, fracao: number, cor: RGB, h = 2.6) => {
    pdf.setFillColor(...SURFACE); pdf.roundedRect(x, y, largura, h, h / 2, h / 2, "F");
    const w = Math.max(h, largura * Math.max(0, Math.min(1, fracao)));
    // gradiente em degraus: do tom claro ao cheio
    const passos = 12;
    for (let i = 0; i < passos; i += 1) {
      const f = 0.35 + (0.65 * i) / (passos - 1);
      pdf.setFillColor(...(cor.map((c) => Math.round(255 - (255 - c) * f)) as RGB));
      pdf.rect(x + (w * i) / passos, y, w / passos + 0.2, h, "F");
    }
  };
  const secao = (pilar: PilarId, numero: string, titulo: string, y: number) => {
    pdf.setFillColor(...PILAR[pilar]); pdf.rect(M, y, 1.4, 6.4, "F");
    fonte(8, true, PILAR[pilar]); pdf.text(numero, M + 4, y + 0.4, { baseline: "top" });
    return texto(titulo, M + 12, y - 0.6, CW - 12, 13, true) + 2;
  };
  const bullets = (itens: string[], x: number, y: number, largura: number, size = 9, cor: RGB = SUB) => {
    for (const item of itens) {
      pdf.setFillColor(...MUTED); pdf.circle(x + 1, y + 1.7, 0.6, "F");
      y = texto(item, x + 4, y, largura - 4, size, false, cor) + 1.6;
    }
    return y;
  };

  // ── Página 1: as quatro respostas ───────────────────────────────────────────
  let y = cabecalho("");
  y = texto("Onde vende, o que vende, quem compra e como vender", M, y, CW, 19, true) + 2;
  y = texto("A leitura mais recente do mercado de João Pessoa e Cabedelo, das vendas registradas pelos clientes e dos anúncios da Genesy, em quatro respostas diretas.", M, y, CW, 9.5, false, SUB) + 6;

  const pilares: Array<[PilarId, string]> = [["onde", "01"], ["oque", "02"], ["quem", "03"], ["como", "04"]];
  for (const [id, numero] of pilares) {
    const r = respostas[id];
    const larguraNumero = (CW - 8 - 6) / 3;
    const hFrase = alturaTexto(r.frase, CW - 10, 11.5, true);
    const hNumeros = r.numeros.length ? Math.max(...r.numeros.map((n) => alturaTexto(n.rotulo, larguraNumero - 6, 7.5))) + 11 : 0;
    const hAcao = alturaTexto(`O que fazer: ${r.acao}`, CW - 10, 9);
    const altura = 9 + hFrase + 3 + hNumeros + (hNumeros ? 3 : 0) + hAcao + 5;
    pdf.setFillColor(255, 255, 255); pdf.setDrawColor(...LINE); pdf.setLineWidth(0.3); pdf.roundedRect(M, y, CW, altura, 3, 3, "FD");
    pdf.setFillColor(...PILAR[id]); pdf.rect(M, y + 3, 1.4, altura - 6, "F");
    selo(id, `${numero} · ${r.pergunta.toUpperCase()}`, M + 5, y + 4);
    let yy = texto(r.frase, M + 5, y + 11, CW - 10, 11.5, true) + 3;
    if (r.numeros.length) {
      r.numeros.forEach((n, i) => {
        const x = M + 5 + i * (larguraNumero + 3);
        pdf.setFillColor(...PILAR_FUNDO[id]); pdf.roundedRect(x, yy, larguraNumero, hNumeros, 2, 2, "F");
        texto(n.valor, x + 3, yy + 2.4, larguraNumero - 6, 13, true, PILAR[id]);
        texto(n.rotulo, x + 3, yy + 8.6, larguraNumero - 6, 7.5, false, SUB);
      });
      yy += hNumeros + 3;
    }
    fonte(9, true, PILAR[id]);
    const prefixo = "O que fazer: ";
    pdf.text(prefixo, M + 5, yy, { baseline: "top" });
    const wp = pdf.getTextWidth(prefixo);
    const linhasAcao = pdf.splitTextToSize(limpo(r.acao), CW - 10 - wp) as string[];
    fonte(9, false, SUB);
    pdf.text(linhasAcao[0] ?? "", M + 5 + wp, yy, { baseline: "top" });
    if (linhasAcao.length > 1) texto(linhasAcao.slice(1).join(" "), M + 5, yy + 9 * 0.3528 * 1.32, CW - 10, 9, false, SUB);
    y += altura + 4;
  }

  // ── Página 2: onde vende ────────────────────────────────────────────────────
  novaPagina();
  y = cabecalho("");
  y = secao("onde", "01", "Onde está vendendo", y);
  y = texto(respostas.onde.frase, M, y, CW, 10, false, SUB) + 4;

  const genesy = new Map(d.vgv.porBairro.map((b) => [chaveLugar(b.rotulo), b.vendas]));
  const temp = temperaturaBairros(d.mercado.bairros, genesy);
  const comDado = new Set(d.mercado.bairros.map((b) => b.chave));
  const mapa = await svgParaPng(svgDoMapa(temp, comDado), MAPA_W * 2, MAPA_H * 2);
  const mapaW = 78, mapaH = (mapaW * MAPA_H) / MAPA_W;
  pdf.setDrawColor(...LINE); pdf.roundedRect(M, y, mapaW, mapaH, 3, 3, "S");
  pdf.addImage(mapa, "PNG", M + 0.4, y + 0.4, mapaW - 0.8, mapaH - 0.8);
  // legenda
  const ly = y + mapaH + 3;
  for (let i = 0; i < 40; i += 1) { pdf.setFillColor(...calor((i / 39) * 100)); pdf.rect(M + (i * mapaW) / 40, ly, mapaW / 40 + 0.15, 2.6, "F"); }
  fonte(7.5, false, MUTED);
  pdf.text("Frio", M, ly + 4, { baseline: "top" });
  pdf.text("Quente", M + mapaW, ly + 4, { align: "right", baseline: "top" });
  texto("Temperatura de 0 a 100: valorização em 12 meses, volume de vendas e vendas dos clientes. Cinza: sem dado.", M, ly + 8.5, mapaW, 7, false, MUTED);

  // ranking
  const rx = M + mapaW + 8, rw = CW - mapaW - 8;
  let ry = texto("Ranking por temperatura", rx, y, rw, 10.5, true) + 2;
  const cols: Array<[string, number, "left" | "right"]> = [["Bairro", 0, "left"], ["Temp.", 0.52, "right"], ["m²", 0.7, "right"], ["12 meses", 0.86, "right"], ["Vendas", 1, "right"]];
  fonte(7.5, true, MUTED);
  cols.forEach(([c, f, a]) => pdf.text(c, rx + rw * f, ry, { align: a, baseline: "top" }));
  ry += 5;
  const ranking = d.mercado.bairros.filter((b) => temp.has(b.chave)).sort((a, b) => temp.get(b.chave)! - temp.get(a.chave)!).slice(0, 10);
  ranking.forEach((b, i) => {
    if (i % 2 === 0) { pdf.setFillColor(...SURFACE); pdf.rect(rx - 1.5, ry - 1.4, rw + 3, 7, "F"); }
    const t = temp.get(b.chave)!;
    pdf.setFillColor(...calor(t)); pdf.circle(rx + 1.4, ry + 2.1, 1.3, "F");
    fonte(8.5, i < 3, INK);
    pdf.text(limpo(b.nome), rx + 4.5, ry, { baseline: "top", maxWidth: rw * 0.42 });
    fonte(8.5, false, SUB);
    pdf.text(String(t), rx + rw * 0.52, ry, { align: "right", baseline: "top" });
    pdf.text(b.m2 != null ? brl(b.m2) : "—", rx + rw * 0.7, ry, { align: "right", baseline: "top" });
    pdf.text(pct(b.valorizacao, true), rx + rw * 0.86, ry, { align: "right", baseline: "top" });
    pdf.text(b.unidades != null ? String(b.unidades) : "—", rx + rw, ry, { align: "right", baseline: "top" });
    ry += 7;
  });
  ry += 3;
  ry = texto("O que os números mostram", rx, ry, rw, 10.5, true) + 2;
  ry = bullets(respostas.onde.pontos, rx, ry, rw, 8.5);
  ry += 2;
  pdf.setFillColor(...PILAR_FUNDO.onde);
  const hAcaoOnde = alturaTexto(respostas.onde.acao, rw - 8, 9) + 10;
  pdf.roundedRect(rx, ry, rw, hAcaoOnde, 2.5, 2.5, "F");
  texto("O QUE FAZER", rx + 4, ry + 3, rw - 8, 7.5, true, PILAR.onde);
  texto(respostas.onde.acao, rx + 4, ry + 7.5, rw - 8, 9, false, INK);

  // ── Página 3: o que vende e quem compra ─────────────────────────────────────
  novaPagina();
  y = cabecalho("");
  y = secao("oque", "02", "O que está vendendo", y);
  y = texto(respostas.oque.frase, M, y, CW, 10, false, SUB) + 4;
  const meia = (CW - 8) / 2;
  const participacoes = d.mercado.participacoes.slice().sort((a, b) => b.valor - a.valor);
  let yb = y;
  texto("Participação nas vendas", M, yb, meia, 10, true); yb += 6;
  for (const p of participacoes.slice(0, 6)) {
    const rot = p.metrica === "participacao_tipologia" ? (PORQUE_TIPOLOGIA[p.dimensao]?.rotulo ?? p.dimensao) : (ROTULO_PARTICIPACAO[`${p.metrica}:${p.dimensao}`] ?? p.dimensao);
    fonte(8.5, false, SUB); pdf.text(limpo(`${rot} · ${p.periodo}`), M, yb, { baseline: "top" });
    fonte(8.5, true, INK); pdf.text(pct(p.valor), M + meia, yb, { align: "right", baseline: "top" });
    barra(M, yb + 4.4, meia, p.valor / 100, PILAR.oque);
    yb += 10;
  }
  // histórico do m²
  const serie = d.mercado.joaoPessoa.historico;
  const hx = M + meia + 8;
  let yh = texto("Preço do m² anunciado em João Pessoa", hx, y, meia, 10, true) + 3;
  if (serie.length >= 2) {
    const gh = 40, x0 = hx + 12, x1 = hx + meia - 2, ytop = yh + 2, ybase = yh + gh;
    const vmin = Math.floor(Math.min(...serie.map((s) => s.valor)) / 1000) * 1000, vmax = Math.ceil(Math.max(...serie.map((s) => s.valor)) / 1000) * 1000;
    const mes = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
    const a = mes(serie[0].mes), b = mes(serie[serie.length - 1].mes);
    const X = (m: string) => x0 + ((mes(m) - a) / Math.max(1, b - a)) * (x1 - x0);
    const Y = (v: number) => ybase - ((v - vmin) / Math.max(1, vmax - vmin)) * (ybase - ytop);
    pdf.setDrawColor(...LINE); pdf.setLineWidth(0.2);
    [vmin, (vmin + vmax) / 2, vmax].forEach((v) => { pdf.line(x0, Y(v), x1, Y(v)); fonte(7, false, MUTED); pdf.text(`${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`, x0 - 2, Y(v) - 1.4, { align: "right", baseline: "top" }); });
    pdf.setDrawColor(...PILAR.oque); pdf.setLineWidth(0.8);
    for (let i = 1; i < serie.length; i += 1) pdf.line(X(serie[i - 1].mes), Y(serie[i - 1].valor), X(serie[i].mes), Y(serie[i].valor));
    serie.forEach((s, i) => {
      pdf.setFillColor(...PILAR.oque); pdf.circle(X(s.mes), Y(s.valor), 0.9, "F");
      if (i === 0 || i === serie.length - 1) { fonte(7, true, INK); pdf.text(brl(s.valor), X(s.mes), Y(s.valor) - 4, { align: i === 0 ? "left" : "right", baseline: "top" }); }
      fonte(7, false, MUTED); if (i === 0 || i === serie.length - 1) pdf.text(limpo(s.rotulo), X(s.mes), ybase + 1.5, { align: i === 0 ? "left" : "right", baseline: "top" });
    });
    yh = ybase + 7;
    const alta = (serie[serie.length - 1].valor / serie[0].valor - 1) * 100;
    yh = texto(`Alta de ${pct(alta)} desde ${serie[0].rotulo}.`, hx, yh, meia, 8.5, true, PILAR.oque) + 2;
  } else yh = texto("Ainda há poucos pontos no histórico.", hx, yh, meia, 8.5, false, MUTED) + 2;
  y = Math.max(yb, yh) + 2;
  y = bullets(respostas.oque.pontos.slice(0, 4), M, y, CW, 8.5);
  y += 1;
  pdf.setFillColor(...PILAR_FUNDO.oque);
  const hAcaoOque = alturaTexto(respostas.oque.acao, CW - 8, 9) + 10;
  pdf.roundedRect(M, y, CW, hAcaoOque, 2.5, 2.5, "F");
  texto("O QUE FAZER", M + 4, y + 3, CW - 8, 7.5, true, PILAR.oque);
  texto(respostas.oque.acao, M + 4, y + 7.5, CW - 8, 9, false, INK);
  y += hAcaoOque + 8;

  y = secao("quem", "03", "Quem está comprando", y);
  y = texto(respostas.quem.frase, M, y, CW, 10, false, SUB) + 4;
  const cw4 = (CW - 6) / 2;
  const alturasPerfis = PERFIS.map((p) => 12 + alturaTexto(p.quem, cw4 - 8, 8) + p.itens.slice(0, 3).reduce((s, it) => s + alturaTexto(`${it.k}: ${it.v}`, cw4 - 8, 8) + 1, 0) + 3);
  for (let i = 0; i < PERFIS.length; i += 2) {
    const h = Math.max(alturasPerfis[i], alturasPerfis[i + 1] ?? 0);
    [PERFIS[i], PERFIS[i + 1]].forEach((p, j) => {
      if (!p) return;
      const x = M + j * (cw4 + 6);
      pdf.setDrawColor(...LINE); pdf.setFillColor(255, 255, 255); pdf.roundedRect(x, y, cw4, h, 2.5, 2.5, "FD");
      pdf.setFillColor(...PILAR.quem); pdf.rect(x, y + 3, 1.2, h - 6, "F");
      let yy = texto(p.nome, x + 4, y + 3, cw4 - 8, 10, true);
      yy = texto(p.quem, x + 4, yy + 0.5, cw4 - 8, 8, false, MUTED) + 1.5;
      for (const it of p.itens.slice(0, 3)) yy = texto(`${it.k}: ${it.v}`, x + 4, yy, cw4 - 8, 8, false, SUB) + 1;
    });
    y += h + 3;
  }
  y += 1;
  bullets(respostas.quem.pontos.slice(0, 3), M, y, CW, 8.5);

  // ── Página 4: como vender ───────────────────────────────────────────────────
  novaPagina();
  y = cabecalho("");
  y = secao("como", "04", "Como vender", y);
  y = texto(respostas.como.frase, M, y, CW, 10, false, SUB) + 4;
  const form = d.criativos.formulario;
  const ganchos = form.porGancho.filter((g) => g.id !== "outro" && g.custo != null).slice(0, 6);
  let yg = texto("Custo por lead por gancho", M, y, meia, 10, true) + 3;
  if (ganchos.length) {
    const minG = Math.min(...ganchos.map((g) => g.custo ?? Infinity));
    for (const g of ganchos) {
      fonte(8.5, false, SUB); pdf.text(limpo(`${g.rotulo}${g.poucosDados ? " (poucos dados)" : ""}`), M, yg, { baseline: "top" });
      fonte(8.5, true, INK); pdf.text(`${brl(g.custo)} · ${g.resultados}`, M + meia, yg, { align: "right", baseline: "top" });
      barra(M, yg + 4.4, meia, g.custo ? minG / g.custo : 0.03, PILAR.como);
      yg += 10;
    }
    yg = texto("Barra maior = lead mais barato. Número à direita: leads no período.", M, yg, meia, 7, false, MUTED) + 2;
  } else yg = texto(d.criativos.lidos ? "Ainda sem gancho com resultado no período." : "Os criativos ainda não foram lidos. Abra a aba Como vender para a leitura começar.", M, yg, meia, 8.5, false, MUTED) + 2;

  let yf = texto("Custo por lead por formato", hx, y, meia, 10, true) + 3;
  if (d.trafego.porFormato.length) {
    const minF = Math.min(...d.trafego.porFormato.map((f) => f.custo ?? Infinity));
    for (const f of d.trafego.porFormato) {
      fonte(8.5, false, SUB); pdf.text(limpo(f.rotulo), hx, yf, { baseline: "top" });
      fonte(8.5, true, INK); pdf.text(`${brl(f.custo)} · ${f.resultados}`, hx + meia, yf, { align: "right", baseline: "top" });
      barra(hx, yf + 4.4, meia, f.custo ? minF / f.custo : 0.03, PILAR.como);
      yf += 10;
    }
  } else yf = texto("Sem anúncios de formulário com formato no período.", hx, yf, meia, 8.5, false, MUTED) + 2;
  fonte(8.5, false, SUB);
  yf = texto(`Investimento: ${brl(d.trafego.investimento)} · ${(d.trafego.leads + d.trafego.conversas).toLocaleString("pt-BR")} leads e conversas · ${d.dias} dias.`, hx, yf + 1, meia, 8, false, MUTED) + 2;
  y = Math.max(yg, yf) + 3;

  // criativos campeões
  const campeoes: CriativoResumo[] = form.vencedores.slice(0, 3);
  if (campeoes.length) {
    y = texto("Criativos campeões", M, y, CW, 10, true) + 2.5;
    const larg = (CW - 8) / 3;
    const alturas = campeoes.map((c) => {
      const l = c.leitura;
      return 15 + alturaTexto(`“${l?.frase_gancho ?? c.copy.titulo ?? c.nome}”`, larg - 8, 9, true) + (l?.tese ? alturaTexto(l.tese, larg - 8, 7.5) + 2 : 0);
    });
    const h = Math.max(...alturas);
    campeoes.forEach((c, i) => {
      const x = M + i * (larg + 4);
      const l = c.leitura;
      pdf.setDrawColor(...LINE); pdf.setFillColor(255, 255, 255); pdf.roundedRect(x, y, larg, h, 2.5, 2.5, "FD");
      fonte(7.5, true, PILAR.como);
      pdf.text(limpo(`${i + 1}º · ${l ? GANCHO_POR_ID.get(l.gancho)?.rotulo ?? "" : "Sem leitura"}`), x + 4, y + 3.5, { baseline: "top" });
      let yy = texto(`“${l?.frase_gancho ?? c.copy.titulo ?? c.nome}”`, x + 4, y + 8.5, larg - 8, 9, true);
      yy = texto(`${brl(c.custo)} por lead · ${c.resultados} leads`, x + 4, yy + 1, larg - 8, 8, false, SUB);
      if (l?.tese) texto(l.tese, x + 4, yy + 1.5, larg - 8, 7.5, false, MUTED);
    });
    y += h + 5;
  }

  // abordagem por perfil
  y = texto("Abordagem por comprador", M, y, CW, 10, true) + 2;
  const colA = [0, 0.26, 0.53, 0.76];
  fonte(7.5, true, MUTED);
  ["Comprador", "Anúncio", "Gancho", "Primeiro contato"].forEach((c, i) => pdf.text(c, M + CW * colA[i], y, { baseline: "top" }));
  y += 5;
  for (const p of PERFIS) {
    const celulas = [p.nome, p.passos.find((x) => x.k === "Anúncio")?.v ?? "", p.passos.find((x) => x.k === "Gancho")?.v ?? "", p.passos.find((x) => x.k === "Primeiro contato")?.v ?? ""];
    const larguras = colA.map((c, i) => (i < 3 ? colA[i + 1] - c : 1 - c) * CW - 3);
    const h = Math.max(...celulas.map((t, i) => alturaTexto(t, larguras[i], 8, i === 0))) + 2.5;
    pdf.setDrawColor(...LINE); pdf.setLineWidth(0.2); pdf.line(M, y - 1, W - M, y - 1);
    celulas.forEach((t, i) => texto(t, M + CW * colA[i], y + 0.4, larguras[i], 8, i === 0, i === 0 ? INK : SUB));
    y += h;
  }
  y += 3;
  const melhorGancho = ganchoVencedor(form);
  const proximos = [
    respostas.como.acao,
    ...(melhorGancho ? [`Use o prompt de ganchos da plataforma para criar variações de ${melhorGancho.rotulo.toLowerCase()} a partir dos criativos campeões.`] : []),
    ...(d.trafego.leadsNoCrm === 0 && d.trafego.leads > 0 ? ["Ligue os leads de anúncio ao CRM: sem isso não dá para medir custo por venda."] : []),
    ...(d.vgv.comDados < d.vgv.totalVendas ? [`Complete tipologia, bairro e comprador nas ${d.vgv.totalVendas - d.vgv.comDados} vendas do VGV sem esses dados.`] : []),
  ];
  const hProx = proximos.reduce((s, t) => s + alturaTexto(t, CW - 12, 9) + 1.6, 0) + 10;
  if (y + hProx > H - 16) { novaPagina(); y = cabecalho(""); }
  pdf.setFillColor(...PILAR_FUNDO.como); pdf.roundedRect(M, y, CW, hProx, 2.5, 2.5, "F");
  texto("PRÓXIMOS PASSOS", M + 4, y + 3, CW - 8, 7.5, true, PILAR.como);
  bullets(proximos, M + 4, y + 8, CW - 8, 9, INK);
  rodape();

  pdf.save(`inteligencia-imobiliaria-${data.toISOString().slice(0, 10)}.pdf`);
}
