import { describe, expect, it } from "vitest";
import { corpoParaModelo, lerWebhook, montarEnvio, montarModelo, nomeDoModeloNaMeta, problemasDoModelo, statusDoModelo, valorDaVariavel, variaveisDoCorpo } from "../meta";
import { AUTOMACOES_PRONTAS } from "../rules";

const SEM_MIDIA = { midia_tipo: null, midia_url: null, midia_nome: null };
const PDF = { midia_tipo: "documento" as const, midia_url: "https://exemplo.com/guia.pdf", midia_nome: "guia.pdf" };

describe("variáveis do modelo", () => {
  it("lista sem repetir, na ordem, e converte para o formato da Meta", () => {
    expect(variaveisDoCorpo("Oi, {nome}! Você é {perfil}? Certo, {nome}.")).toEqual(["nome", "perfil"]);
    expect(corpoParaModelo("  Oi, {nome}! Você é {perfil}?  ")).toBe("Oi, {{nome}}! Você é {{perfil}}?");
  });
  it("nunca manda parâmetro vazio", () => {
    expect(valorDaVariavel("nome", { nome: "marina albuquerque" })).toBe("Marina");
    expect(valorDaVariavel("nome", { nome: "" })).toBe("tudo bem");
    expect(valorDaVariavel("perfil", {})).toBe("profissional do mercado");
  });
  it("aponta o que a Meta recusa", () => {
    expect(problemasDoModelo("Oi, {nome}! Tudo certo?", false)).toEqual([]);
    expect(problemasDoModelo("{nome}, me conta", false)[0]).toMatch(/começar com uma variável/);
    expect(problemasDoModelo("Tudo bem, {nome}", false)[0]).toMatch(/terminar com uma variável/);
    expect(problemasDoModelo("Oi {nome} {perfil}!", false)[0]).toMatch(/coladas/);
    expect(problemasDoModelo("", true)[0]).toMatch(/precisa de texto/);
  });
  it("as automações prontas passam nas regras da Meta", () => {
    for (const pronta of AUTOMACOES_PRONTAS) for (const passo of pronta.passos) expect(problemasDoModelo(passo.corpo, false), `${pronta.chave}: ${passo.corpo}`).toEqual([]);
  });
  it("gera um nome de modelo aceito pela Meta", () => {
    expect(nomeDoModeloNaMeta("Disparo: Corretores de João Pessoa!", "ab12cd34-ef56-0000")).toBe("disparo_corretores_de_joao_pessoa_ab12cd34");
    expect(nomeDoModeloNaMeta("???", "ab12cd34")).toBe("modelo_ab12cd34");
  });
});

describe("corpo das chamadas", () => {
  it("texto livre e anexo com legenda", () => {
    expect(montarEnvio({ phone: "5583999990000", corpo: "Oi!", midia: SEM_MIDIA })).toEqual({ messaging_product: "whatsapp", recipient_type: "individual", to: "5583999990000", type: "text", text: { body: "Oi!", preview_url: false } });
    expect(montarEnvio({ phone: "55", corpo: "Segue o guia", midia: PDF })).toMatchObject({ type: "document", document: { link: PDF.midia_url, caption: "Segue o guia", filename: "guia.pdf" } });
  });
  it("modelo com parâmetros nomeados e anexo no cabeçalho", () => {
    const envio = montarEnvio({ phone: "55", corpo: "ignorado", midia: PDF, modelo: { nome: "guia_ab12", idioma: "pt_BR", corpo: "Oi, {nome}! Segue o guia.", variaveis: { nome: "Rafael Monteiro" } } });
    expect(envio).toMatchObject({
      type: "template",
      template: {
        name: "guia_ab12",
        language: { code: "pt_BR" },
        components: [
          { type: "header", parameters: [{ type: "document", document: { link: PDF.midia_url, filename: "guia.pdf" } }] },
          { type: "body", parameters: [{ type: "text", parameter_name: "nome", text: "Rafael" }] },
        ],
      },
    });
    const semVariavel = montarEnvio({ phone: "55", corpo: "", midia: SEM_MIDIA, modelo: { nome: "x", idioma: "pt_BR", corpo: "Olá! Tudo certo?", variaveis: {} } }) as { template: Record<string, unknown> };
    expect(semVariavel.template.components).toBeUndefined();
  });
  it("criação do modelo", () => {
    const m = montarModelo({ id: "1", nome: "Guia", categoria: "utilidade", idioma: "pt_BR", corpo: "Oi, {nome}! Segue o guia.", ...PDF }, "guia_1", "handle123");
    expect(m).toEqual({
      name: "guia_1",
      language: "pt_BR",
      category: "utility",
      parameter_format: "named",
      components: [
        { type: "header", format: "document", example: { header_handle: ["handle123"] } },
        { type: "body", text: "Oi, {{nome}}! Segue o guia.", example: { body_text_named_params: [{ param_name: "nome", example: "Marina" }] } },
      ],
    });
  });
  it("situação do modelo", () => {
    expect(statusDoModelo("APPROVED")).toBe("aprovado");
    expect(statusDoModelo("PENDING")).toBe("em_analise");
    expect(statusDoModelo("PAUSED")).toBe("recusado");
  });
});

describe("webhook", () => {
  const payload = {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "WABA1",
        changes: [
          {
            field: "messages",
            value: {
              metadata: { phone_number_id: "PN1" },
              contacts: [{ wa_id: "5583999990000", profile: { name: "Marina" } }],
              messages: [
                { from: "5583999990000", id: "wamid.A", timestamp: "1796400000", type: "text", text: { body: "Quero saber mais" } },
                { from: "5583999990000", id: "wamid.B", timestamp: "1796400001", type: "image", image: { caption: "olha" } },
                { from: "5583999990000", id: "wamid.C", timestamp: "1796400002", type: "reaction", reaction: { emoji: "👍" } },
                { from: "5583999990000", id: "wamid.D", timestamp: "1796400003", type: "button", button: { text: "Quero o diagnóstico" } },
              ],
              statuses: [
                { id: "wamid.X", status: "delivered", timestamp: "1796400010", pricing: { billable: true, category: "marketing", type: "regular" } },
                { id: "wamid.Y", status: "failed", timestamp: "1796400011", errors: [{ code: 131026, title: "Message undeliverable" }] },
                { id: "wamid.Z", status: "deleted", timestamp: "1796400012" },
              ],
            },
          },
          { field: "message_template_status_update", value: { event: "REJECTED", message_template_id: 123, reason: "INVALID_FORMAT" } },
          { field: "template_category_update", value: { message_template_id: 456, new_category: "MARKETING" } },
        ],
      },
    ],
  };
  it("lê mensagens, status e modelos", () => {
    const e = lerWebhook(payload);
    expect(e.entradas.map((x) => [x.wamid, x.texto, x.nome])).toEqual([
      ["wamid.A", "Quero saber mais", "Marina"],
      ["wamid.B", "[imagem] olha", "Marina"],
      ["wamid.D", "Quero o diagnóstico", "Marina"],
    ]);
    expect(e.entradas[0].em.toISOString()).toBe(new Date(1796400000 * 1000).toISOString());
    expect(e.status).toMatchObject([
      { wamid: "wamid.X", status: "entregue", cobravel: true, categoria: "marketing", erro: null },
      { wamid: "wamid.Y", status: "falhou", erro: "Message undeliverable", cobravel: null },
    ]);
    expect(e.modelos).toEqual([
      { wabaId: "WABA1", idNaMeta: "123", status: "recusado", motivo: "Formato inválido (variáveis ou texto fora das regras)", categoria: null },
      { wabaId: "WABA1", idNaMeta: "456", status: null, motivo: null, categoria: "marketing" },
    ]);
  });
  it("ignora o que não é do WhatsApp", () => {
    expect(lerWebhook({ object: "instagram", entry: [] })).toEqual({ entradas: [], status: [], modelos: [] });
    expect(lerWebhook(null)).toEqual({ entradas: [], status: [], modelos: [] });
  });
});

describe("registro do número", () => {
  it("só bloqueia quando a Meta diz que o número não está em nenhuma API", async () => {
    const { numeroRegistrado, pinValido } = await import("../meta");
    expect(numeroRegistrado("NOT_APPLICABLE")).toBe(false);
    expect(numeroRegistrado("CLOUD_API")).toBe(true);
    expect(numeroRegistrado(undefined)).toBe(true);
    expect(pinValido("123456")).toBe(true);
    expect(pinValido("12345")).toBe(false);
    expect(pinValido("12345a")).toBe(false);
  });
});
