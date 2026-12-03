import { describe, expect, it } from "vitest";
import { escolherLembrete, lembretesDevidos, textoLembrete } from "../lembretes";

const HORA = 3_600_000;
const inicioMs = Date.parse("2026-12-04T23:00:00Z");
const base = {
  inicioMs,
  fimMs: inicioMs + 2 * HORA,
  entrou: false,
  enviados: [] as string[],
  ativos: { confirmacao: true, dia: true, hora: true, inicio: true },
};

describe("lembretes do Ao Vivo", () => {
  it("confirma logo após a inscrição", () => {
    const criado = inicioMs - 48 * HORA;
    expect(lembretesDevidos({ ...base, criadoMs: criado }, criado + 60_000)).toEqual(["confirmacao"]);
  });

  it("lembra no dia anterior só de quem se inscreveu com antecedência", () => {
    const agora = inicioMs - 23.5 * HORA;
    expect(lembretesDevidos({ ...base, criadoMs: inicioMs - 48 * HORA, enviados: ["confirmacao"] }, agora)).toEqual(["dia"]);
    expect(lembretesDevidos({ ...base, criadoMs: inicioMs - 23.9 * HORA, enviados: ["confirmacao"] }, agora)).toEqual([]);
  });

  it("quem se inscreve meia hora antes recebe uma mensagem só", () => {
    const agora = inicioMs - 0.5 * HORA;
    const devidos = lembretesDevidos({ ...base, criadoMs: agora - 30_000 }, agora);
    expect(devidos).toEqual(["confirmacao", "hora"]);
    expect(escolherLembrete(devidos)).toBe("hora");
  });

  it("avisa no início só quem ainda não entrou", () => {
    const agora = inicioMs + 2 * 60_000;
    const enviados = ["confirmacao", "dia", "hora"];
    expect(lembretesDevidos({ ...base, criadoMs: inicioMs - 48 * HORA, enviados }, agora)).toEqual(["inicio"]);
    expect(lembretesDevidos({ ...base, criadoMs: inicioMs - 48 * HORA, enviados, entrou: true }, agora)).toEqual([]);
  });

  it("não manda nada depois do fim", () => {
    expect(lembretesDevidos({ ...base, criadoMs: inicioMs }, inicioMs + 3 * HORA)).toEqual([]);
  });

  it("monta o texto com o primeiro nome e o link", () => {
    const t = textoLembrete("hora", { nome: "Mariana Souza", titulo: "Aula X", quando: "hoje às 20:00", link: "https://aovivo/s/abc" });
    expect(t).toContain("Mariana, falta pouco");
    expect(t).toContain("https://aovivo/s/abc");
  });
});
