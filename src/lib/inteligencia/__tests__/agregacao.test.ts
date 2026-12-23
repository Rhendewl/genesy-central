import { describe, expect, it } from "vitest";
import { montarMercado, origemDoComprador, publicoDaCampanha, resumirTrafego, resumirVgv, temperaturaBairros, termometroBairros, type LinhaIndicador } from "../agregacao";
import { faltandoNoPublico, lerCamposInteligencia } from "../campos-venda";
import { marketingPermissionForPath } from "@/lib/module-permissions";

const linha = (over: Partial<LinhaIndicador>): LinhaIndicador => ({
  city: "João Pessoa", neighborhood: null, metric: "m2_anunciado", dimension: null, value: 1, unit: "brl_m2",
  reference_month: "2026-08-01", period_label: "ago/2026", source: "fipezap", source_label: "FipeZAP", source_url: null, notes: null, ...over,
});

describe("montarMercado", () => {
  const rows = [
    linha({ value: 8387 }),
    linha({ value: 7965, reference_month: "2026-02-01", period_label: "fev/2026" }),
    linha({ metric: "valorizacao_12m", value: 8.12, unit: "pct" }),
    linha({ neighborhood: "Manaíra", value: 8924 }),
    linha({ neighborhood: "Manaíra", metric: "valorizacao_12m", value: "9.9", unit: "pct" }),
    linha({ neighborhood: "Manaíra", metric: "unidades_vendidas", value: 49, unit: "unidades", reference_month: "2026-09-01", period_label: "set/2026", source: "creci_360", source_label: "Creci" }),
    linha({ metric: "participacao_tipologia", dimension: "studio", value: 22.67, unit: "pct", source: "creci_360", source_label: "Creci" }),
    linha({ city: "Cabedelo", metric: "unidades_vendidas", value: 72, unit: "unidades", source: "creci_360", source_label: "Creci" }),
  ];
  const m = montarMercado(rows);

  it("usa o número mais recente da cidade e monta o histórico em ordem", () => {
    expect(m.joaoPessoa.m2?.valor).toBe(8387);
    expect(m.joaoPessoa.valorizacao?.valor).toBe(8.12);
    expect(m.joaoPessoa.historico.map((h) => h.valor)).toEqual([7965, 8387]);
    expect(m.cabedelo.unidades?.valor).toBe(72);
  });

  it("junta preço, valorização e vendas do mesmo bairro", () => {
    expect(m.bairros).toHaveLength(1);
    expect(m.bairros[0]).toMatchObject({ nome: "Manaíra", chave: "manaira", m2: 8924, valorizacao: 9.9, unidades: 49, periodoVendas: "set/2026" });
  });

  it("separa participações e lista as fontes", () => {
    expect(m.participacoes).toEqual([expect.objectContaining({ dimensao: "studio", valor: 22.67 })]);
    expect(m.fontes.map((f) => f.rotulo).sort()).toEqual(["Creci", "FipeZAP"]);
  });
});

describe("termometroBairros", () => {
  // Números reais de dez/2026: FipeZAP venda (nov) e locação (out), Creci 360° (mai a out).
  const fipe: Array<[string, number, number]> = [["Cabo Branco", 12424, 4.3], ["Jardim Oceania", 11028, 10.4], ["Altiplano Cabo Branco", 10776, 13.1], ["Brisamar", 9441, 9.3], ["Manaíra", 9054, 9.9], ["Aeroclube", 9012, 15.4], ["Bessa", 8546, 9.2], ["Jardim Cidade Universitária", 5966, 14.4], ["Torre", 5715, 5.5], ["Portal do Sol", 5682, 6.0]];
  const aluguel: Array<[string, number]> = [["Cabo Branco", 62.9], ["Jardim Oceania", 56.4], ["Altiplano Cabo Branco", 55.9], ["Bessa", 55.7], ["Manaíra", 55.1], ["Miramar", 49.7], ["Aeroclube", 49.2], ["Portal do Sol", 43.6], ["Bancários", 36.8], ["Jardim Cidade Universitária", 33.1]];
  const vendas: Array<[string, string, number]> = [
    ["2026-05", "Altiplano Cabo Branco", 46], ["2026-05", "Bessa", 27], ["2026-05", "Jardim Oceania", 24], ["2026-05", "Cabo Branco", 17],
    ["2026-06", "Jardim Oceania", 60], ["2026-06", "Altiplano Cabo Branco", 53], ["2026-06", "Aeroclube", 46], ["2026-06", "Cabo Branco", 44],
    ["2026-08", "Manaíra", 67], ["2026-08", "Jardim Oceania", 38], ["2026-08", "Aeroclube", 33], ["2026-08", "Altiplano Cabo Branco", 31],
    ["2026-09", "Altiplano Cabo Branco", 51], ["2026-09", "Manaíra", 49], ["2026-09", "Jardim Oceania", 35],
    ["2026-10", "Altiplano Cabo Branco", 66], ["2026-10", "Bessa", 48], ["2026-10", "Jardim Oceania", 44], ["2026-10", "Manaíra", 34], ["2026-10", "Cabo Branco", 24],
    ["2025-12", "Torre", 90],
  ];
  const rows = [
    ...fipe.flatMap(([n, m2, v]) => [linha({ neighborhood: n, value: m2, reference_month: "2026-11-01" }), linha({ neighborhood: n, metric: "valorizacao_12m", value: v, unit: "pct", reference_month: "2026-11-01" })]),
    ...aluguel.map(([n, a]) => linha({ neighborhood: n, metric: "aluguel_m2", value: a, reference_month: "2026-10-01" })),
    ...vendas.map(([mes, n, u]) => linha({ neighborhood: n, metric: "unidades_vendidas", value: u, unit: "unidades", reference_month: `${mes}-01`, source: "creci_360" })),
    ...[["Cabo Branco", 144], ["Altiplano Cabo Branco", 85], ["Bessa", 47], ["Manaíra", 40]].map(([n, u]) => linha({ neighborhood: String(n), metric: "lancamentos", value: Number(u), unit: "unidades", reference_month: "2026-09-01", source: "creci_360" })),
  ];
  const m = montarMercado(rows);
  const t = termometroBairros(m.bairros);
  const nota = (chave: string) => t.get(chave)?.t ?? -1;

  it("monta média de vendas na janela de 6 meses, aluguel e lançamentos", () => {
    const alt = m.bairros.find((b) => b.chave === "altiplano-cabo-branco")!;
    expect(alt).toMatchObject({ unidades: 66, periodoVendas: "ago/2026", mesesComVendas: 5, mesesReportados: 5, vendasMedia: 49.4, aluguel: 55.9, lancamentos: 85 });
    expect(m.bairros.find((b) => b.chave === "torre")).toMatchObject({ vendasMedia: null, mesesComVendas: 0 });
  });

  it("Cabo Branco fica quente: valorização mais baixa, mas lidera preço, aluguel e lançamentos", () => {
    const cb = t.get("cabo-branco")!;
    expect(cb.sinais).toMatchObject({ preco: 100, aluguel: 100, lancamentos: 100, valorizacao: 0 });
    expect(cb.t).toBeGreaterThanOrEqual(60);
  });

  it("ordena os líderes e deixa a periferia fria", () => {
    expect(nota("altiplano-cabo-branco")).toBeGreaterThanOrEqual(80);
    expect(nota("altiplano-cabo-branco")).toBeGreaterThan(nota("cabo-branco"));
    expect(nota("jardim-oceania")).toBeGreaterThan(nota("bessa"));
    expect(nota("torre")).toBeLessThan(25);
    expect(nota("portal-do-sol")).toBeLessThan(25);
  });

  it("com pouco dado puxa para o meio e informa a cobertura", () => {
    const miramar = t.get("miramar")!;
    expect(miramar.cobertura).toBe(0.15);
    expect(miramar.t).toBeGreaterThan(40);
    expect(miramar.t).toBeLessThan(60);
  });

  it("soma até 6 pontos pelas vendas dos clientes Genesy", () => {
    const com = termometroBairros(m.bairros, new Map([["torre", 3], ["bessa", 1]]));
    expect(com.get("torre")!.t - nota("torre")).toBe(6);
    expect(com.get("torre")!.bonusGenesy).toBe(6);
    expect(com.get("bessa")!.bonusGenesy).toBe(2);
  });

  it("temperaturaBairros devolve só a nota", () => {
    expect(temperaturaBairros(m.bairros).get("cabo-branco")).toBe(nota("cabo-branco"));
  });
});

describe("resumirVgv", () => {
  it("conta só as vendas com os campos novos e calcula o m² real", () => {
    const r = resumirVgv([
      { sale_value: 500000, sale_date: "2026-11-01", property_type: "studio", neighborhood: "Manaíra", property_city: "João Pessoa", private_area_m2: 50, buyer_state: "SP", purchase_purpose: "investir_temporada", buyer_age: 40 },
      { sale_value: "900000", sale_date: "2026-11-02", property_type: "dois_quartos", neighborhood: "MANAIRA", private_area_m2: 90, buyer_state: "PB", buyer_age: 50 },
      { sale_value: 300000, sale_date: "2026-11-03", buyer_country: "Portugal", lead_channel: "anuncio_formulario" },
      { sale_value: 100000, sale_date: "2026-11-04" },
    ]);
    expect(r.totalVendas).toBe(4);
    expect(r.comDados).toBe(3);
    expect(r.vgvTotal).toBe(1800000);
    expect(r.idadeMedia).toBe(45);
    expect(r.porBairro).toEqual([expect.objectContaining({ rotulo: "Manaíra", vendas: 2, m2Medio: 10000 })]);
    expect(r.origem.map((o) => [o.chave, o.vendas])).toEqual(expect.arrayContaining([["outros_estados", 1], ["paraiba", 1], ["exterior", 1]]));
    expect(r.porTipologia.find((t) => t.chave === "studio")?.rotulo).toBe("Studio");
  });

  it("classifica a origem do comprador", () => {
    expect(origemDoComprador({ buyer_state: "PB", buyer_country: "Brasil", buyer_city: null })).toBe("paraiba");
    expect(origemDoComprador({ buyer_state: "SP", buyer_country: null, buyer_city: null })).toBe("outros_estados");
    expect(origemDoComprador({ buyer_state: null, buyer_country: "Portugal", buyer_city: "Lisboa" })).toBe("exterior");
    expect(origemDoComprador({ buyer_state: null, buyer_country: null, buyer_city: "Recife" })).toBeNull();
  });
});

describe("tráfego", () => {
  it("lê o público pelo nome da campanha", () => {
    expect(publicoDaCampanha("[ORA] - [PT / EUA/ UK] - [13/11/26] - [LEADS FORM] - Vídeo")).toBe("exterior");
    expect(publicoDaCampanha("[LIVE PARK] - [PORT] - [22/11/2026] - [ESCALA]")).toBe("exterior");
    expect(publicoDaCampanha("[LIVE PARK] - [BR + EU] - [03/12/2026]")).toBe("misto");
    expect(publicoDaCampanha("[REMARKETING] - [VIDEO VIEW 75%] - VDS GABRIEL")).toBe("remarketing");
    expect(publicoDaCampanha("[ECO LANAI] - [19/11/26] - [LEADS FORM] - Estáticos")).toBe("brasil");
  });

  it("compara formatos só entre campanhas de formulário e separa o direct", () => {
    const r = resumirTrafego({
      campanhas: [{ id: "c1", name: "[A] - [LEADS FORM] - Estáticos", objective: "leads" }, { id: "c2", name: "[B] - [PORTUGAL] - Vídeos", objective: "leads" }, { id: "c3", name: "[C] - [ENG DIRECT] - Reels", objective: "engajamento" }, { id: "c4", name: "[PERFIL] - POSTS", objective: "trafego" }],
      anuncios: [{ id: "a1", campaign_id: "c1", formato: "imagem" }, { id: "a2", campaign_id: "c2", formato: "video" }, { id: "a3", campaign_id: "c3", formato: "video" }],
      metricasAnuncio: [{ ad_id: "a1", spend: 100, leads: 10, conversas: 0, resultados: 10 }, { ad_id: "a2", spend: "300", leads: 10, conversas: 0, resultados: 10 }, { ad_id: "a3", spend: 50, leads: 0, conversas: 25, resultados: 25 }],
      metricasCampanha: [
        { campaign_id: "c1", spend: 100, leads: 10, messaging_results: null },
        { campaign_id: "c2", spend: 300, leads: 10, messaging_results: null },
        { campaign_id: "c3", spend: 50, leads: 25, messaging_results: { total: 25 } },
        { campaign_id: "c4", spend: 80, leads: 0, messaging_results: null },
      ],
    });
    expect(r.investimento).toBe(530);
    // As 25 conversas já vêm dentro de leads: 20 formulários + 25 conversas = 45, não 70.
    expect([r.leads, r.conversas, r.custoPorLead]).toEqual([20, 25, 11.78]);
    expect(r.porFormato.map((f) => [f.rotulo, f.custo])).toEqual([["Estático", 10], ["Vídeo e reels", 30]]);
    expect(r.direct).toMatchObject({ gasto: 50, resultados: 25, custo: 2 });
    expect(r.porPublico.map((p) => [p.chave, p.custo])).toEqual([["exterior", 30], ["brasil", 10]]);
    expect(r.campanhasConversa[0]).toMatchObject({ chave: "c3", custo: 2 });
  });
});

describe("campos da venda", () => {
  it("valida as opções e completa o país quando há UF", () => {
    const c = lerCamposInteligencia({ property_type: "studio", buyer_state: "sp", private_area_m2: "68,5", buyer_age: "41" });
    expect(c).toMatchObject({ property_type: "studio", buyer_state: "SP", buyer_country: "Brasil", private_area_m2: 68.5, buyer_age: 41 });
    expect(() => lerCamposInteligencia({ property_type: "mansao" })).toThrow(/tipologia/);
    expect(() => lerCamposInteligencia({ buyer_state: "XX" })).toThrow(/UF/);
    expect(() => lerCamposInteligencia({ buyer_age: 12 })).toThrow(/idade/);
  });

  it("aponta o primeiro obrigatório que falta no formulário público", () => {
    expect(faltandoNoPublico(lerCamposInteligencia({}))).toBe("a tipologia do imóvel");
    expect(faltandoNoPublico(lerCamposInteligencia({ property_type: "casa", construction_stage: "pronto", buyer_city: "Recife", purchase_purpose: "morar", payment_method: "a_vista", lead_channel: "indicacao" }))).toBeNull();
  });

  it("protege a rota do módulo pela permissão nova", () => {
    expect(marketingPermissionForPath("/marketing/inteligencia")).toBe("marketing.inteligencia");
  });
});

describe("edição parcial da venda", () => {
  it("só devolve os campos novos que vieram no corpo", async () => {
    const { lerCamposPresentes } = await import("../campos-venda");
    expect(lerCamposPresentes({ sale_value: 1 })).toEqual({});
    expect(lerCamposPresentes({ property_type: "casa", buyer_state: "SP" })).toEqual({ property_type: "casa", buyer_state: "SP", buyer_country: "Brasil" });
  });
});
