import { describe, expect, it } from "vitest";
import { aplicarVariaveis, descreverQuando, proximaExecucao, validarRotina } from "../rules";

// Segunda, 21/12/2026, 10h em Fortaleza (13h UTC).
const SEG_10H = new Date("2026-12-21T13:00:00.000Z");

describe("quando sai", () => {
  it("semanal: hoje ainda cabe se a hora não passou; senão, o próximo dia marcado", () => {
    expect(proximaExecucao({ frequencia: "semanal", dias_semana: [1], dia_mes: null, hora_min: 11 * 60 }, SEG_10H)?.toISOString()).toBe("2026-12-21T14:00:00.000Z");
    expect(proximaExecucao({ frequencia: "semanal", dias_semana: [1], dia_mes: null, hora_min: 9 * 60 }, SEG_10H)?.toISOString()).toBe("2026-12-28T12:00:00.000Z");
    expect(proximaExecucao({ frequencia: "semanal", dias_semana: [1, 4], dia_mes: null, hora_min: 9 * 60 }, SEG_10H)?.toISOString()).toBe("2026-12-24T12:00:00.000Z");
  });
  it("diária e mensal (mês curto usa o último dia)", () => {
    expect(proximaExecucao({ frequencia: "diaria", dias_semana: [], dia_mes: null, hora_min: 8 * 60 }, SEG_10H)?.toISOString()).toBe("2026-12-22T11:00:00.000Z");
    expect(proximaExecucao({ frequencia: "mensal", dias_semana: [], dia_mes: 31, hora_min: 9 * 60 }, SEG_10H)?.toISOString()).toBe("2026-12-31T12:00:00.000Z");
    expect(proximaExecucao({ frequencia: "mensal", dias_semana: [], dia_mes: 31, hora_min: 9 * 60 }, new Date("2027-02-01T12:00:00Z"))?.toISOString()).toBe("2027-02-28T12:00:00.000Z");
  });
  it("sem dia marcado não há próxima", () => {
    expect(proximaExecucao({ frequencia: "semanal", dias_semana: [], dia_mes: null, hora_min: 540 }, SEG_10H)).toBeNull();
  });
  it("descreve do jeito que se fala", () => {
    expect(descreverQuando({ frequencia: "semanal", dias_semana: [1, 4], dia_mes: null, hora_min: 540 })).toBe("Toda segunda e quinta às 9h");
    expect(descreverQuando({ frequencia: "semanal", dias_semana: [1, 2, 3, 4, 5], dia_mes: null, hora_min: 510 })).toBe("De segunda a sexta às 8h30");
    expect(descreverQuando({ frequencia: "mensal", dias_semana: [], dia_mes: 5, hora_min: 600 })).toBe("Todo dia 5 do mês às 10h");
  });
});

describe("variáveis", () => {
  it("troca grupo, link e data", () => {
    const t = aplicarVariaveis("Bom dia, {grupo}! Análise de {data}: {link}", { jid: "x@g.us", nome: "Colmeia", link: "https://g.co/a" }, SEG_10H);
    expect(t).toBe("Bom dia, Colmeia! Análise de 21/12: https://g.co/a");
  });
});

describe("validação", () => {
  const base = {
    nome: "Análise", frequencia: "semanal", dias_semana: [1], hora: "09:00",
    destinos: [{ jid: "123@g.us", nome: "Colmeia", link: "" }],
    blocos: [{ tipo: "texto", texto: "Oi" }],
  };
  it("aceita uma rotina simples", () => {
    const r = validarRotina(base);
    expect(r.hora_min).toBe(540);
    expect(r.destinos[0].nome).toBe("Colmeia");
    expect(r.blocos[0].tipo).toBe("texto");
  });
  it("exige link em todos os grupos quando a mensagem usa {link}", () => {
    expect(() => validarRotina({ ...base, blocos: [{ tipo: "texto", texto: "Link: {link}" }] })).toThrow(/sem link/);
    expect(validarRotina({ ...base, blocos: [{ tipo: "texto", texto: "Link: {link}" }], destinos: [{ jid: "123@g.us", nome: "Colmeia", link: "https://x.y/z" }] }).destinos[0].link).toBe("https://x.y/z");
  });
  it("recusa evento, dia vazio e grupo nenhum", () => {
    expect(() => validarRotina({ ...base, blocos: [{ tipo: "evento", texto: "" }] })).toThrow(/texto, imagem ou enquete/);
    expect(() => validarRotina({ ...base, dias_semana: [] })).toThrow(/dia da semana/);
    expect(() => validarRotina({ ...base, destinos: [] })).toThrow(/grupo/);
  });
});
