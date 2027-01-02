import { describe, expect, it } from "vitest";
import { LP_MODELOS, coresDaPagina, faltaParaPublicar, linkDaChamada, linkSeguro, linkWhatsapp, mascaraWhatsapp, normalizarConteudo, slugTexto, telefoneComDdi, telefoneValido, textoSobre, urlSegura } from "../types";

describe("landing pages: conteúdo", () => {
  it("os três modelos já vêm com título, botão e pelo menos uma pergunta", () => {
    expect(LP_MODELOS.map((m) => m.id)).toEqual(["lancamento", "alto_padrao", "oferta"]);
    for (const m of LP_MODELOS) {
      const c = normalizarConteudo(m.conteudo, m.id);
      expect(c.titulo.length).toBeGreaterThan(10);
      expect(c.titulo.length).toBeLessThanOrEqual(60);
      expect(c.form_botao).toBeTruthy();
      expect(c.perguntas.length).toBeGreaterThan(0);
      expect(c).toEqual(m.conteudo);
    }
  });

  it("tira itens vazios, corta excessos e recusa endereços que não são https", () => {
    const c = normalizarConteudo(
      {
        cor: "vermelho",
        fundo_url: "javascript:alert(1)",
        logo_url: "http://exemplo.com/logo.png",
        titulo: "  Um   título  ",
        beneficios: [{ titulo: "Vista definitiva", icone: "nao-existe" }, { titulo: "Praia", icone: "praia", texto: "Perto" }],
        destaques: [{ valor: "", rotulo: "x" }, { valor: "58 m²", rotulo: "Planta" }, 1, 2, 3, { valor: "a" }, { valor: "b" }, { valor: "c" }, { valor: "d" }],
        galeria: [{ url: "https://cdn.exemplo.com/a.jpg", legenda: "Sala" }, { url: "data:image/png;base64,AAA" }],
        perguntas: [
          { pergunta: "Só uma opção?", opcoes: ["Sim"] },
          { pergunta: "Morar ou investir?", opcoes: ["Morar", "", "Investir"] },
        ],
        local_pontos: ["", "5 min da praia"],
        whatsapp_numero: "(85) 99999-0000",
      },
      "lancamento",
    );
    expect(c.cor).toBe("#b08d57");
    expect(c.cor_botao).toBe("");
    expect(c.empreendimento_imagens).toEqual([]);
    expect(c.fundo_url).toBeNull();
    expect(c.logo_url).toBeNull();
    expect(c.titulo).toBe("Um título");
    expect(c.destaques).toHaveLength(4);
    expect(c.destaques[0]).toEqual({ valor: "58 m²", rotulo: "Planta" });
    expect(c.galeria).toEqual([{ url: "https://cdn.exemplo.com/a.jpg", legenda: "Sala" }]);
    expect(c.perguntas).toHaveLength(1);
    expect(c.perguntas[0].opcoes).toEqual(["Morar", "Investir"]);
    expect(c.perguntas[0].id).toBe("morar-ou-investir");
    expect(c.local_pontos).toEqual(["5 min da praia"]);
    expect(c.whatsapp_numero).toBe("85999990000");
    expect(c.form_botao).toBe("Quero saber mais");
    expect(c.beneficios).toEqual([
      { icone: "estrela", titulo: "Vista definitiva", texto: "" },
      { icone: "praia", titulo: "Praia", texto: "Perto" },
    ]);
  });

  it("resolve as três cores: botão herda o destaque e o formulário herda o botão", () => {
    expect(coresDaPagina({ cor: "#111111", cor_botao: "", cor_form: "" })).toEqual({ destaque: "#111111", botao: "#111111", form: "#111111" });
    expect(coresDaPagina({ cor: "#111111", cor_botao: "#222222", cor_form: "" })).toEqual({ destaque: "#111111", botao: "#222222", form: "#222222" });
    expect(coresDaPagina({ cor: "#111111", cor_botao: "#222222", cor_form: "#333333" }).form).toBe("#333333");
    expect(normalizarConteudo({ cor_botao: "azul", cor_form: "#ABCDEF" }, "oferta").cor_form).toBe("#abcdef");
    expect(normalizarConteudo({ cor_botao: "azul" }, "oferta").cor_botao).toBe("");
  });

  it("cada modelo traz os blocos da estrutura validada, com 4 diferenciais", () => {
    for (const m of LP_MODELOS) {
      expect(m.conteudo.empreendimento_titulo).toBeTruthy();
      expect(m.conteudo.beneficios).toHaveLength(4);
      expect(m.conteudo.galeria_titulo).toBeTruthy();
      expect(m.conteudo.final_titulo).toBeTruthy();
      expect(m.conteudo.rodape).toContain("Imagens meramente ilustrativas");
    }
  });

  it("no editor mantém a linha que acabou de ser adicionada", () => {
    const c = normalizarConteudo({ destaques: [{ valor: "", rotulo: "" }], local_pontos: [""], perguntas: [{ id: "p1", pergunta: "", opcoes: ["", ""] }] }, "oferta", true);
    expect(c.destaques).toHaveLength(1);
    expect(c.local_pontos).toEqual([""]);
    expect(c.perguntas[0].opcoes).toEqual(["", ""]);
  });
});

describe("landing pages: telefone, cor e links", () => {
  it("mascara o WhatsApp enquanto digita e tira o +55 colado", () => {
    expect(mascaraWhatsapp("85")).toBe("(85");
    expect(mascaraWhatsapp("8599999")).toBe("(85) 9999-9");
    expect(mascaraWhatsapp("85999990000")).toBe("(85) 99999-0000");
    expect(mascaraWhatsapp("+55 85 99999-0000")).toBe("(85) 99999-0000");
    expect(mascaraWhatsapp("8533330000")).toBe("(85) 3333-0000");
  });

  it("normaliza e valida o telefone", () => {
    expect(telefoneComDdi("(85) 99999-0000")).toBe("5585999990000");
    expect(telefoneValido("(85) 99999-0000")).toBe(true);
    expect(telefoneValido("5585999990000")).toBe(true);
    expect(telefoneValido("99999-0000")).toBe(false);
  });

  it("escolhe o texto com mais contraste sobre a cor da marca", () => {
    expect(textoSobre("#0e7c66")).toBe("#ffffff");
    expect(textoSobre("#ffd400")).toBe("#111111");
    expect(textoSobre("#ffffff")).toBe("#111111");
    expect(textoSobre("#000000")).toBe("#ffffff");
  });

  it("monta o link do WhatsApp só com número válido", () => {
    expect(linkWhatsapp("", "oi")).toBeNull();
    expect(linkWhatsapp("85999990000", "Quero a tabela")).toBe("https://wa.me/5585999990000?text=Quero%20a%20tabela");
  });

  it("gera endereços limpos e aceita só https", () => {
    expect(slugTexto("Residencial Atlântico — Fase 2")).toBe("residencial-atlantico-fase-2");
    expect(urlSegura("https://a.com/x.png")).toBe("https://a.com/x.png");
    expect(urlSegura("https://a.com/\"><script>")).toBeNull();
  });
});

import { distanciaCircular } from "@/components/lp/publico/LpCarrossel";

describe("carrossel sem fim", () => {
  it("mede a distância pelo caminho mais curto da roda", () => {
    expect(distanciaCircular(0, 0, 5)).toBe(0);
    expect(distanciaCircular(4, 0, 5)).toBe(-1);
    expect(distanciaCircular(1, 0, 5)).toBe(1);
    expect(distanciaCircular(0, 5, 5)).toBe(0);
    expect(distanciaCircular(0, -1, 5)).toBe(1);
    expect(distanciaCircular(2, 7.5, 5)).toBeCloseTo(-0.5);
    expect(distanciaCircular(1, 0, 2)).toBe(1);
  });
});

describe("landing pages: formulário ou botão do WhatsApp", () => {
  it("página antiga, sem o campo, continua com o formulário", () => {
    const c = normalizarConteudo({ titulo: "Um título" }, "lancamento");
    expect(c.chamada).toBe("formulario");
    expect(c.whatsapp_botao).toBe("Falar no WhatsApp");
    expect(faltaParaPublicar(c)).toBeNull();
    expect(normalizarConteudo({ chamada: "telefone" }, "oferta").chamada).toBe("formulario");
  });

  it("aceita o link colado sem https e recusa o que não é link", () => {
    expect(linkSeguro("wa.me/5583999990000")).toBe("https://wa.me/5583999990000");
    expect(linkSeguro("https://api.whatsapp.com/send?phone=5583999990000&text=Oi")).toBe("https://api.whatsapp.com/send?phone=5583999990000&text=Oi");
    expect(linkSeguro("javascript:alert(1)")).toBeNull();
    expect(linkSeguro("http://wa.me/55")).toBeNull();
    expect(linkSeguro("")).toBeNull();
  });

  it("com o botão, só publica se houver para onde levar", () => {
    const sem = normalizarConteudo({ chamada: "whatsapp", whatsapp_link: "meu zap" }, "lancamento");
    expect(sem.whatsapp_link).toBe("");
    expect(faltaParaPublicar(sem)).toMatch(/link do WhatsApp/);
    const com = normalizarConteudo({ chamada: "whatsapp", whatsapp_link: "wa.me/5583999990000" }, "lancamento");
    expect(linkDaChamada(com)).toBe("https://wa.me/5583999990000");
    expect(faltaParaPublicar(com)).toBeNull();
    // Sem link próprio, vale o WhatsApp do atendimento (vem do padrão do cliente).
    expect(linkDaChamada({ whatsapp_link: "", whatsapp_numero: "83999990000", whatsapp_mensagem: "" })).toBe("https://wa.me/5583999990000");
  });

  it("no editor o link fica como foi digitado", () => {
    expect(normalizarConteudo({ whatsapp_link: "https:/", whatsapp_botao: "" }, "lancamento", true)).toMatchObject({ whatsapp_link: "https:/", whatsapp_botao: "" });
  });
});
