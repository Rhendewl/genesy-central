import { describe, expect, it } from "vitest";
import { mudarStatus, programadasNoAr, type Pauta } from "../regras";

const base = { id: "a", tipo: "reel", titulo: "t", aberturas: [], abertura: 0, roteiro: "", status: "gravada", publicar_em: "2026-12-29T22:00:00.000Z", programada: true, ig_ignorar: [] } as unknown as Pauta;

describe("pauta programada", () => {
  it("vai pro ar só quando o horário chega", () => {
    expect(programadasNoAr([base], new Date("2026-12-29T21:59:00Z"))).toHaveLength(0);
    expect(programadasNoAr([base], new Date("2026-12-29T22:00:00Z"))).toHaveLength(1);
  });
  it("ignora as não programadas e as que já estão no ar", () => {
    const agora = new Date("2026-12-30T00:00:00Z");
    expect(programadasNoAr([{ ...base, programada: false }, { ...base, status: "publicada" }], agora)).toHaveLength(0);
  });
  it("voltar pra fila desfaz o agendamento", () => {
    expect(mudarStatus(base, "pronta", new Date())).toMatchObject({ programada: false });
  });
});
