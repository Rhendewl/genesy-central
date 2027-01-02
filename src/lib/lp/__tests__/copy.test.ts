import { describe, expect, it } from "vitest";
import { CAMPOS_COPY, ErroCopy, copyDoConteudo, guiaDaCopy, lerCopy } from "../copy";
import { LP_MODELOS, conteudoInicial, itensDoPadrao, normalizarConteudo, normalizarMarca } from "../types";

const exemplo = () => copyDoConteudo(LP_MODELOS[0].conteudo);

describe("copy de landing page pelo conector", () => {
  it("o guia cobre os 7 blocos, na ordem, e traz um exemplo que passa na própria validação", () => {
    const guia = guiaDaCopy();
    expect(guia.blocos.map((b) => b.bloco[0])).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    expect(guia.blocos.flatMap((b) => b.campos).length).toBe(CAMPOS_COPY.length);
    for (const m of LP_MODELOS) {
      const lida = lerCopy(copyDoConteudo(m.conteudo), true);
      expect(lida.avisos).toEqual([]);
      expect(lida.conteudo.titulo).toBe(m.conteudo.titulo);
      expect(lida.conteudo.beneficios).toHaveLength(4);
    }
  });

  it("recusa texto acima do limite, campo desconhecido e ícone que não existe", () => {
    expect(() => lerCopy({ ...exemplo(), titulo: "x".repeat(121) }, true)).toThrow(/limite é 120/);
    expect(() => lerCopy({ ...exemplo(), faq: [] }, true)).toThrow(/Campo desconhecido.*faq/);
    expect(() => lerCopy({ ...exemplo(), diferenciais: [{ icone: "foguete", titulo: "A" }, { titulo: "B" }, { titulo: "C" }] }, true)).toThrow(/foguete/);
    expect(() => lerCopy("texto solto", true)).toThrow(ErroCopy);
  });

  it("na criação exige os obrigatórios; na edição aceita só o que mudou", () => {
    const semTitulo = { ...exemplo() };
    delete semTitulo.titulo;
    expect(() => lerCopy(semTitulo, true)).toThrow(/Falta "titulo"/);
    const parcial = lerCopy({ form_botao: "Quero as plantas" }, false);
    expect(parcial.conteudo).toEqual({ form_botao: "Quero as plantas" });
  });

  it("avisa quando passa do tamanho ideal e quando não são 4 diferenciais", () => {
    const lida = lerCopy({ ...exemplo(), titulo: "Um título comprido demais para caber bem na primeira tela de um celular comum", diferenciais: [{ titulo: "A" }, { titulo: "B" }, { titulo: "C" }] }, true);
    expect(lida.avisos.some((a) => a.includes('"titulo"'))).toBe(true);
    expect(lida.avisos.some((a) => a.includes("usa 4"))).toBe(true);
    expect(lida.conteudo.beneficios?.[0]).toEqual({ icone: "estrela", titulo: "A", texto: "" });
  });

  it("gera um id estável por pergunta e exige pelo menos 2 opções", () => {
    const lida = lerCopy({ perguntas: [{ pergunta: "Você busca para morar ou investir?", opcoes: ["Morar", "Investir"] }] }, false);
    expect(lida.conteudo.perguntas).toEqual([{ id: "voce-busca-para-morar-ou-inves", pergunta: "Você busca para morar ou investir?", opcoes: ["Morar", "Investir"] }]);
    expect(() => lerCopy({ perguntas: [{ pergunta: "Prazo?", opcoes: ["Já"] }] }, false)).toThrow(/2 opções/);
  });
});

describe("copy com o botão do WhatsApp", () => {
  it("dispensa os campos do formulário e valida a escolha e o link", () => {
    const c: Record<string, unknown> = { ...exemplo(), chamada: "whatsapp", whatsapp_link: "wa.me/5583999990000", whatsapp_botao: "Pedir a tabela" };
    for (const k of ["form_titulo", "form_botao", "obrigado_titulo", "obrigado_texto", "perguntas"]) delete c[k];
    expect(lerCopy(c, true).conteudo).toMatchObject({ chamada: "whatsapp", whatsapp_link: "https://wa.me/5583999990000", whatsapp_botao: "Pedir a tabela" });
    expect(() => lerCopy({ ...c, chamada: "formulario" }, true)).toThrow(/Falta "form_titulo"/);
    expect(() => lerCopy({ chamada: "telefone" }, false)).toThrow(/formulario, whatsapp/);
    expect(() => lerCopy({ whatsapp_link: "meu zap" }, false)).toThrow(/https/);
  });
});

describe("padrão do cliente", () => {
  const marca = normalizarMarca({ logo_url: "https://cdn.exemplo.com/logo.png", cliente_nome: "Exalt", cor: "#112233", cor_botao: "", cor_form: "#445566", rodape: "Exalt Imóveis. CRECI 1-J.", whatsapp_numero: "(85) 99999-0000", politica_url: "javascript:1" });

  it("limpa a marca e conta o que está preenchido", () => {
    expect(marca.politica_url).toBe("");
    expect(marca.whatsapp_numero).toBe("85999990000");
    expect(itensDoPadrao({ marca, meta_pixel_id: "123", webhook_url: null })).toBe(5);
    expect(itensDoPadrao({ marca: normalizarMarca({}), meta_pixel_id: null, webhook_url: null })).toBe(0);
  });

  it("página nova pelo painel: textos do modelo com a marca do cliente por cima", () => {
    const c = conteudoInicial("lancamento", marca, "Exalt Imóveis");
    expect(c.titulo).toBe(LP_MODELOS[0].conteudo.titulo);
    expect(c).toMatchObject({ logo_url: "https://cdn.exemplo.com/logo.png", cliente_nome: "Exalt", cor: "#112233", cor_botao: "", cor_form: "#445566", rodape: "Exalt Imóveis. CRECI 1-J.", whatsapp_numero: "85999990000" });
  });

  it("página nova pelo bot: sem os textos de exemplo; sem marca, vale o modelo", () => {
    const c = conteudoInicial("oferta", normalizarMarca({}), "Cliente Novo", true);
    expect(c.titulo).toBe("");
    expect(c.beneficios).toEqual([]);
    expect(c.perguntas).toEqual([]);
    expect(c.cor).toBe(LP_MODELOS[2].conteudo.cor);
    expect(c.cliente_nome).toBe("Cliente Novo");
    expect(c.rodape).toBe("Imagens meramente ilustrativas.");
    const final = normalizarConteudo({ ...c, ...lerCopy(exemplo(), true).conteudo }, "oferta");
    expect(final.titulo).toBe(LP_MODELOS[0].conteudo.titulo);
    expect(final.cor_botao).toBe("#111111");
  });
});

import { alternarNegrito, semMarcas } from "../rico";

describe("negrito e preço em destaque", () => {
  it("liga e desliga o negrito no trecho selecionado", () => {
    const t = "Entrada de R$ 29.900 em 36x";
    const ligado = alternarNegrito(t, 11, 20);
    expect(ligado.texto).toBe("Entrada de **R$ 29.900** em 36x");
    expect(ligado.texto.slice(ligado.inicio, ligado.fim)).toBe("R$ 29.900");
    const desligado = alternarNegrito(ligado.texto, ligado.inicio, ligado.fim);
    expect(desligado.texto).toBe(t);
    expect(alternarNegrito(t, 3, 3).texto).toBe(t);
    expect(semMarcas("Entrada de **R$ 29.900** em **36x")).toBe("Entrada de R$ 29.900 em 36x");
  });

  it("o bot manda o preço em 2 valores com rótulo", () => {
    const lida = lerCopy({ precos: [{ rotulo: "Entrada a partir de", valor: "R$ 29.900" }, { rotulo: "Parcelas de", valor: "R$ 899" }] }, false);
    expect(lida.conteudo.precos).toEqual([{ rotulo: "Entrada a partir de", valor: "R$ 29.900" }, { rotulo: "Parcelas de", valor: "R$ 899" }]);
    expect(lida.avisos).toEqual([]);
    expect(() => lerCopy({ precos: [{ valor: "R$ 1" }] }, false)).toThrow(/rotulo/);
    expect(() => lerCopy({ precos: [{ rotulo: "a", valor: "1" }, { rotulo: "b", valor: "2" }, { rotulo: "c", valor: "3" }] }, false)).toThrow(/no máximo 2/);
    expect(copyDoConteudo(LP_MODELOS[0].conteudo).precos).toHaveLength(2);
  });
});
