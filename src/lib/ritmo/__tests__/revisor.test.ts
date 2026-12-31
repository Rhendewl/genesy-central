import { describe, expect, it } from "vitest";
import { avisosDaHora, CONFIG_PADRAO, mudarStatus, proximaVaga, semIdentificacao, type Pauta, type Rodada } from "../regras";
import { parecidos, revisar, revisarLegenda, type PautaDoAgente } from "../revisor";

const LEG = "Roleta que trata igual quem atende em cinco minutos e quem some não é justa com quem paga o anúncio.\n\nNa sua imobiliária, o lead novo vai pra quem responde ou pra quem é o próximo da fila?\n\n#mercadoimobiliario #imobiliaria #gestaocomercial";

const falas = Array.from({ length: 8 }, () => "Simulação velha mostra que ninguém revisou a proposta antes de enviar.").join("\n\n");
const boa = (x: Partial<PautaDoAgente> = {}): PautaDoAgente => ({ tipo: "reel", titulo: "Simulação velha", aberturas: ["Seu cliente sumiu?", "Tem corretor mandando conta velha.", "A parcela mudou."], roteiro: falas, porque: "Assunto da semana.", observacao: "Confira a taxa.", fontes: [], segundos: 40, legenda: LEG, ...x });
const p = (x: Partial<Pauta>): Pauta => ({ id: "a", tipo: "reel", titulo: "Selic", aberturas: [], abertura: 0, roteiro: "", porque: null, observacao: null, fontes: [], segundos: 40, publicar_em: null, status: "pronta", gravada_em: null, publicada_em: null, ig_media_id: null, ig_permalink: null, ig_ignorar: [], ...x });

describe("Revisor", () => {
  it("aprova texto falado simples", () => expect(revisar(boa(), [])).toEqual([]));
  it.each([
    ["No cenário atual, o corretor precisa responder.", "época"],
    ["Responder rápido é fundamental.", "fundamental"],
    ["Não é sobre vender imóveis, é sobre realizar sonhos.", "não é sobre"],
    ["Alavanque suas vendas.", "alavancar"],
    ["O lead chegou — e ninguém viu.", "travessão"],
    ["A estratégia assertiva vai gerar valor.", "agência"],
    ["Quando eu entendi isso, tudo mudou.", "transformação"],
    ["Gostou? Curta e compartilhe.", "CTA genérico"],
    ["Na minha opinião, a roleta é injusta.", "amaciador"],
    ["Cliente que não atendeu não conta contra ninguém.", "voz alta"],
  ])("recusa: %s", (frase, parte) => expect(revisar(boa({ aberturas: [frase, "b", "c"] }), []).join(" ")).toContain(parte));
  it("molde do guia é recusado e bordão só vale uma vez por lote", () => {
    expect(revisar(boa({ aberturas: ["Se tem uma coisa que eu odeio no mercado é roleta.", "b", "c"] }), []).join(" ")).toContain("molde");
    const comBordao = boa({ aberturas: ["Só que tem um problema na roleta.", "b", "c"] });
    expect(revisar(comBordao, [])).toEqual([]);
    expect(revisar(comBordao, [], ["Só que tem um problema no CRM."]).join(" ")).toContain("bordão");
  });
  it("recusa cena genérica encenando o que os outros fazem", () => {
    const cena = "O corretor liga, tenta de novo e desiste.\n\nO gestor olha a coluna cheia e acha que o time tá ocupado.\n\n" + falas;
    expect(revisar(boa({ roteiro: cena.split(/\s+/).slice(0, 100).join(" ").replace(/\. /g, ".\n\n") }), []).join(" ")).toContain("cena genérica");
  });
  it("frase do caderno não fica presa ao imobiliário", () => {
    const legenda = "Começo de ano dá vontade de acelerar tudo de uma vez. Antes disso, vale lembrar o que sustenta uma empresa de pé. Essa frase faz sentido pra você agora?";
    const presas = ["Lead não esfria sozinho.", "CRM bom é CRM usado.", "Corretor sem regra vende pouco.", "Pressa é o imposto do ansioso.", "Regra clara é respeito."];
    expect(revisar(boa({ tipo: "frase", segundos: null, aberturas: presas, roteiro: legenda }), []).join(" ")).toContain("presas ao mercado");
  });
  it("frase pede de 5 a 8 frases diferentes e uma legenda", () => {
    const legenda = "Escrevi isso numa terça qualquer, depois de olhar o relatório de leads da semana. Qual dessas você colaria na parede do seu time?\n\n#empreendedorismo #lideranca #gestao";
    const frases = ["Disciplina fecha venda que talento abre.", "Pressa é o imposto que o ansioso paga.", "Quem mede, corrige. Quem não mede, reclama.", "Regra clara é a forma mais respeitosa de liderar.", "Negócio grande nasce de hábito pequeno."];
    expect(revisar(boa({ tipo: "frase", segundos: null, aberturas: frases, roteiro: legenda }), [])).toEqual([]);
    expect(revisar(boa({ tipo: "frase", segundos: null, aberturas: frases.slice(0, 3), roteiro: legenda }), []).join(" ")).toContain("5 a 8");
  });
  it("número pede fonte; hora e numeração de tela não", () => {
    expect(revisar(boa({ aberturas: ["Distrato subiu 45%.", "b", "c"] }), [])).toEqual(["tem número e nenhuma fonte"]);
    expect(revisar(boa({ aberturas: ["O lead chegou às 22h.", "b", "c"] }), [])).toEqual([]);
    expect(revisar(boa({ tipo: "stories", segundos: null, roteiro: "Tela 1. Você chamou?\n\nTela 2. Enquete: sim ou não." }), [])).toEqual([]);
  });
  it("legenda: 3 a 5 hashtags minúsculas no fim, sem genérica", () => {
    expect(revisarLegenda(LEG, [])).toEqual([]);
    expect(revisar(boa({ legenda: "" }), []).join(" ")).toContain("falta a \"legenda\"");
    expect(revisarLegenda(LEG.replace(/\n\n#.*$/, "\n\n#mercadoimobiliario"), []).join(" ")).toContain("1 hashtags");
    expect(revisarLegenda(LEG.replace("#gestaocomercial", "#viral"), []).join(" ")).toContain("genérica");
    expect(revisarLegenda(LEG.replace("#gestaocomercial", "#GestãoComercial"), []).join(" ")).toContain("acento");
    expect(revisarLegenda("Lead #barato no meio.\n\n#a1b #b2c #c3d", []).join(" ")).toContain("meio da legenda");
  });
  it("recusa tema repetido e tamanho errado", () => {
    expect(parecidos("Distrato subiu 45%", "Distrato subiu de novo no trimestre")).toBe(true);
    expect(parecidos("O cliente já perguntou pro ChatGPT", "O cliente que some depois do preço")).toBe(false);
    expect(revisar(boa(), ["Simulação velha do cliente"])[0]).toContain("repetido");
    expect(revisar(boa({ roteiro: "Curto.\n\nDemais." }), [])[0]).toContain("palavras");
  });
});

describe("rodada", () => {
  const terca = "2027-01-05T20:00:00-03:00";
  it("acha a próxima vaga do tipo, pulando a ocupada e a que está em cima da hora", () => {
    expect(proximaVaga("reel", [p({ publicar_em: terca })], new Date("2027-01-04T10:00:00-03:00"))).toBe(new Date("2027-01-08T20:00:00-03:00").toISOString());
    expect(proximaVaga("reel", [], new Date("2027-01-05T18:00:00-03:00"))).toBe(new Date("2027-01-08T20:00:00-03:00").toISOString());
    expect(proximaVaga("carrossel", [], new Date("2027-01-04T10:00:00-03:00"))).toBe(new Date("2027-01-07T12:00:00-03:00").toISOString());
  });
  it("avisa as ideias a partir das 8h, uma vez", () => {
    const rodada: Rodada = { id: "r", origem: "agenda", tema: null, pedida_em: "", entregue_em: "2027-01-04T07:45:00-03:00", quantidade: 1, resumo: null, descartes: [] };
    const pedir = (h: string, enviados = new Set<string>(), ideias = true) => avisosDaHora({ agora: new Date(h), config: { ...CONFIG_PADRAO, ideias }, pautas: [p({ status: "sugerida" })], contagem: { reel: 0, carrossel: 0, foto: 0, stories: 0 }, enviados, enviadosHoje: 0, rodada });
    expect(pedir("2027-01-04T07:50:00-03:00")).toEqual([]);
    expect(pedir("2027-01-04T08:00:00-03:00")[0].titulo).toBe("1 ideia nova para você");
    expect(pedir("2027-01-04T08:05:00-03:00", new Set(["ideias:r"]))).toEqual([]);
    expect(pedir("2027-01-04T08:00:00-03:00", new Set(), false)).toEqual([]);
  });
  it("tira contato e perfil das frases do público e guarda o motivo do descarte", () => {
    expect(semIdentificacao("Me chama no (83) 98765-4321 ou @joao.silva, joao@x.com https://a.b/c")).toBe("Me chama no [número] ou [perfil], [e-mail] [link]");
    expect(mudarStatus(p({}), "descartada", new Date(), "Já falei disso").motivo_descarte).toBe("Já falei disso");
  });
});
