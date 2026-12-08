import { beforeEach, describe, expect, it, vi } from "vitest";

const { moverLead } = vi.hoisted(() => ({ moverLead: vi.fn(async () => true) }));
vi.mock("../ia-server", () => ({ moverLead }));

import { aplicarAcoesDoDisparo, type DisparoComAcoes } from "../acoes-server";
import type { WaDb } from "../server";

const AGORA = new Date("2026-12-08T22:00:00Z");
const AMANHA_10H = "2026-12-09T13:00:00.000Z";

/** Banco de mentira: devolve o lead na etapa dada e registra o que foi gravado. */
function banco(etapaDoLead: string | null, primeiroLembrete: boolean) {
  const inseridos: Record<string, unknown>[] = [];
  const cadeia = (resultado: unknown) => {
    const c: Record<string, unknown> = {};
    for (const m of ["select", "eq", "update"]) c[m] = () => c;
    c.maybeSingle = async () => ({ data: resultado });
    return c;
  };
  const db = {
    from: (tabela: string) => {
      if (tabela === "leads") return cadeia(etapaDoLead === null ? null : { stage_id: etapaDoLead });
      if (tabela === "wa_disparos") return cadeia(primeiroLembrete ? { id: "d1" } : null);
      return { ...cadeia(null), insert: async (linha: Record<string, unknown>) => (inseridos.push(linha), { error: null }) };
    },
  } as unknown as WaDb;
  return { db, inseridos };
}

const disparo = (parcial: Partial<DisparoComAcoes> = {}): DisparoComAcoes => ({
  id: "d1", nome: "Follow 01", criadoPor: "u1", perfilId: "p1", etapasDoFiltro: ["follow-1"],
  acoes: { mover_para_stage_id: "follow-2", lembrete: { titulo: "Fazer follow 02", quando: AMANHA_10H }, etiqueta: null },
  ...parcial,
});

describe("ações do disparo no CRM", () => {
  beforeEach(() => moverLead.mockClear());

  it("move quem ainda está na etapa filtrada e cria o lembrete", async () => {
    const { db, inseridos } = banco("follow-1", true);
    await aplicarAcoesDoDisparo(db, "dono", disparo(), "lead-1", AGORA);
    expect(moverLead).toHaveBeenCalledWith(db, "dono", "lead-1", "follow-2", expect.stringContaining("Follow 01"));
    expect(inseridos).toHaveLength(1);
    expect(inseridos[0]).toMatchObject({ lead_id: "lead-1", creator_auth_id: "u1", recipient_profile_id: "p1", status: "scheduled", start_at: AMANHA_10H, notify_at: AMANHA_10H, notified_at: null });
    expect(String(inseridos[0].google_event_id)).toMatch(/^wa-/);
  });

  it("só o primeiro lembrete do disparo avisa no horário", async () => {
    const { db, inseridos } = banco("follow-1", false);
    await aplicarAcoesDoDisparo(db, "dono", disparo(), "lead-2", AGORA);
    expect(inseridos[0].notified_at).toBe(AGORA.toISOString());
    expect(inseridos[0].title).toBe("Fazer follow 02");
  });

  it("não move quem já saiu da etapa filtrada", async () => {
    const { db } = banco("em-negociacao", true);
    await aplicarAcoesDoDisparo(db, "dono", disparo(), "lead-3", AGORA);
    expect(moverLead).not.toHaveBeenCalled();
  });

  it("não cria lembrete com horário que já passou", async () => {
    const { db, inseridos } = banco("follow-1", true);
    await aplicarAcoesDoDisparo(db, "dono", disparo(), "lead-4", new Date("2026-12-09T14:00:00Z"));
    expect(inseridos).toHaveLength(0);
  });
});
