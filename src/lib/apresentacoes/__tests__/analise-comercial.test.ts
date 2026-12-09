import { describe, expect, it } from "vitest";
import { canalContato, comoFala, faixaTempo, lerPerguntas, resumirColeta, sugerirMapa } from "../analise-comercial";

const ch = (labels: string[]) => labels.map((label, i) => ({ id: `choice-${i + 1}`, label, value: label }));

const perguntas = lerPerguntas([
  { id: "quality_score", type: "rating", title: "Como você avalia a qualidade dos leads?", maxRating: 10 },
  { id: "response_time", type: "single_choice", title: "Em quanto tempo os leads foram atendidos?", choices: ch(["Até 5 minutos", "Até 30 minutos", "Até 2 horas", "Mais de 2 horas"]) },
  { id: "primeiro", type: "single_choice", title: "Qual é o primeiro contato com o lead?", choices: ch(["Mensagem no WhatsApp", "Ligação", "Áudio"]) },
  { id: "objecao", type: "long_text", title: "Qual foi a principal objeção?" },
  { id: "answer_rate", type: "rating", title: "Como você avalia a taxa de retorno dos leads?", maxRating: 10 },
]);

describe("análise comercial → alinhamento", () => {
  it("reconhece faixas de tempo", () => {
    expect(faixaTempo("Até 5 minutos")).toBe("r5");
    expect(faixaTempo("Imediatamente")).toBe("r5");
    expect(faixaTempo("Entre 5 e 30 min")).toBe("r30");
    expect(faixaTempo("Até 1 hora")).toBe("r2h");
    expect(faixaTempo("Mais de 2 horas")).toBe("rmais");
    expect(faixaTempo("No dia seguinte")).toBe("rmais");
    expect(faixaTempo("Não consegui responder")).toBeNull();
    expect(faixaTempo("Quente")).toBeNull();
  });

  it("reconhece mensagem e ligação", () => {
    expect(canalContato("Ligação")).toBe("lig");
    expect(canalContato("Mensagem no WhatsApp")).toBe("msg");
    expect(canalContato("Áudio")).toBe("msg");
    expect(canalContato("Ligação e depois WhatsApp")).toBe("lig");
    expect(canalContato("Visita")).toBeNull();
  });

  it("sugere as perguntas certas", () => {
    expect(sugerirMapa(perguntas)).toEqual({ tempo: "response_time", contato: "primeiro", qualidade: "quality_score" });
  });

  it("conta um voto por corretor (o mais recente) e faz a média da nota", () => {
    const r = (corretor: string, em: string, respostas: Record<string, unknown>) => ({ corretor, em, respostas });
    const respostas = [
      r("a", "2026-12-01T10:00:00Z", { quality_score: 6, response_time: "Até 2 horas", primeiro: "Mensagem no WhatsApp", objecao: "Lead não atende" }),
      r("a", "2026-12-03T10:00:00Z", { quality_score: 8, response_time: "Até 5 minutos", primeiro: "Ligação" }),
      r("b", "2026-12-02T10:00:00Z", { quality_score: 5, response_time: "Mais de 2 horas", primeiro: "Áudio", objecao: "  só querem   preço " }),
      r("c", "2026-12-02T10:00:00Z", { quality_score: "7", response_time: "Até 30 minutos", primeiro: "Mensagem no WhatsApp", objecao: "Lead não atende" }),
    ];
    const { diag, falas } = resumirColeta(perguntas, respostas, sugerirMapa(perguntas));
    expect(diag).toEqual({ alCorretores: 3, alQualidade: 6.5, alR5: 1, alR30: 1, alR2h: 0, alRmais: 1, alMsg: 2, alLig: 1 });
    expect(falas).toEqual([{ pergunta: "Qual foi a principal objeção?", textos: ["Lead não atende", "só querem preço"] }]);
  });

  it("sem pergunta mapeada, os números ficam vazios", () => {
    const { diag } = resumirColeta(perguntas, [{ corretor: "a", em: "", respostas: {} }], { tempo: null, contato: null, qualidade: null });
    expect(diag.alR5).toBeNull();
    expect(diag.alMsg).toBeNull();
    expect(diag.alCorretores).toBe(1);
  });

  it("formata a fala", () => {
    expect(comoFala("lead não atende")).toBe("“Lead não atende.”");
    expect(comoFala("“Ficou no visto!”")).toBe("“Ficou no visto!”");
  });
});
