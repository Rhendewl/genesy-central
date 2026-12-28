import { describe, expect, it } from "vitest";
import {
  aplicarNome, blocosPadrao, chavesDoLead, citaEmpreendimento, escolherModelo, gerarBlocos, lerReais, reais, validarModelo, type Modelo,
} from "../rules";

describe("valores", () => {
  it("escreve valores do jeito que se fala", () => {
    expect(reais(15000)).toBe("R$ 15 mil");
    expect(reais(15500)).toBe("R$ 15,5 mil");
    expect(reais(1290)).toBe("R$ 1.290");
    expect(reais(450000)).toBe("R$ 450 mil");
    expect(reais(1250000)).toBe("R$ 1,25 milhão");
    expect(reais(2300000)).toBe("R$ 2,3 milhões");
  });
  it("lê o que o corretor digita", () => {
    expect(lerReais("15 mil")).toBe(15000);
    expect(lerReais("15.000")).toBe(15000);
    expect(lerReais("R$ 1.290,50")).toBe(1290.5);
    expect(lerReais("1,2 milhão")).toBe(1200000);
    expect(lerReais("450k")).toBe(450000);
    expect(lerReais("")).toBeNull();
    expect(lerReais("abc")).toBeNull();
  });
});

describe("blocos", () => {
  it("lançamento: tipo, lugar, m², entrada, parcela e diferencial, sem o nome do empreendimento", () => {
    const b = gerarBlocos({
      empreendimento: "Origami", apresentacao: "o Diogo, corretor de imóveis", tipo: "Studio", cidade: "João Pessoa", bairro: "no Altiplano",
      situacao: "lancamento", metragem: 32, entrada: 15000, parcela: 1290, diferencial: "Ficar a 5 minutos da praia.",
    });
    expect(b.bloco1).toBe("Oi, {primeiro_nome}! Tudo bem? Aqui é o Diogo, corretor de imóveis 😊\n\nVi que você pediu informações agora há pouco sobre aquele studio aqui em João Pessoa, no Altiplano.");
    expect(b.bloco2).toBe("Tem a partir de 32 m², entrada de R$ 15 mil e parcelas de R$ 1.290. O destaque é ficar a 5 minutos da praia.\n\nPosso te mandar as fotos e a planta?");
    expect(citaEmpreendimento(`${b.bloco1}${b.bloco2}`, "Origami")).toBe(false);
  });
  it("pronto: valor total e concordância", () => {
    const b = gerarBlocos({ tipo: "casa", cidade: "Cabedelo", situacao: "pronto", metragem: 120, valor: 680000, diferencial: "" });
    expect(b.bloco2).toBe("Já está pronta para morar. Tem a partir de 120 m² e sai por R$ 680 mil.\n\nPosso te mandar as fotos? Se gostar, a gente já marca uma visita.");
  });
  it("padrão sem imóvel", () => {
    expect(blocosPadrao("a Simone, corretora de imóveis").bloco1).toContain("Aqui é a Simone, corretora de imóveis");
  });
});

describe("nome do lead", () => {
  it("troca a tag pelo primeiro nome", () => {
    expect(aplicarNome("Oi, {primeiro_nome}! Tudo bem?", "MARIA eduarda souza")).toBe("Oi, Maria! Tudo bem?");
  });
  it("sem nome válido a saudação fica só Oi!", () => {
    expect(aplicarNome("Oi, {primeiro_nome}! Tudo bem?", "")).toBe("Oi! Tudo bem?");
    expect(aplicarNome("Oi, {primeiro_nome}! Tudo bem?", "Lead")).toBe("Oi! Tudo bem?");
    expect(aplicarNome("Oi, {primeiro_nome}! Tudo bem?", "83999998888")).toBe("Oi! Tudo bem?");
  });
});

describe("validação", () => {
  const base = { nome: "Origami", formularios: ["id:123"], bloco1: "Oi, {primeiro_nome}!", bloco2: "Tem a partir de 32 m²." };
  it("recusa mensagem com o nome do empreendimento", () => {
    expect(() => validarModelo({ ...base, dados: { empreendimento: "Origami" }, bloco2: "O Origami tem 32 m²." })).toThrow(/cita/);
    expect(() => validarModelo({ ...base, dados: { empreendimento: "Ora Residence" }, bloco2: "O ORA RESIDENCE tem 32 m²." })).toThrow(/cita/);
  });
  it("exige formulário (menos no padrão) e blocos curtos", () => {
    expect(() => validarModelo({ ...base, formularios: [] })).toThrow(/formulário/);
    expect(validarModelo({ ...base, formularios: [], padrao: true, nome: "" }).nome).toBe("Modelo padrão");
    expect(() => validarModelo({ ...base, bloco2: "x".repeat(500) })).toThrow(/450/);
  });
});

describe("escolha do modelo", () => {
  const m = (p: Partial<Modelo>): Modelo => ({ id: "x", profile_id: "p", nome: "", padrao: false, formularios: [], dados: {}, bloco1: "a", bloco2: "b", ativo: true, ...p });
  const modelos = [m({ id: "pad", padrao: true }), m({ id: "ori", formularios: ["id:111"] }), m({ id: "ora", formularios: ["nome:formulario ora"] }), m({ id: "off", formularios: ["id:222"], ativo: false })];
  it("usa o modelo do formulário do lead", () => {
    expect(escolherModelo(modelos, { form_id: "111", form_name: "ORIGAMI" })?.id).toBe("ori");
    expect(escolherModelo(modelos, { form_id: null, form_name: "Formulário ORA" })?.id).toBe("ora");
  });
  it("sem modelo próprio (ou pausado), cai no padrão", () => {
    expect(escolherModelo(modelos, { form_id: "222", form_name: null })?.id).toBe("pad");
    expect(escolherModelo(modelos.filter((x) => !x.padrao), { form_id: "999", form_name: null })).toBeNull();
  });
  it("chaves do lead", () => {
    expect(chavesDoLead({ form_id: " 111 ", form_name: "Ação Já" })).toEqual(["id:111", "nome:acao ja"]);
  });
});
