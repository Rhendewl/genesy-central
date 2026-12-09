import { describe, expect, it } from "vitest";
import {
  calcularInvestimento,
  DIAG_VAZIO,
  diagnosticar,
  lerNumeroBR,
  normalizarDados,
  normalizarDiag,
  normalizarEdicoes,
  ritmoVendas,
  faixaVendas,
  brlCurto,
  retornoVenda,
  herdarImagens,
  preencher,
  proximaSegunda,
  PREMISSAS_PADRAO,
  urlSegura,
} from "../calc";

describe("calcularInvestimento", () => {
  it("calcula integral, economia e parcelas sem juros", () => {
    const r = calcularInvestimento({ mensal: 3500, desconto: 15, meses: 4, parcelas: 5 });
    expect(r.totalMensal).toBe(14000);
    expect(r.integral).toBe(11900);
    expect(r.economia).toBe(2100);
    expect(r.parcela).toBe(2380);
  });

  it("não aceita desconto acima de 90% nem parcelas zeradas", () => {
    const r = calcularInvestimento({ mensal: 1000, desconto: 150, meses: 4, parcelas: 0 });
    expect(r.desconto).toBe(90);
    expect(r.parcelas).toBe(1);
  });
});

describe("diagnosticar", () => {
  it("sem respostas não gera nota nem problemas", () => {
    const r = diagnosticar(DIAG_VAZIO);
    expect(r.nota).toBeNull();
    expect(r.problemas).toHaveLength(0);
    expect(r.perdaMes).toBeNull();
  });

  it("aponta verba em leads sem perfil e custo por lead qualificado", () => {
    const r = diagnosticar({ ...DIAG_VAZIO, investimento: 10000, leads: 200, qualificados: 3 });
    expect(r.custoPorLead).toBe(50);
    expect(r.custoPorLeadQualificado).toBeCloseTo(166.67, 1);
    expect(r.verbaSemPerfil).toBe(7000);
    expect(r.problemas[0].titulo).toBe("70% dos leads não têm perfil para comprar");
    expect(r.problemas[0].gravidade).toBe(3);
  });

  it("ordena problemas críticos primeiro e calcula vendas na mesa", () => {
    const r = diagnosticar({
      ...DIAG_VAZIO,
      qualificados: 6,
      resposta: "24h",
      tentativas: "2-3",
      registro: "planilha",
      vendas: 2,
      ticket: 400000,
    });
    expect(r.problemas[0].gravidade).toBe(3);
    expect(r.problemas.every((p, i, arr) => i === 0 || arr[i - 1].gravidade >= p.gravidade)).toBe(true);
    expect(r.vgvAtual).toBe(800000);
    const mult = 1.25 * 1.12 * 1.05;
    expect(r.multiplicador).toBeCloseTo(mult, 5);
    expect(r.perdaMes).toBeCloseTo(800000 * (mult - 1), 2);
  });

  it("respeita o teto do multiplicador", () => {
    const r = diagnosticar(
      { ...DIAG_VAZIO, qualificados: 1, resposta: "1d", tentativas: "1", registro: "nada", landing: "nao", vendas: 1, ticket: 100000 },
      { ...PREMISSAS_PADRAO, teto: 200 },
    );
    expect(r.multiplicador).toBe(2);
  });

  it("nenhuma venda com investimento vira problema crítico", () => {
    const r = diagnosticar({ ...DIAG_VAZIO, investimento: 5000, vendas: 0 });
    expect(r.problemas.some((p) => p.titulo.startsWith("Nenhuma venda"))).toBe(true);
    expect(r.perdaMes).toBeNull();
  });

  it("com zero vendas estima as vendas possíveis pelos leads de hoje", () => {
    const r = diagnosticar({ ...DIAG_VAZIO, leads: 200, visitas: 5, vendas: 0, ticket: 400000, resposta: "24h" });
    // 200 leads × 5% visitam × 8% fecham = 0,8 venda; × 1,25 = 1 venda possível
    expect(r.vgvAtual).toBe(0);
    expect(r.vgvPotencial).toBeCloseTo(400000, 0);
    expect(r.perdaMes).toBeCloseTo(400000, 0);
  });
});

describe("normalização e textos", () => {
  it("descarta respostas fora das opções", () => {
    const d = normalizarDiag({ resposta: "x", qualificados: 14, leads: "120" });
    expect(d.resposta).toBeNull();
    expect(d.qualificados).toBe(10);
    expect(d.leads).toBe(120);
  });

  it("edições antigas sem revelar recebem o padrão", () => {
    expect(normalizarEdicoes({ textos: {}, fotos: {}, ocultos: [] }).revelar).toContain("virada");
    expect(normalizarEdicoes({ revelar: [] }).revelar).toEqual([]);
  });

  it("guarda imagens dos slides só nos espaços conhecidos e no limite de cada um", () => {
    const e = normalizarEdicoes({
      midias: { criativos: ["https://x.co/1.jpg", "https://x.co/2.jpg", "https://x.co/3.jpg", "https://x.co/4.jpg"], outro: ["https://x.co/a.jpg"], landing: ["javascript:x"] },
    });
    expect(e.midias.criativos).toHaveLength(3);
    expect(e.midias.outro).toBeUndefined();
    expect(e.midias.landing).toBeUndefined();
  });

  it("social media e modelo de origem nos dados", () => {
    const d = normalizarDados({ cliente: "X", social: true, modeloId: "11111111-1111-1111-1111-111111111111" });
    expect(d.social).toBe(true);
    expect(d.modeloId).toBe("11111111-1111-1111-1111-111111111111");
    expect(normalizarDados({ cliente: "X", social: "sim", modeloId: "abc" })).toMatchObject({ social: false, modeloId: null });
  });

  it("só aceita fotos com URL segura", () => {
    const e = normalizarEdicoes({ fotos: { capa: { src: "javascript:alert(1)" }, quem: { src: "https://x.co/a.jpg", lado: "l" } } });
    expect(e.fotos.capa).toBeUndefined();
    expect(e.fotos.quem.lado).toBe("l");
    expect(urlSegura("//evil.com/a")).toBeNull();
  });

  it("lê números no formato brasileiro", () => {
    expect(lerNumeroBR("12.500")).toBe(12500);
    expect(lerNumeroBR("R$ 3.000,50")).toBe(3000.5);
    expect(lerNumeroBR("")).toBeNull();
  });

  it("preenche variáveis e mantém as desconhecidas", () => {
    expect(preencher("Plano {cliente} {x}", { cliente: "Exalt" })).toBe("Plano Exalt {x}");
  });

  it("próxima segunda nunca é hoje", () => {
    expect(proximaSegunda(new Date(2026, 11, 7))).toBe("2026-12-14");
    expect(proximaSegunda(new Date(2026, 11, 2))).toBe("2026-12-07");
  });
});

describe("diagnóstico condicional", () => {
  it("sem tráfego pago ignora as respostas de anúncio e aponta o problema", () => {
    const r = diagnosticar({ ...DIAG_VAZIO, trafego: "nao", investimento: 5000, qualificados: 2, criativosPreco: "nao", leads: 100 });
    expect(r.verbaSemPerfil).toBeNull();
    expect(r.problemas.some((p) => p.titulo === "Nenhum investimento em tráfego pago")).toBe(true);
    expect(r.problemas.some((p) => p.pilar === "criativos")).toBe(false);
  });
  it("sem página própria não conta a medição da página", () => {
    const r = diagnosticar({ ...DIAG_VAZIO, landing: "nao", landingMede: "nao" });
    expect(r.problemas.filter((p) => p.pilar === "landing")).toHaveLength(1);
  });
  it("diagnóstico antigo com verba vira tráfego sim", () => {
    expect(normalizarDiag({ investimento: 3000 }).trafego).toBe("sim");
    expect(normalizarDiag({}).trafego).toBeNull();
  });
});


describe("comissão na oferta", () => {
  it("guarda a % e limita entre 0 e 100", () => {
    expect(normalizarDados({ comissao: 5 }).comissao).toBe(5);
    expect(normalizarDados({ comissao: 150 }).comissao).toBe(100);
    expect(normalizarDados({}).comissao).toBe(0);
  });
  it("a oferta original guarda a comissão", () => {
    expect(normalizarDados({ ofertaOriginal: { mensal: 3000, comissao: 3 } }).ofertaOriginal?.comissao).toBe(3);
  });
});

describe("imagens herdadas do modelo", () => {
  const modelo = normalizarEdicoes({ midias: { criativos: ["https://m/1.jpg", "https://m/2.jpg"], landing: ["https://m/lp.jpg"] }, fotos: { quem: { src: "https://m/f.jpg", lado: "l" } } });
  it("o que a apresentação não definiu vem do modelo", () => {
    const ap = normalizarEdicoes({ midias: { capa: ["https://ig/1.jpg"] }, proprias: ["midia:capa"] });
    const r = herdarImagens(ap, modelo);
    expect(r.midias.criativos).toEqual(["https://m/1.jpg", "https://m/2.jpg"]);
    expect(r.midias.capa).toEqual(["https://ig/1.jpg"]);
    expect(r.fotos.quem?.src).toBe("https://m/f.jpg");
  });
  it("imagem própria e remoção própria não são sobrescritas", () => {
    const ap = normalizarEdicoes({ midias: { criativos: ["https://ap/x.jpg"] }, proprias: ["midia:criativos", "midia:landing"] });
    const r = herdarImagens(ap, modelo);
    expect(r.midias.criativos).toEqual(["https://ap/x.jpg"]);
    expect(r.midias.landing).toBeUndefined();
  });
  it("apresentação antiga: cópia igual à do modelo segue o modelo; diferente é própria", () => {
    const ap = normalizarEdicoes({ midias: { criativos: ["https://m/1.jpg", "https://m/2.jpg"], landing: ["https://ap/lp.jpg"] } });
    const novoModelo = { ...modelo, midias: { ...modelo.midias, criativos: ["https://m/novo.jpg"] } };
    const r = herdarImagens(ap, novoModelo);
    expect(r.midias.landing).toEqual(["https://ap/lp.jpg"]);
    expect(r.proprias).toContain("midia:landing");
  });
});

describe("operação ajustada: funil e média da Genesy", () => {
  const base = { ...DIAG_VAZIO, trafego: "nao" as const, leads: 20, visitas: 1, vendas: 0, ticket: 800000, resposta: "1h" as const, registro: "planilha" as const, landing: "nao" as const };
  it("a operação ajustada não fica presa na taxa de visitas ruim do cliente", () => {
    const r = diagnosticar(base);
    expect(r.taxas?.visitaAjustada).toBe(5);
  });
  it("sem tráfego hoje: 8 a 12 vendas por ano a partir do ajuste (média da Genesy)", () => {
    const r = diagnosticar(base);
    expect(r.vendasPossiveisMin).toBeCloseTo(8 / 12, 5);
    expect(r.vendasPossiveisMax).toBeCloseTo(1, 5);
    expect(faixaVendas(r.vendasPossiveisMin, r.vendasPossiveisMax)).toBe("8 a 12 vendas por ano");
    expect(r.perdaMes).toBeCloseTo(800000 * (10 / 12), 0);
    expect(brlCurto(r.perdaMes ?? 0)).toBe("R$ 667 mil");
  });
  it("sem tráfego, as vendas do anúncio somam às que já existem", () => {
    const r = diagnosticar({ ...base, vendas: 1 });
    expect(r.vendasPossiveisMin).toBeCloseTo(1 + 8 / 12, 5);
  });
  it("operação grande: o funil do próprio cliente vale quando passa da média", () => {
    const r = diagnosticar({ ...DIAG_VAZIO, trafego: "sim", investimento: 10000, leads: 300, qualificados: 3, visitas: 2, vendas: 1, ticket: 600000 });
    expect(r.vendasPossiveisMin).toBeGreaterThan(1);
    expect(r.verbaDesperdicada).toBe(7000);
  });
  it("com tráfego e nenhuma venda, toda a verba é desperdiçada", () => {
    const r = diagnosticar({ ...DIAG_VAZIO, trafego: "sim", investimento: 8000, leads: 200, qualificados: 4, visitas: 3, vendas: 0, ticket: 500000 });
    expect(r.verbaDesperdicada).toBe(8000);
  });
  it("uma venda paga meses de Genesy (comissão para imobiliária, VGV para construtora)", () => {
    expect(retornoVenda({ tipo: "Imobiliária", mensal: 5000 }, 800000)).toEqual({ porComissao: true, valor: 40000, meses: 8 });
    expect(retornoVenda({ tipo: "Construtora", mensal: 5000 }, 800000)?.porComissao).toBe(false);
  });
  it("ritmo em linguagem de reunião", () => {
    expect(ritmoVendas(2.5)).toBe("2,5 vendas por mês");
    expect(ritmoVendas(1)).toBe("1 venda por mês");
    expect(ritmoVendas(10 / 12)).toBe("10 vendas por ano");
    expect(ritmoVendas(0)).toBe("nenhuma venda");
    expect(brlCurto(1_250_000)).toBe("R$ 1,3 milhão");
    expect(faixaVendas(0.96, 1)).toBe("1 venda por mês");
    expect(faixaVendas(1.5, 2.5)).toBe("1,5 a 2,5 vendas por mês");
  });
});

describe("alinhamento comercial", () => {
  it("porcentagens somam 100", async () => {
    const { porcentagens } = await import("../calc");
    expect(porcentagens([2, 3, 2, 1])).toEqual([25, 38, 25, 12]);
    expect(porcentagens([1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(100);
    expect(porcentagens([0, 0])).toEqual([0, 0]);
  });

  it("resume as respostas dos corretores e gera os textos", async () => {
    const { alinhamento, tokensAlinhamento, DIAG_VAZIO } = await import("../calc");
    const d = { ...DIAG_VAZIO, alCorretores: 8, alQualidade: 6.2, alR5: 2, alR30: 3, alR2h: 2, alRmais: 1, alMsg: 6, alLig: 2 };
    const a = alinhamento(d);
    expect(a.contato).toEqual({ msg: 75, lig: 25, total: 8 });
    expect(a.tempo?.r5).toBe(25);
    const t = tokensAlinhamento(d);
    expect(t.msg_pct).toBe("75%");
    expect(t.depois5_pct).toBe("75%");
    expect(t.qualidade).toBe("6,2");
    expect(alinhamento(DIAG_VAZIO).contato).toBeNull();
  });

  it("guarda o tipo nas edições e normaliza as respostas", async () => {
    const { normalizarEdicoes, normalizarDiag, deckDe, EDICOES_ALINHAMENTO_PADRAO } = await import("../calc");
    expect(deckDe(normalizarEdicoes(EDICOES_ALINHAMENTO_PADRAO))).toBe("alinhamento");
    expect(deckDe(normalizarEdicoes({ deck: "outro" }))).toBe("proposta");
    const d = normalizarDiag({ alQualidade: 6.25, alMsg: "5", alLig: -3 });
    expect(d.alQualidade).toBe(6.3);
    expect(d.alMsg).toBe(5);
    expect(d.alLig).toBe(0);
  });
});
