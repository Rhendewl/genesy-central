/**
 * PDF para enviar ao cliente depois da reunião: diagnóstico, pontos onde a
 * venda escapa, o que a Genesy vai fazer (com o plano de 90 dias) e a oferta
 * com preço, condição e prazo. Visual escuro da marca, fonte TT Firs Neue.
 */
import type { jsPDF as JsPDF } from "jspdf";
import {
  brl,
  calcularInvestimento,
  dataPorExtenso,
  diagnosticar,
  fmtNum,
  brlCurto,
  faixaVendas,
  retornoVenda,
  PILAR_NOME,
  preencher,
  STATUS_ROTULO,
  statusDaNota,
  tokens,
} from "./calc";
import { TX } from "./slides";
import type { ApDados, ApDiag, ApEdicoes, ApPremissas, Pilar } from "./types";

export interface PdfEntrada {
  dados: ApDados;
  diag: ApDiag;
  edicoes: ApEdicoes;
  premissas: ApPremissas;
}

type RGB = [number, number, number];
const BG: RGB = [5, 6, 7];
const CARD: RGB = [14, 17, 20];
const LINE: RGB = [36, 41, 45];
const INK: RGB = [243, 245, 246];
const SOFT: RGB = [176, 184, 193];
const STEEL: RGB = [124, 135, 142];
const SILVER: RGB = [201, 206, 212];
const ACCENT: RGB = [143, 182, 207];
const COR: Record<"crit" | "warn" | "ok" | "none", RGB> = { crit: [255, 77, 79], warn: [255, 176, 32], ok: [34, 208, 125], none: [93, 102, 108] };

const W = 210;
const H = 297;
const M = 18;
const CW = W - M * 2;

export function base64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
  return btoa(bin);
}

async function imagem(src: string, w: number, h: number, cor?: string) {
  const res = await fetch(src);
  if (!res.ok) throw new Error("Não foi possível carregar a marca");
  const url = URL.createObjectURL(await res.blob());
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d") as CanvasRenderingContext2D;
    ctx.drawImage(img, 0, 0, w, h);
    if (cor) {
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = cor;
      ctx.fillRect(0, 0, w, h);
    }
    return c.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function carregarAssets() {
  const [logo, g, light, medium] = await Promise.all([
    imagem("/brand/genesy-all-preto.svg", 1370, 299, "#f2f2f2"),
    imagem("/g-cinza.svg", 697, 734),
    fetch("/brand/tt-firs-neue-light.ttf"),
    fetch("/brand/tt-firs-neue-medium.ttf"),
  ]);
  if (!light.ok || !medium.ok) throw new Error("Não foi possível carregar a fonte da marca");
  return { logo, g, light: base64(await light.arrayBuffer()), medium: base64(await medium.arrayBuffer()) };
}

function nomeArquivo(cliente: string) {
  const limpo = (cliente || "cliente").replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 60);
  return `Genesy - Diagnóstico e proposta - ${limpo}.pdf`;
}

function isoMaisDias(dias: number) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function montarPdf(JsPdf: typeof JsPDF, e: PdfEntrada, a: Awaited<ReturnType<typeof carregarAssets>>): JsPDF {
  const doc = new JsPdf({ unit: "mm", format: "a4", orientation: "portrait" });
  doc.addFileToVFS("firs-light.ttf", a.light);
  doc.addFont("firs-light.ttf", "Firs", "normal");
  doc.addFileToVFS("firs-medium.ttf", a.medium);
  doc.addFont("firs-medium.ttf", "Firs", "bold");

  const r = diagnosticar(e.diag, e.premissas);
  const vals = tokens(e.dados, r);
  const inv = calcularInvestimento(e.dados);
  const t = (key: string) => preencher(e.edicoes.textos[key]?.t ?? TX[key] ?? "", vals).replace(/\n/g, " ");
  const cliente = e.dados.cliente || "Cliente";
  let pagina = 0;

  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const draw = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);
  const font = (size: number, cor: RGB, peso: "normal" | "bold" = "normal") => {
    doc.setFont("Firs", peso);
    doc.setFontSize(size);
    doc.setTextColor(cor[0], cor[1], cor[2]);
  };
  /** Escreve com quebra de linha; devolve o y abaixo do texto. */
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
  const card = (x: number, y: number, w: number, h: number, borda: RGB = LINE) => {
    fill(CARD);
    draw(borda);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, w, h, 3.2, 3.2, "FD");
  };
  const barra = (x: number, y: number, w: number, pct: number, cor: RGB) => {
    fill([30, 34, 38]);
    doc.roundedRect(x, y, w, 1.8, 0.9, 0.9, "F");
    if (pct > 0) {
      fill(cor);
      doc.roundedRect(x, y, Math.max(1.8, (w * pct) / 100), 1.8, 0.9, 0.9, "F");
    }
  };
  const anel = (cx: number, cy: number, raio: number, pct: number, cor: RGB, esp: number) => {
    doc.setLineWidth(esp);
    draw([30, 34, 38]);
    doc.circle(cx, cy, raio, "S");
    if (pct <= 0) return;
    draw(cor);
    doc.setLineCap("round");
    const passos = Math.max(2, Math.round(pct * 1.2));
    const fim = -Math.PI / 2 + (Math.PI * 2 * pct) / 100;
    let px = cx;
    let py = cy - raio;
    for (let i = 1; i <= passos; i++) {
      const ang = -Math.PI / 2 + ((fim + Math.PI / 2) * i) / passos;
      const nx = cx + raio * Math.cos(ang);
      const ny = cy + raio * Math.sin(ang);
      doc.line(px, py, nx, ny);
      px = nx;
      py = ny;
    }
    doc.setLineCap("butt");
  };
  const novaPagina = (rotulo: string) => {
    if (pagina > 0) doc.addPage();
    pagina += 1;
    fill(BG);
    doc.rect(0, 0, W, H, "F");
    doc.addImage(a.logo, "PNG", M, 14, 27, 5.9);
    eyebrow(rotulo, W - M - larguraEyebrow(rotulo), 15.6);
    draw(LINE);
    doc.setLineWidth(0.2);
    doc.line(M, H - 16, W - M, H - 16);
    font(7.5, STEEL);
    doc.text("genesycompany.com", M, H - 11, { baseline: "top" });
    const rod = `Proposta para ${cliente} · ${pagina}`;
    doc.text(rod, W - M - doc.getTextWidth(rod), H - 11, { baseline: "top" });
    return 32;
  };
  const cabecalho = (titulo: string, sub: string | null, y: number) => {
    let yy = texto(titulo, M, y, 22, INK, "normal", CW, 1.15);
    if (sub) yy = texto(sub, M, yy + 2, 10, SOFT, "normal", CW * 0.85);
    return yy + 8;
  };

  // ── Página 1: capa e resumo ─────────────────────────────────────────────
  let y = novaPagina("Diagnóstico e proposta");
  doc.saveGraphicsState();
  const GState = (doc as unknown as { GState: new (o: { opacity: number }) => unknown }).GState;
  doc.setGState(new GState({ opacity: 0.12 }) as Parameters<typeof doc.setGState>[0]);
  doc.addImage(a.g, "PNG", W - M - 46, 30, 46, 48.5);
  doc.restoreGraphicsState();
  y = 44;
  eyebrow("Diagnóstico e plano de vendas", M, y);
  y = texto("Plano de vendas", M, y + 7, 30, INK, "normal", CW - 50, 1.05);
  y = texto(cliente, M, y, 30, SILVER, "normal", CW - 50, 1.05);
  y = texto(`Preparado para ${vals.decisor} · ${vals.hoje}`, M, y + 4, 10.5, SOFT);

  y += 12;
  const hCard = 80;
  card(M, y, CW, hCard);
  const st = statusDaNota(r.nota);
  anel(M + 26, y + 26, 15, r.nota ?? 0, COR[st], 3.2);
  font(22, r.nota === null ? STEEL : COR[st]);
  const notaTxt = r.nota === null ? "—" : String(r.nota);
  doc.text(notaTxt, M + 26 - doc.getTextWidth(notaTxt) / 2, y + 22.5, { baseline: "top" });
  font(7, STEEL);
  doc.text("de 100", M + 26 - doc.getTextWidth("de 100") / 2, y + 31, { baseline: "top" });
  eyebrow(STATUS_ROTULO[st], M + 26 - larguraEyebrow(STATUS_ROTULO[st]) / 2, y + 46, COR[st]);
  texto("Saúde da operação", M + 52, y + 9, 14, INK);
  texto("Nota de 0 a 100 nas quatro frentes que levam o lead até a venda: tráfego, criativos, landing pages e comercial.", M + 52, y + 17, 9, SOFT, "normal", CW - 62);

  const pilares: Pilar[] = ["trafego", "criativos", "landing", "comercial"];
  pilares.forEach((p, i) => {
    const col = i % 2;
    const lin = Math.floor(i / 2);
    const x = M + 52 + col * ((CW - 58) / 2 + 3);
    const yy = y + 36 + lin * 26;
    const w = (CW - 58) / 2 - 3;
    const n = r.pilares[p].nota;
    const s2 = statusDaNota(n);
    texto(PILAR_NOME[p], x, yy, 10.5, INK, "bold");
    font(10.5, COR[s2], "bold");
    const nt = n === null ? "—" : String(n);
    doc.text(nt, x + w - doc.getTextWidth(nt), yy, { baseline: "top" });
    barra(x, yy + 6.5, w, n ?? 0, COR[s2]);
    texto(r.pilares[p].resumo || "Sem dados", x, yy + 10.5, 8, STEEL, "normal", w);
  });

  y += hCard + 8;
  const cw3 = (CW - 8) / 3;
  const numeros: [string, string, RGB][] = [
    ["Vendas na mesa por mês", r.perdaMes === null ? "—" : brlCurto(r.perdaMes), COR.crit],
    [
      `A partir do ${r.mesesAjuste + 1}º mês, ajustada`,
      r.vendasPossiveisMin === null ? "—" : faixaVendas(r.vendasPossiveisMin, r.vendasPossiveisMax).replace(/^./, (c) => c.toUpperCase()),
      COR.ok,
    ],
    (() => {
      const ret = retornoVenda(e.dados, e.diag.ticket, e.premissas);
      if (ret && ret.meses !== null && ret.meses >= 1) {
        const m = Math.floor(ret.meses);
        return ["Uma venda paga", `${m} ${m === 1 ? "mês" : "meses"} de Genesy`, INK] as [string, string, RGB];
      }
      return e.diag.trafego === "nao"
        ? (["Tráfego pago", "Não investe hoje", COR.crit] as [string, string, RGB])
        : ([
            e.diag.vendas === 0 ? "Verba de anúncio sem venda" : "Verba em leads sem perfil",
            r.verbaDesperdicada === null ? "—" : `${brl(r.verbaDesperdicada)}/mês`,
            COR.crit,
          ] as [string, string, RGB]);
    })(),
  ];
  numeros.forEach(([l, v, c], i) => {
    const x = M + i * (cw3 + 4);
    card(x, y, cw3, 26);
    texto(l, x + 5, y + 5, 8, STEEL, "normal", cw3 - 10);
    texto(v, x + 5, y + 12.5, v.length > 16 ? 10.5 : 15, c, "normal", cw3 - 8, 1.1);
  });
  y += 32;
  texto(
    `Média da Genesy com a operação ajustada, que leva cerca de ${r.mesesAjuste} meses para amadurecer. Estimativa com os números informados na reunião.`,
    M,
    y,
    7.5,
    STEEL,
    "normal",
    CW,
  );

  // ── Página 2: onde a venda escapa ───────────────────────────────────────
  y = novaPagina("Onde a venda escapa");
  y = cabecalho(
    r.problemas.length ? `Encontramos ${r.problemas.length} ${r.problemas.length === 1 ? "ponto" : "pontos"} onde a venda escapa.` : "Onde a venda escapa",
    r.problemas.length ? "Do mais grave ao menos grave, cada um com a frente da Genesy que resolve." : "Nenhum ponto foi apontado pelas respostas da reunião.",
    y,
  );
  r.problemas.forEach((p) => {
    const wt = CW - 12;
    const h = 8 + altura(p.titulo, 12, wt, 1.2, "bold") + 2 + altura(p.custo, 9, wt) + 9;
    if (y + h > H - 24) {
      y = novaPagina("Onde a venda escapa");
    }
    card(M, y, CW, h);
    const cor = p.gravidade === 3 ? COR.crit : COR.warn;
    fill(cor);
    doc.circle(M + 7, y + 6.4, 1, "F");
    eyebrow(`${p.gravidade === 3 ? "Crítico" : "Atenção"} · ${PILAR_NOME[p.pilar]}`, M + 10, y + 5.2, cor);
    let yy = texto(p.titulo, M + 6, y + 10, 12, INK, "bold", wt, 1.2);
    yy = texto(p.custo, M + 6, yy + 1.5, 9, SOFT, "normal", wt);
    font(8.5, STEEL);
    doc.text("Como a Genesy resolve:", M + 6, yy + 2, { baseline: "top" });
    const lx = M + 6 + doc.getTextWidth("Como a Genesy resolve: ");
    font(8.5, ACCENT, "bold");
    doc.text(p.servico, lx, yy + 2, { baseline: "top" });
    y += h + 4;
  });

  // ── Página 3: o que a Genesy vai fazer ──────────────────────────────────
  y = novaPagina("O que a Genesy vai fazer");
  y = cabecalho("O que a Genesy vai fazer.", `${vals.frentes} frentes trabalhando para o mesmo número: venda.`, y);
  const cw2 = (CW - 5) / 2;
  const blocos = (e.dados.social ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]).map((n) => ({
    titulo: t(`svc.t${n}`),
    desc: t(`svc.s${n}`),
    itens: [1, 2, 3].map((j) => t(`inc.${n}.${j}`)),
  }));
  for (let lin = 0; lin < Math.ceil(blocos.length / 2); lin++) {
    const par = blocos.slice(lin * 2, lin * 2 + 2);
    const larg = par.length === 1 ? CW : cw2;
    const hs = par.map((b) => 9 + altura(b.titulo, 12, larg - 12, 1.2, "bold") + 2 + altura(b.desc, 9, larg - 12) + 4 + b.itens.reduce((s, it) => s + altura(it, 9, larg - 18) + 2, 0) + 4);
    const h = Math.max(...hs);
    par.forEach((b, i) => {
      const cw2 = larg;
      const x = M + i * (cw2 + 5);
      card(x, y, cw2, h);
      let yy = texto(b.titulo, x + 6, y + 7, 12, INK, "bold", cw2 - 12, 1.2);
      yy = texto(b.desc, x + 6, yy + 1.5, 9, SOFT, "normal", cw2 - 12);
      yy += 3;
      b.itens.forEach((it) => {
        draw(COR.ok);
        doc.setLineWidth(0.5);
        doc.line(x + 6.2, yy + 1.9, x + 7.3, yy + 3);
        doc.line(x + 7.3, yy + 3, x + 9.4, yy + 0.8);
        yy = texto(it, x + 12, yy, 9, INK, "normal", cw2 - 18) + 2;
      });
    });
    y += h + 5;
  }

  y += 6;
  if (y + 74 > H - 24) y = novaPagina("Plano de 90 dias");
  texto("Plano dos próximos 90 dias", M, y, 14, INK);
  y += 11;
  draw(LINE);
  doc.setLineWidth(0.6);
  doc.line(M + 2, y, W - M - 2, y);
  const cw4 = CW / 4;
  [1, 2, 3, 4].forEach((n, i) => {
    const x = M + i * cw4;
    fill(BG);
    draw(ACCENT);
    doc.setLineWidth(0.6);
    doc.circle(x + 2.5, y, 2, "FD");
    const yy = texto(t(`pla.t${n}`), x, y + 6, 11, INK, "bold", cw4 - 5, 1.2);
    texto(t(`pla.s${n}`), x, yy + 1, 8.5, SOFT, "normal", cw4 - 6);
  });
  y += 34;
  card(M, y, CW, 14);
  texto(t("pla.f"), M + 6, y + 4.6, 9.5, SOFT, "normal", CW - 12);

  // ── Página 4: investimento e condição ───────────────────────────────────
  y = novaPagina("Investimento e condição");
  y = cabecalho(`Investimento para a ${cliente}.`, null, y);
  if (r.perdaMes !== null) {
    font(10, SOFT);
    const a1 = "Hoje ficam ";
    const a2 = brlCurto(r.perdaMes);
    doc.text(a1, M, y - 3, { baseline: "top" });
    font(10, COR.crit, "bold");
    doc.text(a2, M + doc.getTextWidth(a1) + 0.2, y - 3, { baseline: "top" });
    const w12 = doc.getTextWidth(a1) + doc.getTextWidth(a2);
    font(10, SOFT);
    doc.text(" em vendas na mesa por mês.", M + w12 + 0.4, y - 3, { baseline: "top" });
    y += 6;
  }
  const wl = CW * 0.42;
  const wr = CW - wl - 5;
  const hp = 62;
  card(M, y, wl, hp);
  eyebrow("Mensal", M + 6, y + 7);
  font(26, INK);
  const vm = brl(inv.mensal);
  doc.text(vm, M + 6, y + 15, { baseline: "top" });
  const wvm = doc.getTextWidth(vm);
  font(10, STEEL);
  doc.text("/mês", M + 6 + wvm + 1.5, y + 22, { baseline: "top" });
  texto(`${inv.meses} meses no mensal: ${brl(inv.totalMensal)}`, M + 6, y + 31, 9, STEEL, "normal", wl - 12);
  const comis = e.dados.comissao > 0 ? `+ ${fmtNum(e.dados.comissao, 1)}% da comissão` : "";
  if (comis) texto(comis, M + 6, y + 40, 11, INK, "bold", wl - 12);

  const xr = M + wl + 5;
  card(xr, y, wr, hp, SILVER);
  eyebrow(`Pagamento integral · ${inv.meses} meses`, xr + 6, y + 7);
  if (e.dados.ofertaAjustada) {
    const selo = "Condição personalizada";
    font(7, BG, "bold");
    const ws = doc.getTextWidth(selo.toUpperCase()) + selo.length * 0.35 + 6;
    fill(COR.ok);
    doc.roundedRect(xr + wr - ws - 5, y + 4.5, ws, 5.6, 2.8, 2.8, "F");
    doc.text(selo.toUpperCase(), xr + wr - ws - 2, y + 5.8, { baseline: "top", charSpace: 0.35 });
  }
  font(9, STEEL);
  const riscado = brl(inv.totalMensal);
  doc.text(riscado, xr + 6, y + 13, { baseline: "top" });
  draw(STEEL);
  doc.setLineWidth(0.25);
  doc.line(xr + 6, y + 14.6, xr + 6 + doc.getTextWidth(riscado), y + 14.6);
  font(28, SILVER);
  doc.text(brl(inv.integral), xr + 6, y + 19, { baseline: "top" });
  if (inv.economia > 0) {
    const eco = `Você economiza ${brl(inv.economia)} (${fmtNum(inv.desconto, 1)}%)`;
    font(9.5, [200, 247, 223], "bold");
    const we = doc.getTextWidth(eco) + 8;
    fill([12, 42, 28]);
    draw(COR.ok);
    doc.setLineWidth(0.3);
    doc.roundedRect(xr + 6, y + 33, we, 8, 2, 2, "FD");
    doc.text(eco, xr + 10, y + 35, { baseline: "top" });
  }
  if (inv.parcelas > 1) texto(`ou ${inv.parcelas}x de ${brl(inv.parcela, true)} sem juros`, xr + 6, y + 46, 10.5, INK, "normal", wr - 12);
  if (comis) texto(comis, xr + 6, y + 53.5, 11, INK, "bold", wr - 12);

  y += hp + 8;
  const validade = dataPorExtenso(e.dados.validade || isoMaisDias(7));
  card(M, y, CW, comis ? 27 : 20);
  texto(`Condição válida até ${validade}.`, M + 6, y + 5, 11, INK, "bold", CW - 12);
  texto(`Início sugerido: segunda-feira, ${vals.inicio}.`, M + 6, y + 11.5, 9, SOFT, "normal", CW - 12);
  if (comis) {
    texto(`Nos dois formatos, mais ${fmtNum(e.dados.comissao, 1)}% da comissão das vendas fechadas com leads gerados pela Genesy.`, M + 6, y + 18, 9, SOFT, "normal", CW - 12);
    y += 7;
  }

  y += 30;
  texto("Próximos passos", M, y, 14, INK);
  y += 9;
  [1, 2, 3].forEach((n) => {
    fill([20, 24, 28]);
    draw(LINE);
    doc.circle(M + 3.5, y + 2.4, 3.5, "FD");
    font(9, SILVER, "bold");
    doc.text(String(n), M + 3.5 - doc.getTextWidth(String(n)) / 2, y + 0.6, { baseline: "top" });
    y = Math.max(y + 9, texto(t(`fec.${n}`), M + 11, y + 0.4, 10.5, INK, "normal", CW - 14) + 4);
  });
  y += 6;
  texto("Para começar, responda esta proposta ou fale direto com o time Genesy.", M, y, 9.5, SOFT);

  return doc;
}

export async function baixarPdfApresentacao(e: PdfEntrada) {
  const [{ jsPDF }, assets] = await Promise.all([import("jspdf"), carregarAssets()]);
  const doc = montarPdf(jsPDF, e, assets);
  doc.save(nomeArquivo(e.dados.cliente));
}
