import { describe, expect, it } from "vitest";
import { montarMercado, origemDoComprador, publicoDaCampanha, resumirTrafego, resumirVgv, temperaturaBairros, type LinhaIndicador } from "../agregacao";
import { faltandoNoPublico, lerCamposInteligencia, chaveLugar } from "../campos-venda";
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

describe("temperaturaBairros", () => {
  const b = (nome: string, valorizacao: number | null, unidades: number | null = null) => ({ nome, chave: chaveLugar(nome), cidade: "João Pessoa", m2: 1, valorizacao, unidades, periodoPreco: null, periodoVendas: null });

  it("vai de 0 a 100 pela valorização e dá bônus a quem mais vende", () => {
    const t = temperaturaBairros([b("A", 3), b("B", 10), b("C", 20), b("D", null, 99)]);
    expect(t.get("a")).toBe(0);
    expect(t.get("c")).toBe(100);
    expect(t.get("b")).toBe(50);
    expect(t.has("d")).toBe(false);
    const comVenda = temperaturaBairros([b("A", 3, 10), b("B", 10), b("C", 20)]);
    expect(comVenda.get("a")).toBe(15);
  });

  it("soma até 10 pontos pela demanda vista no VGV dos clientes", () => {
    const t = temperaturaBairros([b("A", 3), b("B", 10), b("C", 20)], new Map([["b", 4], ["a", 2]]));
    expect(t.get("b")).toBe(60);
    expect(t.get("a")).toBe(5);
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
        { campaign_id: "c3", spend: 50, leads: 0, messaging_results: { total: 25 } },
        { campaign_id: "c4", spend: 80, leads: 0, messaging_results: null },
      ],
    });
    expect(r.investimento).toBe(530);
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
