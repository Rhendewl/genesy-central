import { describe, expect, it } from "vitest";
import { extrairOferta, headlineDaArte, lerLocal } from "../leitura-local";

const linha = (texto: string, altura: number, y: number, confianca = 90) => ({ texto, altura, y, confianca });
const semCopy = { texto: null, titulo: null, descricao: null, cta: null };

describe("leitura local (sem IA)", () => {
  const arte = [
    linha("PRÉ-LANÇAMENTO", 30, 120),
    linha("Studio a 150 m", 79, 300),
    linha("da praia do Cabo Branco", 80, 400),
    linha("Renda de temporada e valorização", 50, 580),
    linha("Entrada de R$ 39 mil + parcelas de R$ 2.900", 48, 1320),
    linha("Fale com um especialista", 40, 1500),
    linha("~~ ,, ", 30, 1600, 40),
  ];

  it("junta o título em duas linhas como headline e ignora a chamada", () => {
    expect(headlineDaArte(arte)).toBe("Studio a 150 m da praia do Cabo Branco");
  });

  it("classifica o gancho pela headline e extrai oferta, gatilhos e chamada", () => {
    const l = lerLocal({ linhas: arte, copy: semCopy });
    expect(l.gancho).toBe("localizacao");
    expect(l.frase_gancho).toBe("Studio a 150 m da praia do Cabo Branco");
    expect(l.oferta).toMatchObject({ entrada: "R$ 39 mil", parcelas: "R$ 2.900" });
    expect(l.gatilhos).toEqual(expect.arrayContaining(["ganho", "novidade", "facilidade"]));
    expect(l.cta).toBe("Fale com um especialista");
    expect(l.imagem_lida).toBe(true);
    expect(l.texto_imagem).not.toContain("~~");
    expect(l.tese).toContain("leitura sem IA");
  });

  it("sem arte, usa a copy do anúncio e o botão", () => {
    const l = lerLocal({ linhas: null, copy: { titulo: "Últimas 6 unidades com tabela de lançamento", texto: "Garanta já o seu apartamento de 2 quartos no Bessa.", descricao: null, cta: "LEARN_MORE" } });
    expect(l.gancho).toBe("escassez");
    expect(l.frase_gancho).toBe("Últimas 6 unidades com tabela de lançamento");
    expect(l.cta).toBe("Saiba mais");
    expect(l.imagem_lida).toBe(false);
  });

  it("reconhece preço, MCMV e público de primeiro imóvel", () => {
    const l = lerLocal({ linhas: [linha("Saia do aluguel", 90, 100), linha("Minha Casa, Minha Vida com entrada facilitada", 50, 300), linha("A partir de R$ 189 mil", 60, 500)], copy: semCopy });
    expect(l.gancho).toBe("preco_condicao");
    expect(l.oferta.preco).toBe("A partir de R$ 189 mil");
    expect(l.oferta.entrada).toBe("facilitada");
    expect(l.publico).toBe("Quem compra o primeiro imóvel");
  });

  it("sem texto nenhum fica como outro", () => {
    expect(lerLocal({ linhas: [], copy: semCopy }).gancho).toBe("outro");
  });

  it("extrai parcelas no formato 120x", () => {
    expect(extrairOferta("Pague em 120x de R$ 1.500").parcelas).toBe("120x de R$ 1.500");
  });

  it("pega o título inteiro quando as linhas têm alturas diferentes (com e sem descendentes)", () => {
    const l = lerLocal({ linhas: [linha("João Pessoa Brasil", 30, 60), linha("Por R$ 900 você garante o", 70, 200), linha("seu studio no litoral do", 66, 290), linha("Nordeste", 50, 380)], copy: semCopy });
    expect(l.frase_gancho).toBe("Por R$ 900 você garante o seu studio no litoral do Nordeste");
  });

  it("o título sobre o mar vence as letras miúdas da condição", () => {
    const l = lerLocal({ linhas: [
      linha("JOÃO PESSOA PB", 28, 60), linha("SE A IDEIA É MORAR", 62, 200), linha("PERTO DO MAR, COMECE", 62, 280), linha("POR JOÃO PESSOA!", 62, 360),
      linha("Apartamentos de 66 a 92 m², com 2 e 3 quartos", 32, 700), linha("Entrada a partir de: Parcelas de:", 32, 760),
    ], copy: semCopy });
    expect(l.frase_gancho).toBe("SE A IDEIA É MORAR PERTO DO MAR, COMECE POR JOÃO PESSOA!");
    expect(l.gancho).toBe("localizacao");
  });

  const linhaX = (texto: string, altura: number, y: number, x: number) => ({ texto, altura, y, x, confianca: 90 });

  it("junta pedaços da mesma linha que o OCR separou, da esquerda para a direita", () => {
    const l = lerLocal({ linhas: [linhaX("a 2 minutos", 70, 203, 520), linhaX("Seu studio", 72, 200, 80), linhaX("da praia", 70, 290, 80)], copy: semCopy });
    expect(l.frase_gancho).toBe("Seu studio a 2 minutos da praia");
  });

  it("continua o título quando o tamanho da letra muda no meio da frase", () => {
    expect(lerLocal({ linhas: [linha("SEU STUDIO", 90, 200), linha("A 2 MINUTOS DA PRAIA", 50, 310)], copy: semCopy }).frase_gancho).toBe("SEU STUDIO A 2 MINUTOS DA PRAIA");
    expect(lerLocal({ linhas: [linha("Por R$ 900 você garante o", 90, 200), linha("seu studio no litoral", 45, 305)], copy: semCopy }).frase_gancho).toBe("Por R$ 900 você garante o seu studio no litoral");
  });

  it("não cola o subtítulo no título", () => {
    expect(lerLocal({ linhas: [linha("Vista mar definitiva", 90, 200), linha("Apartamentos de 2 e 3 quartos", 40, 310)], copy: semCopy }).frase_gancho).toBe("Vista mar definitiva");
    expect(lerLocal({ linhas: [linha("VISTA MAR.", 90, 200), linha("ENTREGA EM 2027", 60, 300)], copy: semCopy }).frase_gancho).toBe("VISTA MAR.");
    expect(lerLocal({ linhas: [linha("Studio no Cabo Branco", 90, 200), linha("Fale com um especialista", 40, 300)], copy: semCopy }).frase_gancho).toBe("Studio no Cabo Branco");
  });
});
