import { describe, expect, it } from "vitest";
import { baldesDaSerie, diasNoPeriodo, indiceDoBalde, lerPeriodo, limitesUtc, periodoDoAtalho, rotuloDoPeriodo } from "../periodo";

// 20/12/2026 11h em Fortaleza.
const agora = new Date("2026-12-20T14:00:00Z");

describe("período da visão geral", () => {
  it("atalhos", () => {
    expect(periodoDoAtalho("hoje", agora)).toEqual({ de: "2026-12-20", ate: "2026-12-20" });
    expect(periodoDoAtalho("7d", agora)).toEqual({ de: "2026-12-14", ate: "2026-12-20" });
    expect(periodoDoAtalho("este_mes", agora)).toEqual({ de: "2026-12-01", ate: "2026-12-20" });
    expect(periodoDoAtalho("mes_passado", agora)).toEqual({ de: "2026-11-01", ate: "2026-11-30" });
    expect(periodoDoAtalho("mes_passado", new Date("2027-01-10T15:00:00Z"))).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
  });
  it("hoje vira à meia-noite de Fortaleza, não de UTC", () => {
    expect(periodoDoAtalho("hoje", new Date("2026-12-21T02:00:00Z")).de).toBe("2026-12-20");
  });
  it("valida e corrige o que vem da URL", () => {
    expect(lerPeriodo(null, null, agora).periodo).toEqual({ de: "2026-12-14", ate: "2026-12-20" });
    expect(lerPeriodo("2026-12-10", "2026-12-01", agora).periodo).toEqual({ de: "2026-12-01", ate: "2026-12-10" });
    expect(lerPeriodo("2026-12-01", "2027-03-01", agora).periodo.ate).toBe("2026-12-20");
    expect(lerPeriodo("x", "2026-12-01", agora).erro).toBeTruthy();
    const longo = lerPeriodo("2020-01-01", "2026-12-20", agora);
    expect(diasNoPeriodo(longo.periodo)).toBe(366);
  });
  it("limites em UTC com fim exclusivo", () => {
    const { inicio, fim } = limitesUtc({ de: "2026-12-14", ate: "2026-12-20" });
    expect(inicio.toISOString()).toBe("2026-12-14T03:00:00.000Z");
    expect(fim.toISOString()).toBe("2026-12-21T03:00:00.000Z");
  });
  it("série diária até 62 dias e semanal acima disso", () => {
    const curto = baldesDaSerie({ de: "2026-12-14", ate: "2026-12-20" });
    expect(curto.passo).toBe(1);
    expect(curto.baldes).toHaveLength(7);
    expect(indiceDoBalde("2026-12-14T02:59:00Z", { de: "2026-12-14", ate: "2026-12-20" }, 1)).toBe(-1);
    expect(indiceDoBalde("2026-12-15T03:00:00Z", { de: "2026-12-14", ate: "2026-12-20" }, 1)).toBe(1);
    const longo = baldesDaSerie({ de: "2026-09-22", ate: "2026-12-20" });
    expect(longo.passo).toBe(7);
    expect(longo.baldes).toHaveLength(13);
    expect(longo.baldes[1].dia).toBe("2026-09-29");
  });
  it("rótulo", () => {
    expect(rotuloDoPeriodo({ de: "2026-12-14", ate: "2026-12-20" }, agora)).toBe("Últimos 7 dias");
    expect(rotuloDoPeriodo({ de: "2026-12-02", ate: "2026-12-09" }, agora)).toBe("02/12 a 09/12");
    expect(rotuloDoPeriodo({ de: "2025-12-02", ate: "2026-01-09" }, agora)).toBe("02/12/25 a 09/01/26");
  });
});
