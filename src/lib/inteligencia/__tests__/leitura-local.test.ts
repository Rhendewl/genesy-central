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
});
