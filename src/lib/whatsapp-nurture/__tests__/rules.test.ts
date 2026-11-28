import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  backlogGapMs, documentCaption, parseGapRange, experienceQuestion, firstName, followUpMessage, isBusinessTime,
  nextBusinessTime, nextStepAt, normalizeBrazilPhone, normalizePerfil, parseInboundMessage, phoneMatchKey,
  startOfLocalDay,
} from "../rules";
import { validAstraCallsSignature } from "../signature";

// Instantes em UTC; Fortaleza = UTC-3.
const at = (iso: string) => new Date(iso);

describe("telefone", () => {
  it("normaliza formatos do formulário para 55 + DDD + número", () => {
    expect(normalizeBrazilPhone("(85) 99999-8888")).toBe("5585999998888");
    expect(normalizeBrazilPhone("+55 85 9999-8888")).toBe("558599998888");
    expect(normalizeBrazilPhone("085 99999 8888")).toBe("5585999998888");
    expect(normalizeBrazilPhone("12345")).toBeNull();
    expect(normalizeBrazilPhone("")).toBeNull();
  });

  it("casa números com e sem o 9º dígito e JIDs", () => {
    expect(phoneMatchKey("5585999998888")).toBe("8599998888");
    expect(phoneMatchKey("558599998888@s.whatsapp.net")).toBe("8599998888");
    expect(phoneMatchKey("558599998888:12@s.whatsapp.net")).toBe("8599998888");
    expect(phoneMatchKey("123")).toBeNull();
  });
});

describe("horário comercial (Fortaleza)", () => {
  it("reconhece a janela de todos os dias, 9h às 19h", () => {
    expect(isBusinessTime(at("2026-11-30T12:00:00Z"))).toBe(true);  // seg 9h
    expect(isBusinessTime(at("2026-11-30T11:59:00Z"))).toBe(false); // seg 8h59
    expect(isBusinessTime(at("2026-11-30T22:00:00Z"))).toBe(false); // seg 19h
    expect(isBusinessTime(at("2026-11-29T15:00:00Z"))).toBe(true);  // domingo 12h
    expect(isBusinessTime(at("2026-11-28T15:00:00Z"))).toBe(true);  // sábado 12h
  });

  it("empurra para o próximo horário útil", () => {
    expect(nextBusinessTime(at("2026-11-30T10:00:00Z")).toISOString()).toBe("2026-11-30T12:00:00.000Z"); // seg 7h → 9h
    expect(nextBusinessTime(at("2026-11-28T23:00:00Z")).toISOString()).toBe("2026-11-29T12:00:00.000Z"); // sáb 20h → dom 9h
    expect(nextBusinessTime(at("2026-12-01T02:30:00Z")).toISOString()).toBe("2026-12-01T12:00:00.000Z"); // seg 23h30 → ter 9h
    const inside = at("2026-11-30T15:00:00Z");
    expect(nextBusinessTime(inside)).toBe(inside);
  });

  it("calcula o início do dia local", () => {
    expect(startOfLocalDay(at("2026-11-30T02:00:00Z")).toISOString()).toBe("2026-11-29T03:00:00.000Z");
  });

  it("agenda a pergunta 3 min depois e o acompanhamento no dia seguinte em horário útil", () => {
    expect(nextStepAt(0, at("2026-11-30T23:30:00Z"))?.toISOString()).toBe("2026-11-30T23:33:00.000Z");
    expect(nextStepAt(1, at("2026-11-30T23:33:00Z"))?.toISOString()).toBe("2026-12-02T12:00:00.000Z"); // ter 20h33 → qua 9h
    expect(nextStepAt(1, at("2026-11-30T15:00:00Z"))?.toISOString()).toBe("2026-12-01T15:00:00.000Z");
    expect(nextStepAt(2, at("2026-11-30T15:00:00Z"))).toBeNull();
  });

  it("lê o intervalo configurado e cai no padrão se for inválido", () => {
    expect(parseGapRange("4-6")).toEqual({ min: 4, max: 6 });
    expect(parseGapRange(" 3 - 3 ")).toEqual({ min: 3, max: 3 });
    expect(parseGapRange("")).toEqual({ min: 9, max: 16 });
    expect(parseGapRange("6-4")).toEqual({ min: 9, max: 16 });
    expect(parseGapRange("0-5")).toEqual({ min: 9, max: 16 });
    for (const id of ["a", "b", "c", "0f8e"]) {
      const gap = backlogGapMs(id, { min: 4, max: 6 }) / 60_000;
      expect(gap).toBeGreaterThanOrEqual(4);
      expect(gap).toBeLessThanOrEqual(6);
    }
  });

  it("intervalo entre leads antigos fica entre 9 e 16 minutos", () => {
    for (const id of ["a", "b", "c", "0f8e", "lead-123"]) {
      const gap = backlogGapMs(id) / 60_000;
      expect(gap).toBeGreaterThanOrEqual(9);
      expect(gap).toBeLessThanOrEqual(16);
    }
  });
});

describe("mensagens", () => {
  it("apresenta como Lancaster e usa o primeiro nome", () => {
    expect(firstName("maria clara souza")).toBe("Maria");
    expect(firstName("11999")).toBe("");
    expect(documentCaption("novo", "Maria")).toMatch(/^Oi, Maria! Aqui é o Lancaster, da Genesy/);
    expect(documentCaption("antigo", "")).toMatch(/^Oi! Aqui é o Lancaster, da Genesy\. Você baixou/);
  });

  it("pergunta sobre experiência conforme o perfil e o acompanhamento não oferece nada", () => {
    expect(normalizePerfil("Imobiliária")).toBe("imobiliaria");
    expect(normalizePerfil("Construtora/Incorporadora")).toBe("construtora");
    expect(normalizePerfil("corretor")).toBe("corretor");
    expect(experienceQuestion("corretor", "Ana")).toContain("há quanto tempo você atua");
    expect(experienceQuestion("imobiliaria", "Ana")).toContain("a imobiliária está no mercado");
    expect(experienceQuestion("construtora", "")).toMatch(/^Me conta uma coisa: como vocês/);
    expect(followUpMessage("Ana")).not.toMatch(/análise|gratuit|oferta/i);
  });
});

describe("webhook do AstraCalls", () => {
  it("extrai remetentes de uma mensagem recebida", () => {
    const parsed = parseInboundMessage({
      session: "s1", event: "message", timestamp: 1,
      data: { id: "ABC", from: "558599998888@s.whatsapp.net", text: "Oi, recebi sim", raw: { Info: { SenderAlt: "53863285534946@lid", IsFromMe: false } } },
    });
    expect(parsed).toMatchObject({ fromMe: false, isGroup: false, text: "Oi, recebi sim", messageId: "ABC" });
    expect(parsed?.senders.sort()).toEqual(["53863285534946@lid", "558599998888@s.whatsapp.net"]);
  });

  it("marca mensagens próprias, de grupo e ignora outros eventos", () => {
    expect(parseInboundMessage({ event: "message", data: { from: "558599998888@s.whatsapp.net", fromMe: true } })?.fromMe).toBe(true);
    expect(parseInboundMessage({ event: "message", data: { chat: "1203630@g.us", sender: "558599998888@s.whatsapp.net" } })?.isGroup).toBe(true);
    expect(parseInboundMessage({ event: "receipt", data: {} })).toBeNull();
    expect(parseInboundMessage(null)).toBeNull();
  });

  it("valida a assinatura HMAC", () => {
    const body = JSON.stringify({ event: "message" });
    const sig = createHmac("sha256", "segredo").update(body).digest("hex");
    expect(validAstraCallsSignature(body, `sha256=${sig}`, "segredo")).toBe(true);
    expect(validAstraCallsSignature(body, sig, "segredo")).toBe(true);
    expect(validAstraCallsSignature(body, "sha256=00", "segredo")).toBe(false);
    expect(validAstraCallsSignature(body, null, "segredo")).toBe(false);
  });
});
