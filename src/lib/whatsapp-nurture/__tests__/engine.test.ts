import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSupabase } from "@/lib/instagram-automation/__tests__/helpers/fake-supabase";
import { AstraCallsError, type AstraCallsClient } from "../astracalls";
import { enqueueSiteLeadNurture, handleAstraCallsWebhook, runWhatsappNurture } from "../engine";

const MONDAY_NOON = new Date("2026-11-30T15:00:00Z"); // segunda, 12h em Fortaleza

function fakeClient(overrides: Partial<Record<keyof AstraCallsClient, unknown>> = {}) {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  let ids = 0;
  const track = (method: string, impl: (...args: any[]) => unknown) => (...args: unknown[]) => { calls.push({ method, args }); return impl(...args); };
  const client = {
    checkContact: track("checkContact", async () => ({ exists: true, jid: "558599998888@s.whatsapp.net", number: "558599998888", lid: "999@lid" })),
    restriction: track("restriction", async () => ({ active: false, secondsRemaining: 0 })),
    newMessageId: track("newMessageId", async () => `MSG${++ids}`),
    typing: track("typing", async () => undefined),
    sendText: track("sendText", async (_to: string, _text: string, id: string) => ({ id })),
    sendDocument: track("sendDocument", async (_to: string, _doc: unknown, id: string) => ({ id })),
    listWebhooks: track("listWebhooks", async () => []),
    addWebhook: track("addWebhook", async () => undefined),
    ...overrides,
  } as unknown as AstraCallsClient;
  return { client, calls };
}

const tick = (db: FakeSupabase, client: AstraCallsClient) =>
  runWhatsappNurture(db as never, { client, now: new Date(), typingPause: false });

describe("sequência de WhatsApp do Guia do Impulsionar", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY_NOON);
    process.env.WHATSAPP_NURTURE_ENABLED = "true";
    process.env.ASTRACALLS_WEBHOOK_SECRET = "segredo";
    process.env.WHATSAPP_BACKLOG_DAILY_LIMIT = "2";
  });
  afterEach(() => {
    vi.useRealTimers();
    delete process.env.WHATSAPP_NURTURE_ENABLED;
    delete process.env.WHATSAPP_BACKLOG_DAILY_LIMIT;
  });

  it("envia o PDF na hora, a pergunta 3 min depois e para quando o lead responde", async () => {
    const db = new FakeSupabase();
    db.seed("leads", { id: "lead-1", perfil: "imobiliaria", pipeline_id: "pipe-1" });
    const queued = await enqueueSiteLeadNurture(db as never, {
      siteKey: "guia-impulsionar", userId: "owner", crmLeadId: "lead-1", siteLeadId: "site-1", name: "maria souza", phone: "(85) 99999-8888",
    });
    expect(queued).toEqual({ queued: true });
    // Segundo envio do mesmo número não cria outra sequência.
    await enqueueSiteLeadNurture(db as never, { siteKey: "guia-impulsionar", userId: "owner", crmLeadId: "lead-1", siteLeadId: "site-2", name: "Maria", phone: "85999998888" });
    expect(db.rows("whatsapp_lead_sequences")).toHaveLength(1);

    const { client, calls } = fakeClient();
    const first = await tick(db, client);
    expect(first).toMatchObject({ sent: 1, failed: 0 });
    const doc = calls.find(call => call.method === "sendDocument")!;
    expect(doc.args[0]).toBe("558599998888@s.whatsapp.net");
    expect((doc.args[1] as { caption: string; url: string }).caption).toMatch(/^Oi, Maria! Aqui é o Lancaster, da Genesy/);
    expect((doc.args[1] as { url: string }).url).toBe("https://genesycompany.com/impulsionar/guia-impulsionar-v2.pdf");
    expect(calls.some(call => call.method === "addWebhook")).toBe(true);

    // Antes dos 3 minutos nada sai.
    vi.setSystemTime(new Date(MONDAY_NOON.getTime() + 60_000));
    expect((await tick(db, client)).sent).toBe(0);

    vi.setSystemTime(new Date(MONDAY_NOON.getTime() + 4 * 60_000));
    expect((await tick(db, client)).sent).toBe(1);
    const question = calls.filter(call => call.method === "sendText").at(-1)!;
    expect(question.args[1]).toContain("a imobiliária está no mercado");

    const sequence = db.rows("whatsapp_lead_sequences")[0];
    expect(sequence).toMatchObject({ step: 2, status: "active", lid: "999@lid" });

    const reply = await handleAstraCallsWebhook(db as never, {
      session: "s", event: "message", timestamp: 1,
      data: { from: "558599998888@s.whatsapp.net", text: "Recebi! Sou corretora há 3 anos", fromMe: false },
    });
    expect(reply.matched).toBe(1);
    expect(db.rows("whatsapp_lead_sequences")[0]).toMatchObject({ status: "replied", last_reply: "Recebi! Sou corretora há 3 anos" });

    // No dia seguinte o acompanhamento não sai, porque ele respondeu.
    vi.setSystemTime(new Date(MONDAY_NOON.getTime() + 25 * 60 * 60_000));
    expect((await tick(db, client)).sent).toBe(0);
    expect(calls.filter(call => call.method === "sendText")).toHaveLength(1);
  });

  it("manda o acompanhamento no dia seguinte e encerra quando não há resposta", async () => {
    const db = new FakeSupabase();
    await enqueueSiteLeadNurture(db as never, { siteKey: "guia-impulsionar", userId: "owner", crmLeadId: null, siteLeadId: null, name: "João", phone: "85988887777" });
    const { client, calls } = fakeClient();
    await tick(db, client);
    vi.setSystemTime(new Date(MONDAY_NOON.getTime() + 4 * 60_000));
    await tick(db, client);
    vi.setSystemTime(new Date(MONDAY_NOON.getTime() + 25 * 60 * 60_000));
    expect((await tick(db, client)).sent).toBe(1);
    expect(calls.filter(call => call.method === "sendText").at(-1)!.args[1]).toMatch(/^Oi, João! Passando só pra saber/);
    expect(db.rows("whatsapp_lead_sequences")[0]).toMatchObject({ status: "completed", step: 3, next_run_at: null });
  });

  it("repete o envio com o mesmo id quando falha", async () => {
    const db = new FakeSupabase();
    await enqueueSiteLeadNurture(db as never, { siteKey: "guia-impulsionar", userId: "owner", crmLeadId: null, siteLeadId: null, name: "Ana", phone: "85977776666" });
    let failures = 1;
    const ids: string[] = [];
    const { client } = fakeClient({
      sendDocument: async (_to: string, _doc: unknown, id: string) => {
        ids.push(id);
        if (failures-- > 0) throw new Error("timeout");
        return { id };
      },
    });
    expect((await tick(db, client)).failed).toBe(1);
    expect(db.rows("whatsapp_lead_sequences")[0]).toMatchObject({ attempts: 1, status: "active", step: 0 });
    vi.setSystemTime(new Date(MONDAY_NOON.getTime() + 3 * 60_000));
    expect((await tick(db, client)).sent).toBe(1);
    expect(ids).toEqual(["MSG1", "MSG1"]);
  });

  it("marca número que não está no WhatsApp e ignora páginas sem material", async () => {
    const db = new FakeSupabase();
    expect(await enqueueSiteLeadNurture(db as never, { siteKey: "scripts-imobiliarios", userId: "o", crmLeadId: null, siteLeadId: null, name: "X", phone: "85977776666" }))
      .toMatchObject({ queued: false, reason: "page_not_enabled" });
    await enqueueSiteLeadNurture(db as never, { siteKey: "guia-impulsionar", userId: "o", crmLeadId: null, siteLeadId: null, name: "X", phone: "85977776666" });
    const { client, calls } = fakeClient({ checkContact: async () => ({ exists: false, jid: null, number: null, lid: null }) });
    expect((await tick(db, client)).invalid).toBe(1);
    expect(db.rows("whatsapp_lead_sequences")[0].status).toBe("invalid");
    expect(calls.some(call => call.method === "sendDocument")).toBe(false);
  });

  it("libera leads antigos um por vez, com intervalo, limite diário e só das 9h às 19h (domingo incluso)", async () => {
    const db = new FakeSupabase();
    ["85911110000", "85922220000", "85933330000"].forEach((phone, i) => {
      db.seed("whatsapp_lead_sequences", {
        id: `old-${i}`, user_id: "owner", sequence_key: "guia_impulsionar", origin: "antigo", lead_id: null, name: `Lead ${i}`,
        phone: `55${phone}`, match_key: phone.slice(0, 2) + phone.slice(-8), status: "queued", step: 0, attempts: 0,
        next_run_at: null, started_at: null, jid: null, lid: null, processing_until: null, replied_at: null,
      });
    });
    const { client, calls } = fakeClient();
    const first = await tick(db, client);
    expect(first).toMatchObject({ released: 1, sent: 1 });
    const caption = (calls.find(call => call.method === "sendDocument")!.args[1] as { caption: string }).caption;
    expect(caption).toContain("Você baixou o Guia do Impulsionar");

    // 5 minutos depois ainda não libera o próximo (intervalo mínimo de 9 min).
    vi.setSystemTime(new Date(MONDAY_NOON.getTime() + 5 * 60_000));
    expect((await tick(db, client)).released).toBe(0);
    vi.setSystemTime(new Date(MONDAY_NOON.getTime() + 20 * 60_000));
    expect((await tick(db, client)).released).toBe(1);
    // Limite diário de 2.
    vi.setSystemTime(new Date(MONDAY_NOON.getTime() + 60 * 60_000));
    expect((await tick(db, client)).released).toBe(0);
    // Fora do horário (22h) não libera nada.
    vi.setSystemTime(new Date("2026-12-01T01:00:00Z"));
    expect((await tick(db, client)).released).toBe(0);
    // Domingo às 12h libera o terceiro.
    vi.setSystemTime(new Date("2026-12-06T15:00:00Z"));
    expect((await tick(db, client)).released).toBe(1);
  });

  it("não libera leads antigos com o número restrito", async () => {
    const db = new FakeSupabase();
    db.seed("whatsapp_lead_sequences", {
      id: "old-x", user_id: "owner", sequence_key: "guia_impulsionar", origin: "antigo", name: "Lead", phone: "5585911110000",
      match_key: "8511110000", status: "queued", step: 0, attempts: 0, next_run_at: null, started_at: null, jid: null, lid: null,
      processing_until: null, replied_at: null,
    });
    const { client } = fakeClient({ restriction: async () => ({ active: true, secondsRemaining: 3600 }) });
    expect((await tick(db, client)).released).toBe(0);
    expect(db.rows("whatsapp_lead_sequences")[0].status).toBe("queued");
  });

  it("número desconectado: adia sem gastar tentativa e para a rodada", async () => {
    const db = new FakeSupabase();
    for (const phone of ["85977776666", "85988885555"]) {
      await enqueueSiteLeadNurture(db as never, { siteKey: "guia-impulsionar", userId: "owner", crmLeadId: null, siteLeadId: null, name: "Ana", phone });
    }
    const { client, calls } = fakeClient({
      sendDocument: async () => { throw new AstraCallsError("not paired", 503); },
    });
    const result = await runWhatsappNurture(db as never, { client, now: new Date(), typingPause: false, maxSends: 5 });
    expect(result).toMatchObject({ sessionDown: true, failed: 0 });
    // Só tentou um: parou a rodada na primeira falha de sessão.
    expect(calls.filter(call => call.method === "checkContact")).toHaveLength(1);
    const rows = db.rows("whatsapp_lead_sequences");
    expect(rows.every(row => row.status === "active" && !row.attempts)).toBe(true);
  });

  it("volta para a fila quem falhou só porque o número caiu", async () => {
    const db = new FakeSupabase();
    db.seed("whatsapp_lead_sequences", {
      id: "f1", user_id: "owner", sequence_key: "guia_impulsionar", origin: "novo", lead_id: null, name: "Bia", phone: "5585977776666",
      match_key: "8577776666", status: "failed", step: 0, attempts: 5, next_run_at: null, started_at: null, jid: null, lid: null,
      processing_until: null, replied_at: null, last_error: "AstraCalls 503: not paired",
    });
    db.seed("whatsapp_lead_sequences", {
      id: "f2", user_id: "owner", sequence_key: "guia_impulsionar", origin: "novo", lead_id: null, name: "Caio", phone: "5585966665555",
      match_key: "8566665555", status: "failed", step: 0, attempts: 5, next_run_at: null, started_at: null, jid: null, lid: null,
      processing_until: null, replied_at: null, last_error: "AstraCalls 400: número bloqueado",
    });
    const { client } = fakeClient();
    const result = await tick(db, client);
    expect(result).toMatchObject({ recovered: 1, sent: 1 });
    expect(db.rows("whatsapp_lead_sequences").find(row => row.id === "f1")).toMatchObject({ status: "active", step: 1 });
    expect(db.rows("whatsapp_lead_sequences").find(row => row.id === "f2")).toMatchObject({ status: "failed" });
  });

  it("manda uma mensagem por rodada, primeiro PDFs e depois acompanhamentos", async () => {
    const db = new FakeSupabase();
    const base = { user_id: "owner", sequence_key: "guia_impulsionar", lead_id: null, jid: "x@s.whatsapp.net", lid: null, processing_until: null, replied_at: null, attempts: 0, started_at: null };
    db.seed("whatsapp_lead_sequences", { ...base, id: "follow", origin: "antigo", name: "Duda", phone: "5585911112222", match_key: "8511112222", status: "active", step: 2, next_run_at: "2026-11-30T12:00:00.000Z" });
    db.seed("whatsapp_lead_sequences", { ...base, id: "pdf", origin: "novo", name: "Edu", phone: "5585933334444", match_key: "8533334444", status: "active", step: 0, next_run_at: "2026-11-30T14:00:00.000Z" });
    const { client, calls } = fakeClient();
    expect((await tick(db, client)).sent).toBe(1);
    expect(calls.map(call => call.method)).toContain("sendDocument");
    expect(calls.some(call => call.method === "sendText")).toBe(false);
    expect((await tick(db, client)).sent).toBe(1);
    expect(calls.filter(call => call.method === "sendText")).toHaveLength(1);
  });

  it("não faz nada desligado", async () => {
    delete process.env.WHATSAPP_NURTURE_ENABLED;
    const db = new FakeSupabase();
    expect(await enqueueSiteLeadNurture(db as never, { siteKey: "guia-impulsionar", userId: "o", crmLeadId: null, siteLeadId: null, name: "X", phone: "85977776666" }))
      .toMatchObject({ queued: false, reason: "disabled" });
    const { client, calls } = fakeClient();
    expect((await tick(db, client)).enabled).toBe(false);
    expect(calls).toHaveLength(0);
  });
});
