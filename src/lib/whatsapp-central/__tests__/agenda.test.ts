import { describe, expect, it } from "vitest";
import { WA_AGENDA_PADRAO, chaveDoHorario, horariosEmTexto, horariosLivres, instrucoesDeReuniao, normalizarAgendaConfig, quandoLegivel } from "../agenda";

// Terça, 08/12/2026, 20h em Fortaleza.
const AGORA = new Date("2026-12-08T23:00:00Z");

describe("horários livres da agenda", () => {
  it("nunca oferece o mesmo dia e respeita as 24h de antecedência", () => {
    const livres = horariosLivres(WA_AGENDA_PADRAO, AGORA, []);
    // Quarta 09/12: só depois das 20h (24h), e a janela acaba às 19h. Primeiro horário: quinta às 9h.
    expect(livres[0].chave).toBe("2026-12-10T09:00");
    expect(livres.some((h) => h.chave.startsWith("2026-12-08") || h.chave.startsWith("2026-12-09"))).toBe(false);
  });

  it("segue a janela de cada dia: sábado até 13h, domingo fechado", () => {
    const livres = horariosLivres(WA_AGENDA_PADRAO, AGORA, []);
    const sabado = livres.filter((h) => h.chave.startsWith("2026-12-12")).map((h) => h.chave.slice(11));
    expect(sabado).toEqual(["09:00", "10:00", "11:00", "12:00"]);
    expect(livres.some((h) => h.chave.startsWith("2026-12-13"))).toBe(false);
    // Dia de semana: a última reunião de 1h começa às 18h.
    expect(livres.filter((h) => h.chave.startsWith("2026-12-10")).at(-1)?.chave).toBe("2026-12-10T18:00");
  });

  it("tira o que encosta em compromisso da agenda", () => {
    const ocupados = [{ inicio: new Date("2026-12-10T13:30:00Z"), fim: new Date("2026-12-10T14:30:00Z") }]; // 10h30 às 11h30
    const quinta = horariosLivres(WA_AGENDA_PADRAO, AGORA, ocupados).filter((h) => h.chave.startsWith("2026-12-10")).map((h) => h.chave.slice(11));
    expect(quinta).not.toContain("10:00");
    expect(quinta).not.toContain("11:00");
    expect(quinta).toContain("09:00");
    expect(quinta).toContain("12:00");
  });

  it("escreve os horários por dia e reconhece o que a IA devolve", () => {
    const texto = horariosEmTexto(horariosLivres(WA_AGENDA_PADRAO, AGORA, []));
    expect(texto.split("\n")[0]).toMatch(/^- quinta 10\/12 \(2026-12-10\): 09:00, 10:00/);
    expect(chaveDoHorario("2026-12-10T10:00:00-03:00")).toBe("2026-12-10T10:00");
    expect(chaveDoHorario("amanhã às 10")).toBeNull();
    expect(quandoLegivel(new Date("2026-12-10T13:00:00Z"))).toBe("quinta, 10/12, às 10:00");
  });
});

describe("configuração da agenda", () => {
  it("usa o padrão pedido: 1h, 1 dia, seg a sex 9 às 19 e sábado 9 às 13", () => {
    const c = normalizarAgendaConfig({});
    expect(c).toMatchObject({ reuniao_minutos: 60, antecedencia_horas: 24 });
    expect(c.horarios["1"]).toEqual([9, 19]);
    expect(c.horarios["6"]).toEqual([9, 13]);
    expect(c.horarios["0"]).toBeNull();
  });
  it("descarta janela invertida", () => {
    expect(normalizarAgendaConfig({ horarios: { "1": [18, 9] } }).horarios["1"]).toBeNull();
  });
});

describe("instruções de reunião", () => {
  it("não deixa marcar duas vezes", () => {
    expect(instrucoesDeReuniao({ com: "Alex", minutos: 60, endereco: "", horarios: "- quinta...", marcada: "quinta, 10/12, às 10:00" })).toContain("Não marque outra");
  });
  it("sem horário livre, passa para a equipe", () => {
    expect(instrucoesDeReuniao({ com: "", minutos: 60, endereco: "", horarios: "", marcada: null })).toContain("a equipe vai combinar");
  });
});
