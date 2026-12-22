/**
 * Relatório de resultados: tráfego pago e CRM no mesmo PDF (A4).
 * Versão Cliente: custos e retorno, em uma página (duas quando há mais de um empreendimento).
 * Versão Genesy: tudo, com etapas do CRM, criativos, dias, idades, pipelines e próximos passos.
 * Regra: nada de criativo, público ou segmentação pode aparecer na versão Cliente.
 */
import { jsPDF } from "jspdf";
import type { PassoFunil, PerformanceReportData } from "@/types/performance-report";
import { agruparDias, periodoPorExtenso, proximosPassos } from "./performance-report";
import { loadTrafficReportAssets, type TrafficReportPdfAssets } from "./traffic-report-pdf";

type RGB = [number, number, number];
/** capa: JPEG já escurecido e na proporção do topo (210 × alturaDaCapa mm). */
export type PerformancePdfAssets = TrafficReportPdfAssets & { capa: string | null };

const W = 210, H = 297, M = 16, CW = W - M * 2, FIM = 278;
/** Com VGV, a versão Cliente ganha a faixa do ROAS: o topo encolhe para tudo caber em uma página. */
const compacto = (d: PerformanceReportData) => d.versao === "cliente" && Boolean(d.crm && d.retorno?.vgv);
const tituloDe = (d: PerformanceReportData) => { const e = d.trafego.campaigns.filter(c => c.spend > 0); return e.length === 1 ? e[0].name : d.trafego.clientName; };
export const alturaDaCapa = (d: PerformanceReportData) => (d.versao === "genesy" ? 150 : compacto(d) && tituloDe(d).length <= 24 ? 76 : 84);
const INK: RGB = [12, 14, 16], MUTED: RGB = [77, 85, 93], SOFT: RGB = [195, 202, 209], LINE: RGB = [228, 231, 234], WHITE: RGB = [255, 255, 255], BLUE: RGB = [39, 140, 230], GREY: RGB = [195, 202, 209];
const TONS: RGB[] = [[214, 219, 224], [174, 183, 191], [135, 145, 155], [95, 105, 115], [74, 83, 92], [54, 61, 69], [33, 38, 43], [22, 26, 29], [12, 14, 16]];

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const money = (v: number) => brl.format(v).replace(/\u00a0/g, " ");
const int = (v: number) => Math.round(v).toLocaleString("pt-BR");
const pct = (v: number, d = 0) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })}%`;
const qtd = (v: number, um: string, varios: string) => `${int(v)} ${v === 1 ? um : varios}`;
const clean = (v: unknown) => String(v ?? "").replace(/[‐-―]/g, "-").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const br = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export function createPerformanceReportPdf(data: PerformanceReportData, assets: PerformancePdfAssets) {
  const { trafego, crm, estrategia, versao, retorno } = data;
  const genesy = versao === "genesy";
  const m = trafego.metrics;
  const empreendimentos = trafego.campaigns.filter(c => c.spend > 0);
  const titulo = tituloDe(data);
  const vendas = retorno?.vendas ?? 0;
  const junto = compacto(data);
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  pdf.addFileToVFS("l.ttf", assets.lightFont); pdf.addFont("l.ttf", "TTFirsNeue", "normal");
  pdf.addFileToVFS("m.ttf", assets.mediumFont); pdf.addFont("m.ttf", "TTFirsNeue", "bold");
  pdf.setProperties({ title: `Relatório de resultados - ${clean(titulo)}`, author: "Genesy" });

  const set = (c: RGB, size: number, style: "normal" | "bold" = "normal") => { pdf.setTextColor(...c); pdf.setFont("TTFirsNeue", style); pdf.setFontSize(size); };
  const text = (t: string, x: number, y: number, align: "left" | "right" | "center" = "left") => pdf.text(clean(t), x, y, { align });
  const fill = (c: RGB) => pdf.setFillColor(...c);
  const rule = (y: number, x1 = M, x2 = W - M) => { pdf.setDrawColor(...LINE); pdf.setLineWidth(0.25); pdf.line(x1, y, x2, y); };
  /** Corta com reticências para caber; a fonte já precisa estar definida. */
  const fit = (t: string, w: number) => {
    let s = clean(t);
    if (pdf.getTextWidth(s) <= w) return s;
    while (s.length > 1 && pdf.getTextWidth(`${s}...`) > w) s = s.slice(0, -1);
    return `${s.trimEnd()}...`;
  };
  /** Nomes parecidos costumam mudar só no fim ("... 01", "... 02"): corta no meio. */
  const fitMeio = (t: string, w: number) => {
    const s = clean(t);
    if (pdf.getTextWidth(s) <= w) return s;
    let k = Math.floor(s.length / 2);
    while (k > 1 && pdf.getTextWidth(`${s.slice(0, k)}...${s.slice(-k)}`) > w) k -= 1;
    return `${s.slice(0, k).trimEnd()}...${s.slice(-k).trimStart()}`;
  };
  const wrap = (t: string, w: number) => pdf.splitTextToSize(clean(t), w) as string[];
  /** Barra horizontal: reta na base, arredondada na ponta. */
  const bar = (x: number, y: number, w: number, h: number, c: RGB) => {
    const l = Math.max(w, 0.8), r = Math.min(1, l / 2);
    fill(c); pdf.roundedRect(x, y, l, h, r, r, "F"); pdf.rect(x, y, l - r, h, "F");
  };

  let y = 0;
  const novaPagina = () => {
    pdf.addPage();
    pdf.addImage(assets.logoDark, "PNG", M, 14, 30, 6.55, "logo-escura");
    set(MUTED, 8); text(fit(titulo === trafego.clientName ? titulo : `${titulo} · ${trafego.clientName}`, 110).toUpperCase(), W - M, 18.6, "right");
    y = 38;
  };
  const espaco = (altura: number) => { if (y + altura > FIM) novaPagina(); };
  /** Título que diz a conclusão, com a leitura logo abaixo. */
  const secao = (t: string, leitura: string, altura: number) => {
    set(INK, 16, "bold"); const lt = wrap(t, CW);
    set(MUTED, 10.5); const ll = leitura ? wrap(leitura, CW) : [];
    const cab = lt.length * 6.6 + ll.length * 5 + 5;
    espaco(cab + altura);
    set(INK, 16, "bold"); pdf.text(lt, M, y); y += lt.length * 6.6;
    if (ll.length) { set(MUTED, 10.5); pdf.text(ll, M, y); y += ll.length * 5; }
    y += 5;
  };
  const cartoes = (cs: Array<{ label: string; value: string; note: string }>, yy: number, tom: "topo" | "azul") => {
    const gap = 5, w = (CW - gap * (cs.length - 1)) / cs.length;
    cs.forEach((c, i) => {
      const x = M + i * (w + gap), escuro = tom === "topo" && i === 0;
      fill(escuro ? [28, 31, 35] : tom === "azul" ? [238, 246, 253] : WHITE);
      pdf.setDrawColor(...(escuro ? [74, 80, 88] as RGB : tom === "azul" ? [194, 217, 239] as RGB : LINE)); pdf.setLineWidth(0.3);
      pdf.roundedRect(x, yy, w, 32, 4, 4, "FD");
      set(escuro ? SOFT : MUTED, 9.5); text(fit(c.label, w - 12), x + 6, yy + 9);
      let size = 21; set(escuro ? WHITE : INK, size, "bold");
      while (size > 11 && pdf.getTextWidth(c.value) > w - 12) { size -= 1; pdf.setFontSize(size); }
      text(c.value, x + 6, yy + 18.5);
      set(escuro ? SOFT : MUTED, 9.5); text(fit(c.note, w - 12), x + 6, yy + 26);
    });
  };
  const funil = (passos: PassoFunil[], h: number) => {
    const gap = 2, largura = 104, cx = M + largura / 2, base = Math.max(passos[0]?.total ?? 0, 1);
    passos.forEach((p, i) => {
      const w = Math.max((largura * p.total) / base, 2.4), yy = y + i * (h + gap), meio = yy + h / 2;
      const tom = TONS[passos.length === 1 ? 0 : Math.round((i * (TONS.length - 1)) / (passos.length - 1))];
      fill(tom); pdf.roundedRect(cx - w / 2, yy, w, h, 1.2, 1.2, "F");
      const dentro = w > 16;
      set(dentro && tom[0] < 150 ? WHITE : INK, 13, "bold");
      text(int(p.total), dentro ? cx : cx + w / 2 + 2.5, meio + 1.7, dentro ? "center" : "left");
      const x1 = cx + w / 2 + (dentro ? 3 : 11);
      if (x1 < M + 109) { pdf.setDrawColor(...LINE); pdf.setLineWidth(0.3); pdf.line(x1, meio, M + 109, meio); }
      const anterior = i ? passos[i - 1].total : 0;
      set(INK, 10.5, "bold"); text(fit(p.rotulo, W - M - (M + 112)), M + 112, meio + (anterior ? -0.4 : 1.4));
      if (anterior) { set(MUTED, 9); text(`${pct((p.total / anterior) * 100)} da etapa anterior`, M + 112, meio + 3.9); }
    });
    y += passos.length * (h + gap);
  };

  // ---------- Topo ----------
  const topo = alturaDaCapa(data);
  fill(INK); pdf.rect(0, 0, W, topo, "F");
  if (assets.capa) pdf.addImage(assets.capa, "JPEG", 0, 0, W, topo);
  pdf.addImage(assets.logoLight, "PNG", M, topo < 84 ? 12 : 16, 34, 7.42, "logo-clara");
  set(WHITE, 30, "bold");
  const linhas = wrap(titulo, CW - 20).slice(0, 2);
  const cy = topo - 16;
  const ty = cy - (genesy ? 36 : 23) - (linhas.length - 1) * 11.5;
  pdf.text(linhas, M, ty);
  const sub = ty + (linhas.length - 1) * 11.5 + 8.5;
  set([223, 227, 231], 11);
  text(crm ? "Do anúncio à venda: tráfego pago e CRM" : "Resultados do tráfego pago", M, sub);
  text(`${titulo === trafego.clientName ? "" : `${fit(trafego.clientName, 90)} · `}${periodoPorExtenso(trafego.since, trafego.until)}`, M, sub + 5.6);

  cartoes([
    { label: "Investimento", value: money(m.spend), note: "aplicado nos anúncios" },
    { label: "Leads", value: int(m.leads), note: "pediram contato" },
    { label: "Custo por lead", value: m.leads ? money(m.cpl) : "-", note: "por pessoa cadastrada" },
  ], cy, "topo");
  y = cy + 32 + (genesy ? 17 : junto ? 11 : 14);

  // ---------- Resultado: vendas, VGV, comissão e ROAS ----------
  const agendadas = crm?.marcos.find(p => p.chave === "reuniao_agendada");
  if (crm || vendas) {
    const reservas = crm?.reservas ?? 0;
    const semResultado = !vendas && !reservas && !agendadas?.total;
    const titulo2 = vendas && reservas ? `${qtd(vendas, "venda", "vendas")} e ${qtd(reservas, "reserva", "reservas")} no período`
      : vendas ? `${qtd(vendas, "venda", "vendas")} no período` : reservas ? `${qtd(reservas, "reserva", "reservas")} no período`
        : agendadas?.total ? `${qtd(agendadas.total, "lead chegou", "leads chegaram")} a reunião agendada` : `${qtd(crm?.leads ?? 0, "lead chegou", "leads chegaram")} ao CRM`;
    const porVenda = vendas ? { label: "Investimento por venda", value: money(m.spend / vendas), note: vendas === 1 ? "toda a verba do período" : "verba dividida pelas vendas" } : null;
    secao(titulo2, semResultado ? "Ainda sem reunião, reserva ou venda registrada." : crm ? `${qtd(crm.leads, "lead da campanha entrou", "leads da campanha entraram")} no CRM.` : "Vendas que vieram dos anúncios.", 34);
    if (retorno?.vgv) {
      cartoes([
        { label: "Vendas", value: int(vendas), note: `custo: ${money(m.spend / vendas)}${vendas > 1 ? " cada" : ""}` },
        { label: "VGV", value: money(retorno.vgv), note: "valor geral de vendas" },
        { label: `Comissão (${pct(retorno.comissaoPct, Number.isInteger(retorno.comissaoPct) ? 0 : 1)})`, value: money(retorno.comissao), note: "sobre o VGV" },
      ], y, "azul");
      y += 32 + 4;
      if (m.spend > 0 && retorno.comissao > 0) {
        fill([28, 31, 35]); pdf.roundedRect(M, y, CW, 25, 4, 4, "F");
        set(SOFT, 9.5); text("ROAS sobre a comissão", M + 6, y + 8);
        set(WHITE, 25, "bold"); text(`${retorno.roas.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}x`, M + 6, y + 19);
        const frase = `A cada R$ 1 em anúncios, voltaram ${money(retorno.roas)} em comissão.`;
        let corpo = 11.5; set(WHITE, corpo, "bold");
        while (corpo > 8 && pdf.getTextWidth(frase) > CW - 64) { corpo -= 0.5; pdf.setFontSize(corpo); }
        text(frase, M + 58, y + 11.3);
        set(SOFT, 9.5); text(`Em valor de vendas, foram ${money(retorno.roasVgv)} para cada R$ 1.`, M + 58, y + 17.8);
        y += 25;
      } else y -= 4;
    } else {
      cartoes([
        { label: "Vendas", value: int(vendas), note: "no período" },
        ...(crm ? [{ label: "Reservas", value: int(reservas), note: "em aberto no CRM" }] : []),
        porVenda ?? { label: "Reuniões agendadas", value: int(agendadas?.total ?? 0), note: agendadas ? "leads que chegaram lá" : "etapa não usada no CRM" },
      ], y, "azul");
      y += 32;
    }
    y += junto ? 11 : 14;
    // Venda digitada à mão não tem etapa no CRM: o funil para antes dela, para não contradizer os cartões.
    if (!genesy && crm && crm.leads > 0) {
      const passos = crm.marcos.filter(p => p.chave !== "qualificados" && (p.chave !== "vendas" || vendas === crm.vendas));
      secao("Do lead à venda", "Quantas pessoas chegaram a cada etapa do atendimento.", passos.length * (junto ? 11.2 : 12.5) - 2);
      funil(passos, junto ? 9.2 : 10.5);
      y += 8;
    }
  }

  // ---------- Investimento por empreendimento ----------
  let paginaAberta = false;
  if (empreendimentos.length > 1) {
    const lista = [...empreendimentos].sort((a, b) => b.spend - a.spend);
    const itens = lista.slice(0, 7);
    const resto = lista.slice(7);
    if (resto.length) itens.push({ ...resto[0], name: `Outros ${resto.length}`, spend: resto.reduce((s, c) => s + c.spend, 0), leads: resto.reduce((s, c) => s + c.leads, 0) });
    const max = Math.max(...itens.map(c => c.spend));
    if (genesy) { novaPagina(); paginaAberta = true; }
    secao("Investimento por empreendimento", "Quanto da verba foi para cada um e quantos leads trouxe.", itens.length * 9 + 6);
    set(MUTED, 9); text("Investimento", M + 44, y); text("Leads", M + 146, y, "right"); text("Custo por lead", W - M, y, "right"); y += 3;
    itens.forEach(c => {
      const w = (62 * c.spend) / max;
      set(INK, 10.5, "bold"); text(fit(c.name, 41), M, y + 5);
      bar(M + 44, y + 1, w, 5.4, GREY); set(INK, 10, "bold"); text(money(c.spend), M + 46 + w, y + 5);
      set(INK, 10); text(int(c.leads), M + 146, y + 5, "right"); text(c.leads ? money(c.spend / c.leads) : "-", W - M, y + 5, "right");
      y += 9;
    });
    y += 13;
  }

  if (genesy) {
    // ---------- CRM em detalhe ----------
    if (crm && crm.leads > 0) {
      if (!paginaAberta) novaPagina();
      let queda = -1;
      crm.funil.forEach((p, i) => { if (i && crm.funil[i - 1].total - p.total > (queda < 0 ? 0 : crm.funil[queda - 1].total - crm.funil[queda].total)) queda = i; });
      const a = crm.funil[queda - 1], b = crm.funil[queda];
      const h = crm.funil.length > 7 ? 10 : 12.5;
      secao(queda > 0 ? `A maior queda está entre ${a.rotulo} e ${b.rotulo}` : "Funil do CRM", queda > 0 ? `De ${qtd(a.total, "lead", "leads")}, ${int(b.total)} ${b.total === 1 ? "avançou" : "avançaram"}.` : "Até onde os leads chegaram.", crm.funil.length * (h + 2));
      funil(crm.funil, h);
      y += 13;

      const inicio = crm.etapas.filter(e => e.inicial).reduce((s, e) => s + e.total, 0);
      const etapas = crm.etapas.slice(0, 11);
      if (crm.etapas.length > 11) etapas.push({ nome: "Outras etapas", total: crm.etapas.slice(11).reduce((s, e) => s + e.total, 0), inicial: false });
      const max = Math.max(...etapas.map(e => e.total), 1);
      secao(inicio ? `${int(inicio)} de ${qtd(crm.leads, "lead", "leads")} ${inicio === 1 ? "está" : "estão"} nas duas primeiras etapas` : "Onde os leads estão hoje", `Leads por etapa atual do CRM.${inicio ? " Em azul, as duas primeiras." : ""}`, etapas.length * 8.6);
      etapas.forEach(e => {
        const w = (90 * e.total) / max;
        set(INK, 10.5); text(fit(e.nome, 50), M, y + 4.6);
        bar(M + 53, y + 0.6, w, 5.4, e.inicial ? BLUE : GREY);
        set(INK, 10.5, "bold"); text(int(e.total), M + 56 + w, y + 4.6);
        set(MUTED, 10); text(pct((e.total / crm.leads) * 100, 1), W - M, y + 4.6, "right");
        y += 8.6;
      });
      y += 13;

      if (crm.pipelines.length > 1) {
        const cols = [96, 118, 138, 158, 178];
        secao("Resultado por pipeline", "A mesma campanha, separada por quem atendeu.", Math.min(crm.pipelines.length, 20) * 9 + 6);
        set(MUTED, 9); ["Leads", "Sem contato", "Reuniões", "Reservas", "Vendas"].forEach((t, i) => text(t, M + cols[i], y, "right")); y += 3; rule(y);
        crm.pipelines.forEach(p => {
          espaco(9);
          set(INK, 10.5, "bold"); text(fit(p.nome, 78), M, y + 6);
          set(INK, 10.5); [p.leads, p.semContato, p.reunioes, p.reservas, p.vendas].forEach((v, i) => text(int(v), M + cols[i], y + 6, "right"));
          y += 9; rule(y);
        });
        y += 13;
      }
    }

    // ---------- Criativos ----------
    if (estrategia?.criativos.length) {
      const lista = estrategia.criativos.slice(0, 10);
      const outros = estrategia.criativos.length - lista.length;
      const melhor = lista[0].leads > 0 ? lista[0] : null;
      const comCrm = Boolean(crm);
      const max = Math.max(...lista.map(c => (c.leads ? c.investimento / c.leads : 0)), 0.01);
      const dif = melhor && m.cpl > 0 ? (1 - melhor.investimento / melhor.leads / m.cpl) * 100 : 0;
      novaPagina();
      set(INK, 16, "bold");
      secao(melhor && lista.length > 1 ? `${fitMeio(melhor.nome, 110)}: o lead mais barato` : "Criativos", melhor ? `${qtd(melhor.leads, "lead", "leads")} a ${money(melhor.investimento / melhor.leads)}${dif >= 1 ? `, ${pct(dif)} abaixo da média do período` : ""}.` : "Nenhum criativo trouxe lead no período.", lista.length * 9 + 6);
      const c = comCrm ? { leads: 107, inv: 130, reu: 149, fim: 178 } : { leads: 118, inv: 150, reu: 0, fim: 178 };
      const larg = comCrm ? 25 : 36;
      set(MUTED, 9); text("Custo por lead", M + 48, y); text("Leads", M + c.leads, y, "right"); text("Investido", M + c.inv, y, "right");
      if (comCrm) { text("Reuniões", M + c.reu, y, "right"); text("Reservas / vendas", M + c.fim, y, "right"); } else text("CTR", M + c.fim, y, "right");
      y += 3;
      lista.forEach((x, i) => {
        const v = x.leads ? x.investimento / x.leads : 0, w = (larg * v) / max;
        set(INK, 10, "bold"); text(fitMeio(x.nome, 45), M, y + 5);
        if (v) bar(M + 48, y + 1, w, 5.4, i === 0 && melhor ? BLUE : GREY);
        set(v ? INK : MUTED, 9.5, v ? "bold" : "normal"); text(v ? money(v) : "sem leads", M + (v ? 50 + w : 48), y + 5);
        set(INK, 10); text(int(x.leads), M + c.leads, y + 5, "right"); text(money(x.investimento), M + c.inv, y + 5, "right");
        if (comCrm) { text(int(x.reunioes ?? 0), M + c.reu, y + 5, "right"); text(`${int(x.reservas ?? 0)} / ${int(x.vendas ?? 0)}`, M + c.fim, y + 5, "right"); }
        else text(x.ctr === null ? "-" : pct(x.ctr, 2), M + c.fim, y + 5, "right");
        y += 9;
      });
      if (outros > 0) { set(MUTED, 9); text(`Mais ${qtd(outros, "criativo ficou", "criativos ficaram")} fora da lista, com custo por lead maior ou sem leads.`, M, y + 4); y += 6; }
      y += 13;
    }

    // ---------- Leads por dia ----------
    const { porSemana, barras } = agruparDias(estrategia?.dias ?? []);
    if (barras.length > 1 && barras.some(b => b.leads)) {
      const altura = 56, max = Math.max(...barras.map(b => b.leads)), pico = barras.findIndex(b => b.leads === max);
      secao(`${porSemana ? "O período de" : "O dia"} ${barras[pico].rotulo} foi o pico, com ${qtd(max, "lead", "leads")}`, porSemana ? "Leads por semana ou mês; a data é a do início de cada barra." : "Leads por dia, segundo a Meta.", altura + 14);
      const passo = CW / barras.length, w = Math.min(passo * 0.62, 11), base = y + altura + 5, pular = Math.ceil(barras.length / 16);
      barras.forEach((b, i) => {
        const cx = M + passo * (i + 0.5), h = (altura * b.leads) / max;
        if (b.leads) { fill(i === pico ? BLUE : GREY); const r = Math.min(1, h / 2, w / 2); pdf.roundedRect(cx - w / 2, base - h, w, h, r, r, "F"); pdf.rect(cx - w / 2, base - h + r, w, h - r, "F"); }
        if (barras.length <= 20 || i === pico) { set(INK, 10, "bold"); text(int(b.leads), cx, base - h - 1.8, "center"); }
        if (i % pular === 0) { set(MUTED, 8.5); text(b.rotulo, cx, base + 5, "center"); }
      });
      pdf.setDrawColor(...GREY); pdf.setLineWidth(0.3); pdf.line(M, base, W - M, base);
      y = base + 19;
    }

    // ---------- Idade ----------
    const idades = estrategia?.idades ?? [];
    if (idades.length) {
      const max = Math.max(...idades.map(i => i.leads), 1), melhor = idades.reduce((a, b) => (b.leads > a.leads ? b : a));
      const faixa = (f: string) => f.replace("-", " a ").replace("65+", "65 ou mais").replace(/unknown/i, "Sem idade");
      secao(melhor.leads ? `O público de ${faixa(melhor.faixa)} anos trouxe mais leads` : "Investimento por idade", melhor.leads ? `${qtd(melhor.leads, "lead", "leads")} a ${money(melhor.investimento / melhor.leads)}.` : "", idades.length * 9 + 6);
      set(MUTED, 9); text("Leads", M + 28, y); text("Investimento", M + 148, y, "right"); text("Custo por lead", W - M, y, "right"); y += 3;
      idades.forEach(i => {
        const w = (80 * i.leads) / max;
        set(INK, 10.5, "bold"); text(faixa(i.faixa), M, y + 5);
        if (i.leads) bar(M + 28, y + 1, w, 5.4, i === melhor ? BLUE : GREY);
        text(int(i.leads), M + 30 + w, y + 5);
        set(INK, 10); text(money(i.investimento), M + 148, y + 5, "right"); text(i.leads ? money(i.investimento / i.leads) : "-", W - M, y + 5, "right");
        y += 9;
      });
      y += 13;
    }

    // ---------- Próximos passos ----------
    const passos = proximosPassos(data);
    if (passos.length) {
      set(INK, 11);
      const blocos = passos.map(p => wrap(`${p.forte}${p.resto}`, CW - 13));
      secao("Próximos passos", "", blocos.reduce((s, b) => s + b.length * 5.2 + 7, 0));
      blocos.forEach((b, i) => {
        rule(y); fill(INK); pdf.circle(M + 3.4, y + 6, 3.4, "F");
        set(WHITE, 9.5, "bold"); text(String(i + 1), M + 3.4, y + 7.2, "center");
        set(INK, 11); pdf.text(b, M + 12, y + 7.3);
        y += b.length * 5.2 + 7;
      });
      y += 10;
    }

    // ---------- Fontes ----------
    set(MUTED, 9);
    const fontes = [
      `Meta Ads: ${trafego.accountName ? `conta ${trafego.accountName}, ` : ""}${br(trafego.since)} a ${br(trafego.until)}.`,
      ...(crm ? [
        `CRM Genesy: ${crm.pipelines.map(p => p.nome).join(", ")}. Entram os leads destas campanhas que chegaram no período; a etapa é a de ${br(trafego.generatedAt)}.`,
        ...(crm.leads !== m.leads ? [`A Meta registra ${qtd(m.leads, "lead", "leads")} e o CRM, ${int(crm.leads)}. A diferença pode vir de cadastros repetidos, leads apagados ou de outra pipeline.`] : []),
      ] : []),
      ...(retorno?.origem === "informado" ? [`Vendas informadas pela equipe na geração do relatório${crm ? `; no CRM ${crm.vendas === 1 ? "consta" : "constam"} ${int(crm.vendas)}` : ""}.`] : []),
      ...(retorno?.vgv ? ["ROAS sobre a comissão: comissão dividida pelo investimento em anúncios."] : []),
    ].flatMap(f => wrap(f, CW));
    espaco(fontes.length * 4.4 + 7);
    set(MUTED, 9, "bold"); text("Fontes e critérios", M, y); y += 5;
    set(MUTED, 9); pdf.text(fontes, M, y);
  }

  // ---------- Rodapé ----------
  const paginas = pdf.getNumberOfPages();
  for (let p = 1; p <= paginas; p += 1) {
    pdf.setPage(p); rule(H - 13);
    set(MUTED, 8); text(`GENESY · ${crm ? "Meta Ads e CRM Genesy" : "Meta Ads"} · ${br(trafego.since)} a ${br(trafego.until)}${genesy ? " · Uso interno" : ""}`, M, H - 8);
    text(`${p}/${paginas}`, W - M, H - 8, "right");
  }
  return pdf;
}

/** Recorta a imagem na proporção do topo e escurece para o texto branco continuar legível. */
export async function prepararCapa(src: string, alturaMm: number, foto: boolean): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1400; canvas.height = Math.round((1400 * alturaMm) / W);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível preparar a capa");
  const escala = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
  const w = img.naturalWidth * escala, h = img.naturalHeight * escala;
  ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  const g = ctx.createLinearGradient(0, 0, canvas.width, 0);
  g.addColorStop(0, foto ? "rgba(8,10,12,.92)" : "rgba(8,10,12,.8)"); g.addColorStop(0.55, foto ? "rgba(8,10,12,.7)" : "rgba(8,10,12,.45)"); g.addColorStop(1, foto ? "rgba(8,10,12,.3)" : "rgba(8,10,12,.1)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.86);
}

export async function createPerformanceReportPdfBlob(data: PerformanceReportData, fotoDeCapa: string | null) {
  const altura = alturaDaCapa(data);
  const [assets, capa] = await Promise.all([
    loadTrafficReportAssets(),
    prepararCapa(fotoDeCapa ?? "/bg-genesy-dark.png", altura, Boolean(fotoDeCapa)).catch(() => null),
  ]);
  return createPerformanceReportPdf(data, { ...assets, capa }).output("blob");
}
