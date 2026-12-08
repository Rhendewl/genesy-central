import { describe, expect, it } from "vitest";
import {
  AUTOMACOES_PRONTAS, comNonoDigito, contemPalavra, diasComFalha, explicarFalha, falhaDeEntrega, decidirEnvio, dentroDoHorario, janelaAberta, midiaTipoDoNome, normalizarAcoesDoDisparo, normalizarFiltros, normalizarGatilhoConfig,
  normalizarPassos, pediuParaParar, pendenciasDaAutomacao, proximoHorario, renderizar, type ContextoEnvio,
} from "../rules";
import { gatilhoCasa } from "../engine";
import { destinatariosDosLeads, funilDe, type LeadDoPublico } from "../server";
import { WA_CONFIG_PADRAO } from "../types";

// 12h em Fortaleza (UTC-3) numa quarta-feira.
const MEIO_DIA = new Date("2026-12-02T15:00:00Z");
const NOITE = new Date("2026-12-03T01:30:00Z"); // 22h30 de quarta
const DOMINGO = new Date("2026-12-06T15:00:00Z");

const contexto = (parte: Partial<ContextoEnvio> = {}): ContextoEnvio => ({
  agora: MEIO_DIA,
  config: WA_CONFIG_PADRAO,
  origem: "disparo",
  respeitarHorario: true,
  contato: { opt_out_at: null, last_inbound_at: null, assumido_por: null },
  enviadasHoje: 0,
  modeloStatus: "aprovado",
  ...parte,
});

describe("janela de 24h", () => {
  it("abre com a mensagem do lead e fecha depois de 24h", () => {
    expect(janelaAberta(new Date(MEIO_DIA.getTime() - 23 * 3600_000), MEIO_DIA)).toBe(true);
    expect(janelaAberta(new Date(MEIO_DIA.getTime() - 25 * 3600_000), MEIO_DIA)).toBe(false);
    expect(janelaAberta(null, MEIO_DIA)).toBe(false);
  });
});

describe("horário de envio", () => {
  it("usa o horário de Fortaleza", () => {
    expect(dentroDoHorario(WA_CONFIG_PADRAO, MEIO_DIA)).toBe(true);
    expect(dentroDoHorario(WA_CONFIG_PADRAO, NOITE)).toBe(false);
  });
  it("empurra para a próxima abertura", () => {
    expect(proximoHorario(WA_CONFIG_PADRAO, NOITE).toISOString()).toBe("2026-12-03T12:00:00.000Z"); // quinta, 9h
    expect(proximoHorario(WA_CONFIG_PADRAO, MEIO_DIA)).toBe(MEIO_DIA);
  });
  it("pula o domingo quando a conta não envia aos domingos", () => {
    const semDomingo = { ...WA_CONFIG_PADRAO, envia_domingo: false };
    expect(dentroDoHorario(semDomingo, DOMINGO)).toBe(false);
    expect(proximoHorario(semDomingo, DOMINGO).toISOString()).toBe("2026-12-07T12:00:00.000Z");
  });
});

describe("decidirEnvio", () => {
  it("nunca envia para quem pediu para parar", () => {
    expect(decidirEnvio(contexto({ contato: { opt_out_at: "2026-12-01T00:00:00Z", last_inbound_at: MEIO_DIA.toISOString(), assumido_por: null } })).acao).toBe("pular");
  });
  it("fora da janela só sai com modelo aprovado", () => {
    expect(decidirEnvio(contexto())).toEqual({ acao: "enviar", comoModelo: true });
    expect(decidirEnvio(contexto({ modeloStatus: "em_analise" })).acao).toBe("aguardar_aprovacao");
    expect(decidirEnvio(contexto({ modeloStatus: "recusado" })).acao).toBe("falhar");
    expect(decidirEnvio(contexto({ modeloStatus: null })).acao).toBe("falhar");
  });
  it("dentro da janela o texto livre sai sem modelo", () => {
    const contato = { opt_out_at: null, last_inbound_at: new Date(MEIO_DIA.getTime() - 3600_000).toISOString(), assumido_por: null };
    expect(decidirEnvio(contexto({ contato, modeloStatus: null }))).toEqual({ acao: "enviar", comoModelo: false });
  });
  it("adia fora do horário, menos a mensagem escrita por uma pessoa", () => {
    expect(decidirEnvio(contexto({ agora: NOITE })).acao).toBe("adiar");
    expect(decidirEnvio(contexto({ agora: NOITE, respeitarHorario: false })).acao).toBe("enviar");
    expect(decidirEnvio(contexto({ agora: NOITE, origem: "manual" })).acao).toBe("enviar");
  });
  it("respeita o limite diário por contato", () => {
    const d = decidirEnvio(contexto({ enviadasHoje: 3 }));
    expect(d.acao).toBe("adiar");
    if (d.acao === "adiar") expect(d.para.toISOString()).toBe("2026-12-03T12:00:00.000Z");
    expect(decidirEnvio(contexto({ enviadasHoje: 3, origem: "manual" })).acao).toBe("enviar");
  });
  it("automação não fala por cima de quem assumiu o atendimento", () => {
    const contato = { opt_out_at: null, last_inbound_at: null, assumido_por: "u1" };
    expect(decidirEnvio(contexto({ origem: "automacao", contato })).acao).toBe("pular");
    expect(decidirEnvio(contexto({ origem: "disparo", contato })).acao).toBe("enviar");
  });
});

describe("texto", () => {
  it("troca as variáveis e some com a que não tem valor", () => {
    expect(renderizar("Oi, {nome}! Tudo bem?", { nome: "marina albuquerque" })).toBe("Oi, Marina! Tudo bem?");
    expect(renderizar("Oi, {nome}! Tudo bem?", { nome: "" })).toBe("Oi! Tudo bem?");
    expect(renderizar("{nome}, me conta", { nome: null })).toBe("me conta");
    expect(renderizar("Você é {perfil}?", { perfil: "Corretor" })).toBe("Você é Corretor?");
  });
  it("reconhece o pedido de parar sem confundir com conversa", () => {
    expect(pediuParaParar("PARAR")).toBe(true);
    expect(pediuParaParar("Não quero mais.")).toBe(true);
    expect(pediuParaParar("pode parar de me ligar e mandar por aqui?")).toBe(false);
  });
  it("casa palavra-chave ignorando acento e caixa", () => {
    expect(contemPalavra("Qual o PREÇO?", ["preco"])).toBe(true);
    expect(contemPalavra("Bom dia", ["preço"])).toBe(false);
    expect(contemPalavra("qualquer coisa", [])).toBe(true);
  });
  it("classifica o anexo pelo nome", () => {
    expect(midiaTipoDoNome("foto.JPG")).toBe("imagem");
    expect(midiaTipoDoNome("guia.pdf")).toBe("documento");
    expect(midiaTipoDoNome("video.mp4")).toBe("video");
    expect(midiaTipoDoNome("virus.exe")).toBeNull();
  });
});

describe("normalização", () => {
  it("limpa filtros e passos vindos do painel", () => {
    expect(normalizarFiltros({ perfis: ["corretor", "corretor", 3], tags: "x" })).toMatchObject({ perfis: ["corretor"], tags: [], pipeline_ids: [] });
    const passos = normalizarPassos([{ corpo: "oi", atraso_minutos: -5, midia_url: "http://inseguro", midia_tipo: "imagem" }]);
    expect(passos[0]).toMatchObject({ id: "p1", atraso_minutos: 0, midia_url: null, midia_tipo: null, respeitar_horario: true });
    expect(normalizarGatilhoConfig("sem_resposta", { dias: 999 }).dias).toBe(60);
  });
  it("aponta o que falta para ativar", () => {
    expect(pendenciasDaAutomacao({ nome: "", gatilho_tipo: "entrou_etapa", gatilho_config: {}, passos: [] })).toHaveLength(3);
    for (const pronta of AUTOMACOES_PRONTAS) {
      const passos = normalizarPassos(pronta.passos);
      expect(passos.length).toBe(pronta.passos.length);
      expect(passos.every((p) => p.corpo.trim())).toBe(true);
    }
  });
});

describe("gatilhos", () => {
  const lead = { pipeline_id: "p1", stage_id: "s1", perfil: "corretor", source: "site_guia_impulsionar", origin_id: null };
  it("lead novo casa por origem, pipeline e perfil", () => {
    expect(gatilhoCasa({ gatilho_tipo: "lead_novo", gatilho_config: { origens: ["source:site_guia_impulsionar"] } }, lead, {})).toBe(true);
    expect(gatilhoCasa({ gatilho_tipo: "lead_novo", gatilho_config: { origens: ["source:meta_ads"] } }, lead, {})).toBe(false);
    expect(gatilhoCasa({ gatilho_tipo: "lead_novo", gatilho_config: { pipeline_ids: ["p1"], perfis: ["imobiliaria"] } }, lead, {})).toBe(false);
  });
  it("etapa e etiqueta exigem a escolha", () => {
    expect(gatilhoCasa({ gatilho_tipo: "entrou_etapa", gatilho_config: { stage_ids: ["s2"] } }, lead, { stageId: "s2" })).toBe(true);
    expect(gatilhoCasa({ gatilho_tipo: "entrou_etapa", gatilho_config: {} }, lead, { stageId: "s2" })).toBe(false);
    expect(gatilhoCasa({ gatilho_tipo: "tag_adicionada", gatilho_config: { tag_ids: ["t1"] } }, lead, { tagId: "t9" })).toBe(false);
  });
});

describe("público e funil", () => {
  const lead = (id: string, contact: string | null): LeadDoPublico => ({ id, name: `Lead ${id}`, contact, pipeline_id: null, stage_id: null, perfil: null, tags: [], source: "manual", origin_id: null, campaign_name: null, assigned_to: null, created_at: "2026-12-01T00:00:00Z" });
  it("um destinatário por número, ignorando o nono dígito", () => {
    const r = destinatariosDosLeads([lead("a", "(83) 99687-3667"), lead("b", "558396873667"), lead("c", "instagram:@fulano"), lead("d", null)]);
    expect(r.destinatarios.map((d) => d.lead_id)).toEqual(["a"]);
    expect(r.repetidos).toBe(1);
    expect(r.semWhatsapp).toBe(2);
  });
  it("conta o funil e quem respondeu depois do envio", () => {
    const f = funilDe([
      { status: "simulada", enviada_em: "2026-12-01T10:00:00Z", wa_contatos: { last_inbound_at: "2026-12-01T11:00:00Z" } },
      { status: "simulada", enviada_em: "2026-12-01T10:00:00Z", wa_contatos: { last_inbound_at: "2026-11-30T11:00:00Z" } },
      { status: "fila", enviada_em: null },
      { status: "aguardando_aprovacao", enviada_em: null },
      { status: "falhou", enviada_em: null },
      { status: "cancelada", enviada_em: null },
    ]);
    expect(f).toMatchObject({ total: 6, enviadas: 2, respondidas: 1, na_fila: 1, aguardando_aprovacao: 1, falhas: 1, puladas: 1 });
  });
});

describe("ações do disparo no CRM", () => {
  const etapa = "3f1c2a52-9a0b-4c1d-8e2f-1a2b3c4d5e6f";
  it("aceita etapa e lembrete válidos", () => {
    expect(normalizarAcoesDoDisparo({ mover_para_stage_id: etapa, lembrete: { titulo: "  Fazer follow 02 ", quando: "2026-12-09T10:00:00-03:00" } })).toEqual({
      mover_para_stage_id: etapa,
      lembrete: { titulo: "Fazer follow 02", quando: "2026-12-09T13:00:00.000Z" },
      etiqueta: null,
    });
  });
  it("descarta o que vier inválido", () => {
    expect(normalizarAcoesDoDisparo({ mover_para_stage_id: "etapa-2", lembrete: { titulo: "", quando: "amanhã" } })).toEqual({ mover_para_stage_id: null, lembrete: null, etiqueta: null });
    expect(normalizarAcoesDoDisparo({ lembrete: { titulo: "Ligar", quando: "sem data" } }).lembrete).toBeNull();
    expect(normalizarAcoesDoDisparo(null)).toEqual({ mover_para_stage_id: null, lembrete: null, etiqueta: null });
  });
});

describe("mensagem não entregue", () => {
  it("põe o nono dígito só em celular de 8 números", () => {
    expect(comNonoDigito("552199671234")).toBe("5521999671234");
    expect(comNonoDigito("5521999671234")).toBe("5521999671234");
    expect(comNonoDigito("552133334444")).toBe("552133334444"); // fixo
  });
  it("reconhece a falha de entrega pelo código ou pelo texto", () => {
    expect(falhaDeEntrega(131026, null)).toBe(true);
    expect(falhaDeEntrega(null, "Message Undeliverable.")).toBe(true);
    expect(falhaDeEntrega(131049, "In order to maintain a healthy ecosystem engagement")).toBe(false);
  });
  it("conta dias diferentes no horário de Fortaleza", () => {
    // 23h e 23h30 do dia 8 em Fortaleza (já dia 9 em UTC) são o mesmo dia.
    expect(diasComFalha(["2026-12-09T02:00:00Z", "2026-12-09T02:30:00Z"])).toBe(1);
    expect(diasComFalha(["2026-12-08T21:46:00Z", "2026-12-09T13:00:00Z"])).toBe(2);
  });
});

describe("explicação da falha", () => {
  it("separa as causas e diz se vale tentar de novo", () => {
    expect(explicarFalha("falhou", 131026, "Message Undeliverable.")).toMatchObject({ tipo: "sem_whatsapp", reenviar: "amanha" });
    expect(explicarFalha("falhou", null, "In order to maintain a healthy ecosystem engagement, the message failed to be delivered.")).toMatchObject({ tipo: "limite_marketing", reenviar: "amanha" });
    expect(explicarFalha("falhou", 130472, "Failed to send message because this user's phone number is part of an experiment")).toMatchObject({ tipo: "experimento_meta", reenviar: "nao" });
    expect(explicarFalha("pulada", null, "Pediu para parar")).toMatchObject({ tipo: "pulada", reenviar: "nao" });
    expect(explicarFalha("falhou", 131000, "Something went wrong")).toMatchObject({ tipo: "outra", reenviar: "agora" });
  });
  it("guarda a etiqueta nas ações do disparo", () => {
    expect(normalizarAcoesDoDisparo({ etiqueta: "  Recebeu follow 01 " }).etiqueta).toBe("Recebeu follow 01");
  });
});
