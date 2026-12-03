import { describe, expect, it } from "vitest";
import { estadoAcesso, formatarTempo, instanteLocal, lerTempo, partesLocais, rotuloSessao } from "../agenda";

describe("datas do Ao Vivo", () => {
  it("converte data e hora de Fortaleza para UTC e volta", () => {
    const d = instanteLocal("2026-12-04", "20:00");
    expect(d?.toISOString()).toBe("2026-12-04T23:00:00.000Z");
    expect(partesLocais("2026-12-04T23:00:00.000Z")).toEqual({ data: "2026-12-04", hora: "20:00" });
    expect(instanteLocal("2026-12-04", "25:00")).toBeNull();
  });

  it("decide o acesso: espera, sala e encerrada", () => {
    const inicioMs = Date.parse("2026-12-02T23:00:00Z");
    const fimMs = inicioMs + 72 * 60_000;
    expect(estadoAcesso({ inicioMs, fimMs, agoraMs: inicioMs - 1000 })).toBe("espera");
    expect(estadoAcesso({ inicioMs, fimMs, agoraMs: inicioMs + 50 * 60_000 })).toBe("sala");
    expect(estadoAcesso({ inicioMs, fimMs, agoraMs: fimMs })).toBe("encerrada");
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
