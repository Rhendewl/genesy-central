import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PerformanceReportData } from "@/types/performance-report";
import { agruparDias, chaveCampanha, montarCrm, montarCriativos, montarRetorno, type EtapaRel, type LeadRel } from "../performance-report";
import { createPerformanceReportPdf } from "../performance-report-pdf";
import { aggregateTrafficReport } from "../traffic-report";

const NOMES = ["Novo Lead", "Primeiro Contato", "Contato Estabelecido", "Em Qualificação", "Reunião Agendada", "Reunião Realizada", "Reserva Comercial", "No-Show", "Declinou", "Venda Realizada"];
const etapas = (p: string, nomes = NOMES): EtapaRel[] => nomes.map((name, i) => ({ id: `${p}-${name}`, pipeline_id: p, name, order_index: i, is_won: /Venda/.test(name), is_lost: false }));
let seq = 0;
const lead = (p: string, etapa: string, extra: Partial<LeadRel> = {}): LeadRel => { const id = `l${++seq}`; return { id, canonical_lead_id: id, pipeline_id: p, stage_id: `${p}-${etapa}`, ad_name: null, deal_value: 0, ...extra }; };
const varios = (qtd: number, p: string, etapa: string, extra: Partial<LeadRel> = {}) => Array.from({ length: qtd }, () => lead(p, etapa, extra));

describe("cruzamento com o CRM", () => {
  it("conta até onde cada lead chegou; no-show e perda não contam como avanço", () => {
    const l = [lead("a", "Novo Lead"), lead("a", "No-Show"), lead("a", "Declinou"), lead("a", "Reserva Comercial"), lead("a", "Venda Realizada", { deal_value: "350000" })];
    const { crm } = montarCrm({ pipelines: [{ id: "a", nome: "Alex" }], etapas: etapas("a"), leads: l, movs: [{ lead_id: l[1].id, stage_id: "a-Reunião Agendada" }] });
    const total = (c: string) => crm.marcos.find(m => m.chave === c)?.total;
    expect([total("leads"), total("contatados"), total("reuniao_agendada"), total("reuniao_realizada"), total("reservas"), total("vendas")]).toEqual([5, 3, 3, 2, 2, 1]);
    expect(crm).toMatchObject({ vendas: 1, reservas: 1, valorVendido: 350000, vendasSemValor: 0, semContato: 1 });
    expect(crm.funil.map(f => f.rotulo)).not.toContain("No-Show");
  });

  it("soma várias pipelines sem repetir o lead copiado, ficando com a cópia que mais avançou", () => {
    const original = lead("a", "Novo Lead");
    const copia = lead("b", "Reunião Agendada", { canonical_lead_id: original.id });
    const { crm } = montarCrm({ pipelines: [{ id: "a", nome: "Simone" }, { id: "b", nome: "Diogo" }], etapas: [...etapas("a"), ...etapas("b")], leads: [original, copia, lead("a", "Primeiro Contato")], movs: [] });
    expect(crm.leads).toBe(2);
    expect(crm.pipelines.map(p => [p.nome, p.leads, p.reunioes])).toEqual([["Simone", 1, 0], ["Diogo", 1, 1]]);
  });

  it("usa os marcos quando as pipelines têm etapas diferentes", () => {
    const curta = etapas("b", ["Entrada", "Em atendimento", "Visita agendada", "Venda"]);
    const { crm } = montarCrm({ pipelines: [{ id: "a", nome: "A" }, { id: "b", nome: "B" }], etapas: [...etapas("a"), ...curta], leads: [lead("a", "Reserva Comercial"), lead("b", "Visita agendada"), lead("b", "Entrada")], movs: [] });
    expect(crm.funil).toEqual(crm.marcos);
    expect(crm.marcos.map(m => m.total)).toEqual([3, 2, 2, 2, 1, 1, 0]);
  });

  it("venda desfeita não infla o funil", () => {
    const l = lead("a", "Primeiro Contato");
    const { crm } = montarCrm({ pipelines: [{ id: "a", nome: "A" }], etapas: etapas("a"), leads: [l], movs: [{ lead_id: l.id, stage_id: "a-Venda Realizada" }] });
    expect(crm.vendas).toBe(0);
    expect(crm.marcos.find(m => m.chave === "reservas")?.total).toBe(0);
  });

  it("reconhece o nome da campanha vindo de link e cruza o criativo pelo nome do anúncio", () => {
    expect(chaveCampanha("[E-BOOK+TURBINAR]+-+[LEADS+JP]")).toBe(chaveCampanha("[E-book turbinar] - [Leads JP]"));
    const c = montarCriativos([{ nome: "VD 01", spend: 100, leads: 2, impressions: 1000, link_clicks: 10 }, { nome: "vd 01", spend: 50, leads: 3, impressions: 1000, link_clicks: 10 }, { nome: "VD 02", spend: 10, leads: 0, impressions: 10, link_clicks: 0 }], [{ ad_name: "VD 01", reuniao: true, reserva: false, venda: true }]);
    expect(c[0]).toMatchObject({ nome: "VD 01", investimento: 150, leads: 5, ctr: 1, reunioes: 1, vendas: 1 });
    expect(c[1].leads).toBe(0);
  });

  it("mantém os dias sem investimento e agrupa períodos longos", () => {
    expect(agruparDias([{ data: "2026-12-01", investimento: 1, leads: 1 }, { data: "2026-12-04", investimento: 1, leads: 2 }]).barras.map(b => b.leads)).toEqual([1, 0, 0, 2]);
    const longo = agruparDias(Array.from({ length: 60 }, (_, i) => ({ data: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), investimento: 1, leads: 1 })));
    expect(longo.porSemana).toBe(true);
    expect(longo.barras.reduce((s, b) => s + b.leads, 0)).toBe(60);
  });
});

describe("retorno sobre o investimento", () => {
  const crm = { vendas: 1, valorVendido: 300000, vendasSemValor: 0 };
  it("usa o CRM, calcula a comissão e o ROAS sobre ela", () => {
    expect(montarRetorno({ investimento: 1000, crm, informado: null, comissaoPct: 4 })).toMatchObject({ vendas: 1, vgv: 300000, comissao: 12000, roas: 12, roasVgv: 300, origem: "crm" });
  });
  it("o que foi digitado substitui o CRM, sem somar", () => {
    expect(montarRetorno({ investimento: 1000, crm, informado: { vendas: 2, vgv: 700000 }, comissaoPct: 5 })).toMatchObject({ vendas: 2, vgv: 700000, comissao: 35000, origem: "informado" });
    // Só a quantidade, diferente da do CRM: não dá para usar o valor de lá.
    expect(montarRetorno({ investimento: 1000, crm, informado: { vendas: 2, vgv: 0 }, comissaoPct: 5 })).toMatchObject({ vendas: 2, vgv: 0, roas: 0 });
  });
  it("sem venda ou com zero digitado não há retorno; sem investimento o ROAS é zero", () => {
    expect(montarRetorno({ investimento: 1000, crm: null, informado: null, comissaoPct: 5 })).toBeNull();
    expect(montarRetorno({ investimento: 1000, crm, informado: { vendas: 0, vgv: 0 }, comissaoPct: 5 })).toBeNull();
    expect(montarRetorno({ investimento: 0, crm, informado: null, comissaoPct: 5 })?.roas).toBe(0);
  });
});

const dir = process.env.PREVIA_PDF;
const png = (cor: string) => { // logo igual à do navegador, só quando a prévia é pedida
  if (!dir) return `data:image/png;base64,${readFileSync("public/brand/verified-badge.png").toString("base64")}`;
  execFileSync("python3", [`${dir}/logo.py`, cor, `${dir}/logo-${cor}.png`]);
  return `data:image/png;base64,${readFileSync(`${dir}/logo-${cor}.png`).toString("base64")}`;
};
const assets = (capa: string | null) => ({ logoDark: png("111417"), logoLight: png("ffffff"), lightFont: readFileSync("public/brand/tt-firs-neue-light.ttf").toString("base64"), mediumFont: readFileSync("public/brand/tt-firs-neue-medium.ttf").toString("base64"), capa });

function mova(versao: "cliente" | "genesy"): PerformanceReportData {
  const alex = etapas("a");
  const ad = (n: string) => ({ ad_name: `VD ALEX PRAIA - ${n}` });
  const leads = [...varios(5, "a", "Novo Lead"), ...varios(42, "a", "Primeiro Contato", ad("02")), ...varios(8, "a", "Contato Estabelecido"), ...varios(15, "a", "Em Qualificação"), ...varios(4, "a", "Reunião Agendada", ad("03")), ...varios(1, "a", "Reunião Realizada"), ...varios(1, "a", "Reserva Comercial", ad("02")), ...varios(1, "a", "Venda Realizada", { ...ad("05"), deal_value: 350000 }), ...varios(2, "a", "Declinou")];
  const { crm, porLead } = montarCrm({ pipelines: [{ id: "a", nome: "Alex | Closer CRM" }], etapas: alex, leads, movs: [] });
  const criativos = [["02", 258.11, 25, 8635, 59], ["03", 258.56, 19, 6754, 50], ["05", 259.4, 18, 5847, 41], ["04", 258.19, 17, 5973, 44], ["01", 71.22, 2, 1270, 8]] as const;
  const dias = [23.17, 184.54, 116.82, 136.26, 131.94, 125.88, 108.84, 101.21, 133.53, 43.29], ls = [2, 15, 6, 11, 10, 9, 8, 10, 8, 2];
  return {
    versao, crm, retorno: montarRetorno({ investimento: 1105.48, crm, informado: null, comissaoPct: 5 }),
    trafego: aggregateTrafficReport({ clientName: "Alex Vieira", accountName: "ALEX VIEIRA | BM", since: "2026-12-12", until: "2026-12-21", generatedAt: "2026-12-22T14:00:00Z", campaigns: [{ id: "c", name: "Mova", status: "pausada" }], metrics: [{ campaign_id: "c", spend: 1105.48, leads: 81, impressions: 28479, reach: 16878, clicks: 202, link_clicks: 202, conversions: 81 }] }),
    estrategia: versao === "cliente" ? null : {
      criativos: montarCriativos(criativos.map(([n, spend, l, impressions, link_clicks]) => ({ nome: `VD ALEX PRAIA - ${n}`, spend, leads: l, impressions, link_clicks })), porLead),
      dias: dias.map((investimento, i) => ({ data: `2026-12-${12 + i}`, investimento, leads: ls[i] })),
      idades: [["25-34", 173.51, 14], ["35-44", 426.47, 29], ["45-54", 372.64, 30], ["55-64", 132.86, 8]].map(([faixa, investimento, l]) => ({ faixa: String(faixa), investimento: Number(investimento), leads: Number(l) })),
    },
  };
}
const textoDe = (pdf: ReturnType<typeof createPerformanceReportPdf>) => (pdf.internal as unknown as { pages: string[][] }).pages.flat().join("\n");
const salvar = (nome: string, pdf: ReturnType<typeof createPerformanceReportPdf>) => { if (dir) writeFileSync(`${dir}/${nome}.pdf`, Buffer.from(pdf.output("arraybuffer"))); };

describe("PDF de resultados", () => {
  const capa = (n: string) => (dir ? `data:image/jpeg;base64,${readFileSync(`${dir}/capa-${n}.jpg`).toString("base64")}` : null);
  it("versão Cliente cabe em uma página e não recebe dados estratégicos", () => {
    const pdf = createPerformanceReportPdf(mova("cliente"), assets(capa("cliente")));
    salvar("cliente", pdf);
    expect(pdf.getNumberOfPages()).toBe(1);
    // Venda só informada: sai do funil, e o relatório continua em uma página. Sem CRM também funciona.
    const fora = mova("cliente"), retorno = montarRetorno({ investimento: 1105.48, crm: fora.crm, informado: { vendas: 2, vgv: 820000 }, comissaoPct: 5 });
    const informado = createPerformanceReportPdf({ ...fora, retorno }, assets(capa("cliente")));
    salvar("informado", informado);
    expect(informado.getNumberOfPages()).toBe(1);
    const semCrm = createPerformanceReportPdf({ ...fora, crm: null, retorno }, assets(capa("cliente")));
    salvar("sem-crm", semCrm);
    expect(semCrm.getNumberOfPages()).toBe(1);
    // Mesmo que os dados estratégicos cheguem, a versão Cliente não desenha nada deles.
    const vazado = { ...mova("cliente"), estrategia: mova("genesy").estrategia };
    expect(textoDe(createPerformanceReportPdf(vazado, assets(null)))).toBe(textoDe(createPerformanceReportPdf(mova("cliente"), assets(null))));
  });
  it("versão Genesy traz tudo em poucas páginas", () => {
    const pdf = createPerformanceReportPdf(mova("genesy"), assets(capa("genesy")));
    salvar("genesy", pdf);
    expect(pdf.getNumberOfPages()).toBe(4);
  });
  it("aguenta três pipelines, vários empreendimentos, nomes longos e nenhum resultado", () => {
    const base = mova("genesy"), nomes = ["Simone Dotta | Remax Colmeia", "Diogo | Remax Colmeia", "Thiago Targino | Remax Colmeia"];
    const leads = [...varios(30, "p0", "Primeiro Contato"), ...varios(56, "p1", "Primeiro Contato"), ...varios(12, "p2", "Novo Lead")];
    const { crm } = montarCrm({ pipelines: nomes.map((nome, i) => ({ id: `p${i}`, nome })), etapas: nomes.flatMap((_, i) => etapas(`p${i}`)), leads, movs: [] });
    const campanhas = ["Ora", "Pent Haus", "Origami"].map((name, i) => ({ id: `c${i}`, name, status: "ativa" }));
    const trafego = aggregateTrafficReport({ clientName: "RE/MAX Colmeia", since: "2026-11-22", until: "2026-12-21", generatedAt: "2026-12-22T14:00:00Z", campaigns: campanhas, metrics: campanhas.map((c, i) => ({ campaign_id: c.id, spend: 1102 - i * 300, leads: 62 - i * 21, impressions: 1000, reach: 900, clicks: 20, conversions: 0 })) });
    const criativos = Array.from({ length: 14 }, (_, i) => ({ nome: `[ESTÁTICO] Fachada com preço e entrada facilitada, versão ${i + 1}`, investimento: 100 + i, leads: i > 11 ? 0 : 12 - i, ctr: 1, reunioes: 0, reservas: 0, vendas: 0 }));
    for (const versao of ["cliente", "genesy"] as const) {
      const pdf = createPerformanceReportPdf({ versao, crm, trafego, retorno: null, estrategia: { ...base.estrategia!, criativos, idades: [] } }, assets(capa(`padrao-${versao}`)));
      salvar(`colmeia-${versao}`, pdf);
      expect(pdf.getNumberOfPages()).toBeLessThanOrEqual(versao === "cliente" ? 2 : 7);
    }
    expect(createPerformanceReportPdf({ ...base, crm: null }, assets(null)).getNumberOfPages()).toBeGreaterThan(1);
    expect(createPerformanceReportPdf({ ...base, versao: "cliente", estrategia: null, retorno: null, crm: montarCrm({ pipelines: [{ id: "a", nome: "A" }], etapas: [], leads: [], movs: [] }).crm }, assets(null)).getNumberOfPages()).toBe(1);
  });
});
