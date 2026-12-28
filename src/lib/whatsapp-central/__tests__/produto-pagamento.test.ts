import { describe, expect, it, vi } from "vitest";
import { lerWebhook, montarEnvio, problemasDoModelo } from "../meta";
import { agendarLembretes } from "../lembretes-server";
import { aplicarPagamento, avisosDoProduto, falaSemOLead, instrucoesDaLinha, mandouAnexo, normalizarLembretes, normalizarProduto, pagamentoPronto } from "../produtos";
import { decidirEnvio, renderizar } from "../rules";
import { WA_CONFIG_PADRAO } from "../types";

const base = { nome: "Consultoria Raio-X", o_que_e: "Uma chamada", entrega: "Um plano", preco: "R$ 200" };
const comPix = normalizarProduto({ ...base, pagamento_antes: true, mensagem_pagamento: "Pix: financeiro@exemplo.com\nMande o comprovante por aqui." }, "p1");

describe("mensagem de pagamento", () => {
  it("não está pronta vazia nem com espaço por preencher", () => {
    expect(pagamentoPronto({ mensagem_pagamento: "" })).toBe(false);
    expect(pagamentoPronto({ mensagem_pagamento: "Pix: [CHAVE PIX]" })).toBe(false);
    expect(pagamentoPronto({ mensagem_pagamento: "Cartão: [LINK DO CARTÃO]" })).toBe(false);
    expect(pagamentoPronto(comPix)).toBe(true);
  });
  it("avisa quando o pagamento antes está ligado sem mensagem pronta", () => {
    const p = normalizarProduto({ ...base, pagamento_antes: true, mensagem_pagamento: "Pix: [CHAVE PIX]" }, "p1");
    expect(avisosDoProduto(p)[0]).toMatch(/passado para a equipe/);
    expect(avisosDoProduto(comPix)).toEqual([]);
  });
});

describe("pagamento antes de marcar", () => {
  const resposta = (decisao: string, extra: Record<string, unknown> = {}) => ({ decisao, mensagens: ["Fechado!"], ...extra });
  it("quem aceita recebe os dados e fica aguardando o comprovante", () => {
    const r = aplicarPagamento(resposta("qualificado"), comPix, null);
    expect(r).toMatchObject({ pagamento: "aguardando_comprovante", aceitouAgora: true, aguardando: true });
    expect(r.mensagens).toEqual(["Fechado!", comPix.mensagem_pagamento]);
  });
  it("não repete os dados a cada resposta, só quando o lead pede", () => {
    expect(aplicarPagamento(resposta("qualificado"), comPix, "aguardando_comprovante").mensagens).toEqual(["Fechado!"]);
    expect(aplicarPagamento(resposta("qualificado", { reenviarPagamento: true }), comPix, "aguardando_comprovante").mensagens).toHaveLength(2);
    expect(aplicarPagamento(resposta("qualificado", { reenviarPagamento: true }), comPix, "em_validacao").mensagens).toHaveLength(1);
  });
  it("segura o horário até uma pessoa confirmar", () => {
    expect(aplicarPagamento(resposta("qualificado"), comPix, "em_validacao").aguardando).toBe(true);
    expect(aplicarPagamento(resposta("qualificado"), comPix, "nao_localizado").aguardando).toBe(true);
    expect(aplicarPagamento(resposta("qualificado"), comPix, "confirmado")).toMatchObject({ pagamento: "confirmado", aguardando: false, aceitouAgora: false });
  });
  it("o lead dizer que pagou já pede a verificação, sem precisar de anexo", () => {
    expect(aplicarPagamento(resposta("qualificado", { informouPagamento: true }), comPix, "aguardando_comprovante")).toMatchObject({ pagamento: "em_validacao", aguardando: true });
    expect(aplicarPagamento(resposta("qualificado", { informouPagamento: true }), comPix, "nao_localizado").pagamento).toBe("em_validacao");
    // Não vale antes de receber os dados nem depois de confirmado.
    expect(aplicarPagamento(resposta("qualificado", { informouPagamento: true }), comPix, null).pagamento).toBe("aguardando_comprovante");
    expect(aplicarPagamento(resposta("qualificado", { informouPagamento: true }), comPix, "confirmado").pagamento).toBe("confirmado");
  });
  it("desistiu: o pagamento sai da conversa", () => {
    expect(aplicarPagamento(resposta("nao_qualificado"), comPix, "aguardando_comprovante").pagamento).toBeNull();
  });
  it("produto sem pagamento antes, ou com a mensagem por preencher, segue o fluxo antigo", () => {
    const semAntes = normalizarProduto({ ...base, mensagem_pagamento: "Pix: x@y.com" }, "p2");
    expect(aplicarPagamento(resposta("qualificado"), semAntes, null)).toMatchObject({ pagamento: null, aguardando: false, mensagens: ["Fechado!"] });
    const porPreencher = normalizarProduto({ ...base, pagamento_antes: true, mensagem_pagamento: "Pix: [CHAVE PIX]" }, "p3");
    expect(aplicarPagamento(resposta("qualificado"), porPreencher, null).aguardando).toBe(false);
  });
  it("foto ou documento depois da nossa última fala conta como comprovante", () => {
    expect(mandouAnexo([{ de: "nos", texto: "Pix: ..." }, { de: "lead", texto: "paguei" }, { de: "lead", texto: "[imagem]" }])).toBe(true);
    expect(mandouAnexo([{ de: "nos", texto: "Pix: ..." }, { de: "lead", texto: "[documento] comprovante.pdf" }])).toBe(true);
    expect(mandouAnexo([{ de: "lead", texto: "[imagem]" }, { de: "nos", texto: "Recebi" }, { de: "lead", texto: "ok" }])).toBe(false);
    expect(mandouAnexo([{ de: "nos", texto: "Pix: ..." }, { de: "lead", texto: "[áudio]" }])).toBe(false);
  });
  it("ela só fala sem o lead ter escrito depois de uma conferência", () => {
    expect(falaSemOLead("confirmado")).toBe(true);
    expect(falaSemOLead("nao_localizado")).toBe(true);
    expect(falaSemOLead("em_validacao")).toBe(false);
    expect(falaSemOLead(null)).toBe(false);
  });
  it("as instruções mudam com o passo do pagamento", () => {
    const texto = (pg: Parameters<typeof instrucoesDaLinha>[3]) => instrucoesDaLinha(comPix, [comPix], "ativa", pg);
    expect(texto(null)).toMatch(/vai mandar os dados de pagamento/);
    expect(texto("aguardando_comprovante")).toMatch(/peça um momento para verificar/);
    expect(texto("em_validacao")).toMatch(/Não diga que o pagamento foi confirmado/);
    expect(texto("confirmado")).toMatch(/confirmado pela equipe/);
    expect(texto("aguardando_comprovante")).toMatch(/Nunca escreva chave Pix/);
  });
});

describe("lembretes", () => {
  it("normaliza: um por momento, do mais distante ao mais próximo, sem texto vazio", () => {
    const l = normalizarLembretes([{ minutos_antes: 5, corpo: "c" }, { minutos_antes: 1440, corpo: "a" }, { minutos_antes: 5, corpo: "repetido" }, { minutos_antes: 60, corpo: "" }, { minutos_antes: 0, corpo: "x" }]);
    expect(l.map((x) => x.minutos_antes)).toEqual([1440, 5]);
    expect(l[1].corpo).toBe("c");
  });
  it("as marcações de horário e link entram no texto e no modelo", () => {
    expect(renderizar("Oi, {nome}! Sua chamada: {horario}.\n{link}\nAté lá.", { nome: "marina souza", horario: "quinta, 07/01, às 10:00", link: "https://meet.google.com/abc" })).toBe("Oi, Marina! Sua chamada: quinta, 07/01, às 10:00.\nhttps://meet.google.com/abc\nAté lá.");
    const envio = montarEnvio({ phone: "5583999990000", corpo: "", midia: { midia_tipo: null, midia_url: null, midia_nome: null }, modelo: { nome: "lembrete_x", idioma: "pt_BR", corpo: "Oi, {nome}! Entre por aqui: {link} . Até já.", variaveis: { nome: "Marina", link: "https://meet.google.com/abc" } } }) as { template: { components: { parameters: { parameter_name: string; text: string }[] }[] } };
    expect(envio.template.components[0].parameters).toEqual([{ type: "text", parameter_name: "nome", text: "Marina" }, { type: "text", parameter_name: "link", text: "https://meet.google.com/abc" }]);
    expect(problemasDoModelo("Entre por aqui: {link}", false)[0]).toMatch(/terminar com uma variável/);
  });
  it("agenda só o que ainda está no futuro, com o horário e o link da chamada", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    const db = { from: () => ({ insert }) } as never;
    const agora = new Date("2027-01-06T15:00:00Z");
    const inicio = new Date("2027-01-07T13:00:00Z"); // 10:00 em Fortaleza, 22h depois
    const produto = { lembretes: normalizarLembretes([{ minutos_antes: 1440, corpo: "Amanhã, {nome}: {horario}." }, { minutos_antes: 60, corpo: "Falta uma hora, {nome}." }, { minutos_antes: 5, corpo: "Entre: {link} . Até já." }]) };
    const n = await agendarLembretes(db, "dono", produto, { id: "r1", inicio, meet_url: "https://meet.google.com/abc" }, { id: "c1", lead_id: "l1", nome: "Marina" }, agora);
    expect(n).toBe(2); // o de um dia antes já teria passado
    const linhas = insert.mock.calls[0][0] as { agendada_para: string; corpo: string; origem: string; reuniao_id: string; variaveis: { horario: string } }[];
    expect(linhas.map((l) => l.agendada_para)).toEqual(["2027-01-07T12:00:00.000Z", "2027-01-07T12:55:00.000Z"]);
    expect(linhas[1].corpo).toBe("Entre: https://meet.google.com/abc. Até já.");
    expect(linhas[0]).toMatchObject({ origem: "lembrete", reuniao_id: "r1" });
    expect(linhas[0].variaveis.horario).toBe("quinta, 07/01, às 10:00");
  });
  it("sai como texto com a janela aberta e como modelo aprovado com ela fechada, sem limite diário", () => {
    const ctx = { agora: new Date("2027-01-07T12:00:00Z"), config: { ...WA_CONFIG_PADRAO, limite_contato_dia: 1 }, origem: "lembrete" as const, respeitarHorario: false, enviadasHoje: 5 };
    const contato = { opt_out_at: null, assumido_por: "alguem", last_inbound_at: "2027-01-07T10:00:00Z" };
    expect(decidirEnvio({ ...ctx, contato, modeloStatus: null })).toEqual({ acao: "enviar", comoModelo: false });
    expect(decidirEnvio({ ...ctx, contato: { ...contato, last_inbound_at: "2027-01-01T10:00:00Z" }, modeloStatus: "aprovado" })).toEqual({ acao: "enviar", comoModelo: true });
    expect(decidirEnvio({ ...ctx, contato: { ...contato, last_inbound_at: "2027-01-01T10:00:00Z" }, modeloStatus: "em_analise" })).toEqual({ acao: "aguardar_aprovacao" });
    expect(decidirEnvio({ ...ctx, contato: { ...contato, opt_out_at: "2027-01-02T10:00:00Z" }, modeloStatus: "aprovado" }).acao).toBe("pular");
  });
});

describe("arquivo recebido do lead", () => {
  const payload = (mensagem: Record<string, unknown>) => ({ object: "whatsapp_business_account", entry: [{ id: "waba", changes: [{ field: "messages", value: { metadata: { phone_number_id: "123" }, contacts: [{ wa_id: "5583999990000", profile: { name: "Marina" } }], messages: [{ from: "5583999990000", id: "wamid.1", timestamp: "1800000000", ...mensagem }] } }] }] });
  it("guarda o id da foto ou do documento", () => {
    expect(lerWebhook(payload({ type: "image", image: { id: "m1", mime_type: "image/jpeg" } })).entradas[0]).toMatchObject({ texto: "[imagem]", midia: { id: "m1", tipo: "imagem", nome: null } });
    expect(lerWebhook(payload({ type: "document", document: { id: "m2", filename: "comprovante.pdf" } })).entradas[0].midia).toEqual({ id: "m2", tipo: "documento", nome: "comprovante.pdf" });
  });
  it("texto e áudio seguem sem arquivo", () => {
    expect(lerWebhook(payload({ type: "text", text: { body: "oi" } })).entradas[0].midia).toBeNull();
    expect(lerWebhook(payload({ type: "audio", audio: { id: "m3" } })).entradas[0].midia).toBeNull();
  });
});
