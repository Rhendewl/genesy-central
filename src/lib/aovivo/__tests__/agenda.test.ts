import { describe, expect, it } from "vitest";
import { estadoAcesso, formatarTempo, lerTempo, normalizarAgenda, proximosInicios, rotuloSessao } from "../agenda";

describe("agenda do Ao Vivo", () => {
  it("gera os próximos horários fixos no fuso de Fortaleza", () => {
    const agenda = normalizarAgenda({ modo: "fixos", dias: [1, 2, 3, 4, 5], horarios: ["20:00", "14:00"] });
    // Quarta, 02/12/2026 15:00 em Fortaleza = 18:00 UTC
    const desde = Date.parse("2026-12-02T18:00:00Z");
    const lista = proximosInicios(agenda, desde, 3).map((d) => d.toISOString());
    expect(lista).toEqual([
      "2026-12-02T23:00:00.000Z", // hoje 20:00
      "2026-12-03T17:00:00.000Z", // quinta 14:00
      "2026-12-03T23:00:00.000Z", // quinta 20:00
    ]);
  });

  it("pula dias fora da agenda", () => {
    const agenda = normalizarAgenda({ modo: "fixos", dias: [1], horarios: ["20:00"] });
    const desde = Date.parse("2026-12-02T18:00:00Z"); // quarta
    expect(proximosInicios(agenda, desde, 1)[0].toISOString()).toBe("2026-12-07T23:00:00.000Z"); // segunda
  });

  it("gera sessões a cada X minutos dentro da janela", () => {
    const agenda = normalizarAgenda({ modo: "intervalo", dias: [0, 1, 2, 3, 4, 5, 6], intervaloMin: 30, janelaInicio: "09:00", janelaFim: "10:00" });
    const desde = Date.parse("2026-12-02T12:10:00Z"); // 09:10 local
    expect(proximosInicios(agenda, desde, 2).map((d) => d.toISOString())).toEqual([
      "2026-12-02T12:30:00.000Z",
      "2026-12-02T13:00:00.000Z",
    ]);
  });

  it("decide o acesso: espera, sala, atrasado e encerrada", () => {
    const inicioMs = Date.parse("2026-12-02T23:00:00Z");
    const fimMs = inicioMs + 72 * 60_000;
    const base = { inicioMs, fimMs, toleranciaMin: 20, jaEntrou: false };
    expect(estadoAcesso({ ...base, agoraMs: inicioMs - 1000 })).toBe("espera");
    expect(estadoAcesso({ ...base, agoraMs: inicioMs + 10 * 60_000 })).toBe("sala");
    expect(estadoAcesso({ ...base, agoraMs: inicioMs + 30 * 60_000 })).toBe("atrasado");
    expect(estadoAcesso({ ...base, jaEntrou: true, agoraMs: inicioMs + 30 * 60_000 })).toBe("sala");
    expect(estadoAcesso({ ...base, jaEntrou: true, agoraMs: fimMs })).toBe("encerrada");
  });

  it("lê e formata tempos do vídeo", () => {
    expect(lerTempo("5:14")).toBe(314);
    expect(lerTempo("1:02:03")).toBe(3723);
    expect(lerTempo("90")).toBe(90);
    expect(lerTempo("5:75")).toBeNull();
    expect(formatarTempo(314)).toBe("05:14");
    expect(formatarTempo(3723)).toBe("1:02:03");
  });

  it("escreve o rótulo da sessão em português", () => {
    const agora = Date.parse("2026-12-02T18:00:00Z");
    expect(rotuloSessao("2026-12-02T23:00:00Z", agora)).toBe("hoje às 20:00");
    expect(rotuloSessao("2026-12-03T17:00:00Z", agora)).toBe("amanhã às 14:00");
    expect(rotuloSessao("2026-12-04T23:00:00Z", agora)).toBe("sexta, 04/12 às 20:00");
  });
});
