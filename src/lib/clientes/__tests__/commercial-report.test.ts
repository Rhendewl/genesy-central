import { describe, expect, it } from "vitest";
import { buildCommercialReport, previousGroup } from "@/lib/clientes/commercial-report";
import type { CommercialCollection, CommercialResponse } from "@/types/commercial-intelligence";

const ch = (l: string[]) => l.map((label, i) => ({ id: `c${i}`, label, value: label }));
const questions = [
  { id: "q", type: "rating", title: "Qualidade", maxRating: 10 },
  { id: "t", type: "single_choice", title: "Tempo", choices: ch(["Até 5 minutos", "Até 30 minutos", "Até 2 horas", "Mais de 2 horas"]) },
  { id: "c", type: "single_choice", title: "Primeiro contato", choices: ch(["Ligação", "Mensagem no WhatsApp"]) },
  { id: "p", type: "single_choice", title: "Perfil", choices: ch(["Quente", "Frio"]) },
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
  completed_at: "2026-12-05T10:00:00Z", answers: { q: score, t, c, p: score >= 7 ? "Quente" : "Frio" },
}) as CommercialResponse;
const responses = [
  resp("ana", "Áurea", 8, "Até 5 minutos", "Ligação", "Preço"),
  resp("bia", "Reserva", 4, "Mais de 2 horas", "Mensagem no WhatsApp", "preço"),
];

describe("relatório da análise comercial", () => {
  const r = buildCommercialReport({ clientName: "X", collection, responses });

  it("resume números, primeiro contato e empreendimentos", () => {
    expect(r.metrics).toMatchObject({ responses: 2, brokers: 2, averageScore: 6, leads: 70, responseRate: 50 });
    expect(r.firstContact.time).toEqual({ r5: 50, r30: 0, r2h: 0, rmais: 50, total: 2 });
    expect(r.firstContact.channel).toEqual({ msg: 50, lig: 50, total: 2 });
    expect(r.developments.map((d) => [d.name, d.averageScore, d.tone])).toEqual([["Áurea", 8, "ok"], ["Reserva", 4, "crit"]]);
  });

  it("junta objeções repetidas e prioriza ações de atendimento", () => {
    expect(r.objections).toEqual([{ label: "Preço", count: 2 }]);
    expect(r.actions[0]).toMatch(/5 minutos/);
    expect(r.questions.map((q) => q.title)).toEqual(["Qualidade", "Perfil"]);
  });

  it("compara com a coleta anterior", () => {
    const prev = { ...collection, id: "c0", period_end: "2026-11-30" } as CommercialCollection;
    const groups = [{ collection, responses }, { collection: prev, responses: [responses[1]] }];
    const previous = previousGroup(groups, collection);
    expect(previous?.collection.id).toBe("c0");
    const withPrev = buildCommercialReport({ clientName: "X", collection, responses, previous });
    expect(withPrev.deltas.averageScore).toBe(2);
  });
});
