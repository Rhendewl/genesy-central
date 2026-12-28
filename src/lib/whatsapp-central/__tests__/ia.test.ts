import { describe, expect, it } from "vitest";
import { conferirDecisao, fichaDescarta, fichaQualifica, limparMensagens, montarSistema, perguntasFeitas, montarTranscricao, normalizarFicha, normalizarIaConfig, normalizarResposta, pendenciasDaIa, situarInvestimento, valorEmReais, WA_IA_CONFIG_PADRAO } from "../ia";
import { decidirEnvio } from "../rules";
import { WA_CONFIG_PADRAO, WA_IA_FICHA_VAZIA, type WaIaFicha } from "../types";

const config = WA_IA_CONFIG_PADRAO;
const ficha = (f: Partial<WaIaFicha>): WaIaFicha => ({ ...WA_IA_FICHA_VAZIA, ...f });
const completa = ficha({ perfil: "imobiliaria", investe_trafego: "acima", aceita_investimento: "sim" });

describe("qualificação", () => {
  it("só qualifica com os três critérios", () => {
    expect(fichaQualifica(completa, config)).toBe(true);
    expect(fichaQualifica(ficha({ ...completa, aceita_investimento: "desconhecido" }), config)).toBe(false);
    expect(fichaQualifica(ficha({ ...completa, investe_trafego: "abaixo" }), config)).toBe(false);
    expect(fichaQualifica(ficha({ ...completa, perfil: "corretor" }), config)).toBe(false);
    expect(fichaQualifica(ficha({ ...completa, perfil: "construtora" }), config)).toBe(true);
  });

  it("o modelo não consegue passar para uma pessoa um lead sem os critérios", () => {
    expect(conferirDecisao("qualificado", ficha({ perfil: "corretor", investe_trafego: "acima", aceita_investimento: "sim" }), config)).toBe("continuar");
    expect(conferirDecisao("qualificado", ficha({ perfil: "imobiliaria" }), config)).toBe("continuar");
    expect(conferirDecisao("continuar", completa, config)).toBe("qualificado");
  });

  it("não qualificado precisa de motivo na ficha", () => {
    expect(conferirDecisao("nao_qualificado", ficha({}), config)).toBe("continuar");
    expect(conferirDecisao("nao_qualificado", ficha({ perfil: "corretor" }), config)).toBe("nao_qualificado");
    // Não anunciar hoje, ou investir pouco hoje, não descarta: ela ainda precisa perguntar se há verba.
    expect(conferirDecisao("nao_qualificado", ficha({ perfil: "imobiliaria", investe_trafego: "nao_investe" }), config)).toBe("continuar");
    expect(conferirDecisao("nao_qualificado", ficha({ perfil: "imobiliaria", investe_trafego: "abaixo" }), config)).toBe("continuar");
    // Descarta por verba só quem disse que não chega ao mínimo.
    expect(conferirDecisao("nao_qualificado", ficha({ perfil: "imobiliaria", investe_trafego: "abaixo", sem_verba: true }), config)).toBe("nao_qualificado");
    expect(fichaDescarta(ficha({ perfil: "imobiliaria", investe_trafego: "acima", sem_verba: true }), config)).toBe(false);
    expect(fichaDescarta(ficha({ perfil: "imobiliaria", aceita_investimento: "nao" }), config)).toBe(true);
    expect(fichaDescarta(ficha({ perfil: "imobiliaria" }), config)).toBe(false);
  });

  it("encaminhar passa direto", () => {
    expect(conferirDecisao("encaminhar", ficha({}), config)).toBe("encaminhar");
  });
});

describe("ficha", () => {
  it("o que já foi descoberto não volta a desconhecido", () => {
    const depois = normalizarFicha({ perfil: "desconhecido", investe_trafego: "acima", empresa: "" }, ficha({ perfil: "imobiliaria", empresa: "Casa Nova" }));
    expect(depois.perfil).toBe("imobiliaria");
    expect(depois.empresa).toBe("Casa Nova");
    expect(depois.investe_trafego).toBe("acima");
  });

  it("ignora valores fora da lista", () => {
    expect(normalizarFicha({ perfil: "admin", aceita_investimento: "talvez" }).perfil).toBe("desconhecido");
    expect(normalizarFicha({ aceita_investimento: "talvez" }).aceita_investimento).toBe("desconhecido");
  });
});

describe("resposta do modelo", () => {
  it("limita quantidade e tamanho e tira formatação", () => {
    const m = limparMensagens(["**Oi** Marina", "- item", "c", "d", ""]);
    expect(m).toEqual(["Oi Marina", "item", "c"]);
    expect(limparMensagens("x".repeat(900))[0]).toHaveLength(600);
    expect(limparMensagens(null)).toEqual([]);
  });

  it("decisão desconhecida vira conversa", () => {
    const r = normalizarResposta({ mensagens: ["oi"], decisao: "dar_desconto", ficha: {} }, WA_IA_FICHA_VAZIA, config);
    expect(r.decisao).toBe("continuar");
  });
});

describe("configuração", () => {
  it("normaliza e protege os limites", () => {
    const c = normalizarIaConfig({ ativa: true, nome: "  Gabi  ", servico_minimo: 3000, servico_maximo: 1000, espera_segundos: 99999, stage_ids: ["x", "0b7d7f9e-1c1c-4c1c-8c1c-0123456789ab"], perfis_qualificados: ["hacker"] });
    expect(c.nome).toBe("Gabi");
    expect(c.servico_maximo).toBe(3000);
    expect(c.espera_segundos).toBe(600);
    expect(c.stage_ids).toHaveLength(1);
    expect(c.perfis_qualificados).toEqual(["imobiliaria", "construtora"]);
  });

  it("lista o que falta para ligar", () => {
    expect(pendenciasDaIa(config, { temChave: false })).toHaveLength(3);
    const pronta = { ...config, stage_ids: ["a"], stage_qualificado_id: "b" };
    expect(pendenciasDaIa(pronta, { temChave: true })).toEqual([]);
    expect(pendenciasDaIa({ ...pronta, stage_qualificado_id: "a" }, { temChave: true })).toHaveLength(1);
  });
});

describe("instruções", () => {
  const sistema = montarSistema(config, { lead: { nome: "Marina", perfil: null, origem: "meta", etapa: "Novo lead" }, ficha: WA_IA_FICHA_VAZIA, estado: "ativa", primeiraResposta: true });

  it("leva os critérios e a apresentação", () => {
    expect(sistema).toContain("Gabi, da equipe do Lancaster");
    expect(sistema).toContain("R$ 4.000");
    expect(sistema).toContain("R$ 1.699 a R$ 3.999");
    expect(sistema).toContain("imobiliárias e construtoras e incorporadoras");
  });

  it("não nega ser IA quando perguntam", () => {
    expect(sistema).toContain("não negue");
  });

  it("a transcrição termina pedindo a próxima fala", () => {
    const t = montarTranscricao([{ de: "nos", texto: "Oi" }, { de: "lead", texto: "Quanto custa?" }], "Gabi");
    expect(t).toContain("GABI: Oi");
    expect(t).toContain("LEAD: Quanto custa?");
  });
});

describe("envio da resposta da IA", () => {
  const base = { agora: new Date("2026-12-06T02:00:00Z"), config: WA_CONFIG_PADRAO, respeitarHorario: true, enviadasHoje: 99, modeloStatus: null };

  it("sai fora do horário e acima do limite diário, se a janela está aberta", () => {
    const d = decidirEnvio({ ...base, origem: "ia", contato: { opt_out_at: null, last_inbound_at: "2026-12-06T01:59:00Z", assumido_por: null } });
    expect(d).toEqual({ acao: "enviar", comoModelo: false });
  });

  it("não sai se uma pessoa assumiu, se pediu para parar ou se a janela fechou", () => {
    expect(decidirEnvio({ ...base, origem: "ia", contato: { opt_out_at: null, last_inbound_at: "2026-12-06T01:59:00Z", assumido_por: "u" } }).acao).toBe("pular");
    expect(decidirEnvio({ ...base, origem: "ia", contato: { opt_out_at: "2026-12-01T00:00:00Z", last_inbound_at: "2026-12-06T01:59:00Z", assumido_por: null } }).acao).toBe("pular");
    expect(decidirEnvio({ ...base, origem: "ia", contato: { opt_out_at: null, last_inbound_at: "2026-12-01T00:00:00Z", assumido_por: null } }).acao).toBe("pular");
  });
});

describe("mínimo de tráfego por perfil", () => {
  const comCorretor = { ...config, perfis_qualificados: ["imobiliaria", "construtora", "corretor"] };

  it("compara o valor dito com o mínimo do perfil", () => {
    expect(situarInvestimento(ficha({ perfil: "corretor", investimento_valor: 2500 }), config)).toBe("acima");
    expect(situarInvestimento(ficha({ perfil: "corretor", investimento_valor: 1900 }), config)).toBe("abaixo");
    expect(situarInvestimento(ficha({ perfil: "imobiliaria", investimento_valor: 2500 }), config)).toBe("abaixo");
    expect(situarInvestimento(ficha({ perfil: "imobiliaria", investimento_valor: 4000 }), config)).toBe("acima");
  });

  it("sem número ou sem perfil, o 'acima' do modelo não vale", () => {
    expect(situarInvestimento(ficha({ perfil: "imobiliaria", investe_trafego: "acima" }), config)).toBe("desconhecido");
    expect(situarInvestimento(ficha({ perfil: "desconhecido", investe_trafego: "acima", investimento_valor: 9000 }), config)).toBe("desconhecido");
    expect(situarInvestimento(ficha({ investe_trafego: "nao_investe" }), config)).toBe("nao_investe");
  });

  it("o corretor com R$ 2.500 qualifica quando o perfil está marcado; a imobiliária com o mesmo valor, não", () => {
    const resposta = (perfil: string) => normalizarResposta({ mensagens: ["ok"], decisao: "qualificado", ficha: { perfil, investe_trafego: "acima", investimento_valor: 2500, aceita_investimento: "sim" } }, WA_IA_FICHA_VAZIA, comCorretor);
    expect(resposta("corretor").decisao).toBe("qualificado");
    expect(resposta("imobiliaria").decisao).toBe("continuar");
    expect(resposta("imobiliaria").ficha.investe_trafego).toBe("abaixo");
  });

  it("lê valores escritos de vários jeitos", () => {
    expect(valorEmReais("6.000")).toBe(6000);
    expect(valorEmReais("R$ 2.500,00")).toBe(2500);
    expect(valorEmReais(4000)).toBe(4000);
    expect(valorEmReais("")).toBeNull();
    expect(valorEmReais("muito")).toBeNull();
    expect(valorEmReais(-5)).toBeNull();
  });

  it("herda o mínimo único antigo e mostra os mínimos nas instruções", () => {
    const antiga = normalizarIaConfig({ trafego_minimo: 6000 });
    expect(antiga.trafego_minimo_por_perfil).toEqual({ imobiliaria: 6000, construtora: 6000, corretor: 2000 });
    const sistema = montarSistema({ ...comCorretor, sobre: "Gabi cuida do primeiro contato." }, { lead: null, ficha: WA_IA_FICHA_VAZIA, estado: "ativa", primeiraResposta: true });
    expect(sistema).toContain("corretores: R$ 2.000 por mês");
    expect(sistema).toContain("Gabi cuida do primeiro contato.");
  });
});

describe("corretor e ritmo da conversa", () => {
  const comCorretor = { ...WA_IA_CONFIG_PADRAO, perfis_qualificados: ["imobiliaria", "construtora", "corretor"] as typeof WA_IA_CONFIG_PADRAO.perfis_qualificados };
  const f = (parcial: Partial<ReturnType<typeof normalizarFicha>>) => ({ ...normalizarFicha({}), ...parcial });

  it("corretor na lista de perfis não é descartado pelo perfil e qualifica com os três pontos", () => {
    expect(fichaDescarta(f({ perfil: "corretor" }), comCorretor)).toBe(false);
    expect(conferirDecisao("nao_qualificado", f({ perfil: "corretor" }), comCorretor)).toBe("continuar");
    expect(conferirDecisao("continuar", f({ perfil: "corretor", investe_trafego: "acima", aceita_investimento: "sim" }), comCorretor)).toBe("qualificado");
  });

  it("as instruções não descartam corretor e pedem a verba disponível", () => {
    const sistema = montarSistema(comCorretor, { lead: null, ficha: normalizarFicha({}), estado: "ativa", primeiraResposta: true });
    expect(sistema).not.toContain("corretor autônomo");
    expect(sistema).toContain("DISPONÍVEL");
    expect(sistema).toMatch(/1\. É de [^\n]*corretor/i);
    expect(sistema).toContain("não interrogatório");
  });

  it("conta as perguntas dela e avisa quando passou do ponto", () => {
    const falas = [
      { de: "nos" as const, texto: "Oii! Você é corretora ou tem imobiliária?" },
      { de: "lead" as const, texto: "Corretora. E vocês, atendem corretor?" },
      { de: "nos" as const, texto: "Simm!" },
      { de: "nos" as const, texto: "Qual a maior dificuldade hoje? E a cidade?" },
    ];
    expect(perguntasFeitas(falas)).toBe(2);
    const ctx = { lead: null, ficha: normalizarFicha({}), estado: "ativa" as const, primeiraResposta: false };
    expect(montarSistema(comCorretor, { ...ctx, perguntasFeitas: 2 })).toContain("entregue algo de valor");
    expect(montarSistema(comCorretor, { ...ctx, perguntasFeitas: 4 })).toContain("Chega de diagnóstico");
    expect(montarSistema(comCorretor, { ...ctx, perguntasFeitas: 0 })).not.toContain("Você já fez");
  });

  it("sem_verba pode voltar atrás quando o lead diz que consegue", () => {
    const antes = normalizarFicha({ perfil: "corretor", sem_verba: true });
    expect(normalizarFicha({ perfil: "corretor" }, antes).sem_verba).toBe(true);
    expect(normalizarFicha({ perfil: "corretor", sem_verba: false }, antes).sem_verba).toBe(false);
  });
});

describe("linha de um produto", () => {
  const cfg = { ...WA_IA_CONFIG_PADRAO, perfis_qualificados: ["imobiliaria", "construtora", "corretor"] as typeof WA_IA_CONFIG_PADRAO.perfis_qualificados };
  const f = (parcial: Partial<ReturnType<typeof normalizarFicha>>) => ({ ...normalizarFicha({}), ...parcial });

  it("na linha do produto decide o aceite, não a verba", () => {
    const emProduto = { emProduto: true };
    expect(conferirDecisao("continuar", f({ aceita_produto: "sim" }), cfg, emProduto)).toBe("qualificado");
    expect(conferirDecisao("qualificado", f({ perfil: "corretor" }), cfg, emProduto)).toBe("continuar");
    expect(conferirDecisao("nao_qualificado", f({ aceita_produto: "nao" }), cfg, emProduto)).toBe("nao_qualificado");
    // Os três critérios do serviço não qualificam sozinhos nesta linha.
    expect(conferirDecisao("qualificado", f({ perfil: "imobiliaria", investe_trafego: "acima", aceita_investimento: "sim" }), cfg, emProduto)).toBe("continuar");
  });

  it("com um produto de alternativa, ela não encerra antes de oferecer", () => {
    const semVerba = f({ perfil: "corretor", investe_trafego: "abaixo", sem_verba: true });
    expect(conferirDecisao("nao_qualificado", semVerba, cfg, { temAlternativa: true })).toBe("continuar");
    expect(conferirDecisao("nao_qualificado", { ...semVerba, aceita_produto: "nao" }, cfg, { temAlternativa: true })).toBe("nao_qualificado");
    expect(conferirDecisao("nao_qualificado", semVerba, cfg, { temAlternativa: false })).toBe("nao_qualificado");
  });

  it("a resposta carrega a linha e o catálogo entra nas instruções", () => {
    const produto = { id: "p1", nome: "Consultoria Raio-X", o_que_e: "x", entrega: "y", preco: "R$ 200", para_quem: "", conducao: "", nao_dizer: "", mensagem_pagamento: "", oferecer_a_nao_qualificado: true, ativo: true, agenda_ativa: false, agenda_id: null, reuniao_minutos: 60, antecedencia_horas: 24, horarios: {}, stage_agendado_id: null };
    const r = normalizarResposta({ mensagens: ["ok"], decisao: "continuar", linha: "Consultoria Raio-X", ficha: {} }, normalizarFicha({}), cfg, { lista: [produto], atualId: null });
    expect(r.linha).toBe("p1");
    const sistema = montarSistema(cfg, { lead: null, ficha: normalizarFicha({}), estado: "ativa", primeiraResposta: true, produtos: [produto], produtoId: "p1" });
    expect(sistema).toContain("## Consultoria Raio-X");
    expect(sistema).toContain("Linha desta conversa: Consultoria Raio-X");
  });
});
