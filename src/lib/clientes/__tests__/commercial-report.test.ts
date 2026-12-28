import { describe, expect, it } from "vitest";
import { buildCommercialReport, previousGroup, scriptForObjection } from "@/lib/clientes/commercial-report";
import type { CommercialCollection, CommercialResponse } from "@/types/commercial-intelligence";

const ch = (l: string[]) => l.map((label, i) => ({ id: `c${i}`, label, value: label }));
const questions = [
  { id: "q", type: "rating", title: "Qualidade", maxRating: 10 },
  { id: "t", type: "single_choice", title: "Tempo", choices: ch(["Até 5 minutos", "Até 30 minutos", "Até 2 horas", "Mais de 2 horas"]) },
  { id: "c", type: "single_choice", title: "Primeiro contato", choices: ch(["Ligação", "Mensagem no WhatsApp"]) },
  { id: "p", type: "single_choice", title: "Perfil", choices: ch(["Quente", "Frio"]) },
  { id: "v", type: "number", title: "Quantos avançaram para visita?" },
];
const collection = {
  id: "c1", name: "Semana 2", period_start: "2026-12-01", period_end: "2026-12-07", expected_responses: 4, ai_diagnosis: null,
  meta_snapshot: { questions },
  developments: [
    { name: "Áurea", campaignIds: [], campaignNames: [], spend: 1000, leads: 50, impressions: 0, clicks: 0 },
    { name: "Reserva", campaignIds: [], campaignNames: [], spend: 1000, leads: 20, impressions: 0, clicks: 0 },
  ],
} as unknown as CommercialCollection;
const resp = (broker: string, dev: string, score: number, t: string, c: string, objection: string | null) => ({
  id: `${broker}${dev}`, collection_id: "c1", broker_id: broker, broker_name: broker, development_name: dev, score, objection,
  completed_at: "2026-12-05T10:00:00Z", answers: { q: score, t, c, p: score >= 7 ? "Quente" : "Frio", v: score >= 7 ? 3 : 1 },
}) as CommercialResponse;
const responses = [
  resp("ana", "Áurea", 8, "Até 5 minutos", "Ligação", "Preço"),
  resp("bia", "Reserva", 4, "Mais de 2 horas", "Mensagem no WhatsApp", "preço"),
];

describe("análise comercial (para o cliente)", () => {
  const r = buildCommercialReport({ clientName: "X", collection, responses }, "comercial");

  it("mostra o time, sem verba nem CPL", () => {
    expect(r.kpis.map((k) => [k.label, k.value])).toEqual([
      ["Adesão do time", "50%"],
      ["Contato em até 5 min", "50%"],
      ["Começam pela ligação", "50%"],
      ["Visitas ou reuniões", "4"],
    ]);
    expect(r.developments).toBeNull();
    expect(JSON.stringify(r)).not.toMatch(/CPL|R\$/);
    expect(r.firstContact.time).toEqual({ r5: 50, r30: 0, r2h: 0, rmais: 50, total: 2 });
  });

  it("separa perguntas do time e lista o primeiro contato de cada corretor", () => {
    expect(r.questions).toEqual([]); // visitas já estão nos números
    expect(r.brokers?.map((b) => [b.name, b.time, b.channel])).toEqual([
      ["ana", "Até 5 minutos", "Ligação"],
      ["bia", "Mais de 2 horas", "Mensagem no WhatsApp"],
    ]);
    expect(r.actions[0]).toMatchObject({ title: "Primeiro contato em até 5 minutos", owner: "Todo o time", check: { key: "r5", from: 50, target: 80 } });
    expect(r.objections[0]).toMatchObject({ label: "Preço", count: 2 });
    expect(r.objections[0].script).toMatch(/parcela/);
    expect(r.brokers?.map((b) => b.status)).toEqual(["referencia", "acompanhar"]);
  });
});

describe("nota, combinados e evolução", () => {
  const prev = { ...collection, id: "c0", name: "Semana 1", period_end: "2026-11-30" } as CommercialCollection;
  const prevResponses = [
    resp("ana", "Áurea", 6, "Até 30 minutos", "Mensagem no WhatsApp", "Preço"),
    resp("bia", "Reserva", 4, "Mais de 2 horas", "Mensagem no WhatsApp", "Preço"),
  ];
  const r = buildCommercialReport({ clientName: "X", collection, responses, previous: { collection: prev, responses: prevResponses }, history: [{ collection: prev, responses: prevResponses }, { collection, responses }] }, "comercial");

  it("dá uma nota de 0 a 100 com o ponto mais fraco", () => {
    // velocidade 50, ligação 50, adesão 50 → 50
    expect(r.verdict).toMatchObject({ score: 50, tone: "warn" });
    expect(r.verdict?.delta).toBeGreaterThan(0);
  });

  it("confere os combinados da coleta anterior", () => {
    const byTitle = Object.fromEntries(r.followUps.map((f) => [f.title, f.status]));
    expect(byTitle["Primeiro contato em até 5 minutos"]).toBe("hit"); // meta 30%, chegou a 50%
    expect(byTitle["Ligar antes de mandar mensagem"]).toBe("hit"); // meta 30%, chegou a 50%
    expect(byTitle["Todo o time responde a análise"]).toBe("miss"); // 50% → 50%
  });

  it("monta a evolução das coletas", () => {
    expect(r.trend?.labels).toEqual(["30/11", "07/12"]);
    expect(r.trend?.lines.find((l) => l.label === "Até 5 min")?.values).toEqual([0, 50]);
  });

  it("sugere resposta para objeções comuns", () => {
    expect(scriptForObjection("Entrada alta")).toMatch(/entrada parcelada/);
    expect(scriptForObjection("Localização")).toMatch(/perto/);
    expect(scriptForObjection("xyz")).toBeNull();
  });
});

describe("análise de marketing", () => {
  const r = buildCommercialReport({ clientName: "X", collection, responses }, "marketing");

  it("traz leads, verba, CPL e empreendimentos", () => {
    expect(r.kpis.map((k) => k.label)).toEqual(["Percepção dos leads", "Leads", "Investimento", "Custo por lead"]);
    expect(r.developments?.map((d) => [d.name, d.averageScore, d.tone])).toEqual([["Áurea", 8, "ok"], ["Reserva", 4, "crit"]]);
    expect(r.questions.map((q) => q.title)).toEqual(["Qualidade", "Perfil"]);
    expect(r.firstContact.time).toBeNull();
    expect(r.brokers).toBeNull();
  });

  it("compara com a coleta anterior", () => {
    const prev = { ...collection, id: "c0", period_end: "2026-11-30" } as CommercialCollection;
    const groups = [{ collection, responses }, { collection: prev, responses: [responses[1]] }];
    const previous = previousGroup(groups, collection);
    expect(previous?.collection.id).toBe("c0");
    const withPrev = buildCommercialReport({ clientName: "X", collection, responses, previous }, "marketing");
    expect(withPrev.kpis[0].delta).toEqual({ text: "+2 vs anterior", good: true });
  });
});
