import { describe, expect, it } from "vitest";
import { esperaDoLead, leadsParaAtender, leadsPorEtapa } from "@/lib/inicio/resumo";

const etapa = (id: string, order_index: number, extra = {}) => ({ id, name: id, order_index, is_active: true, is_won: false, is_lost: false, ...extra });
const lead = (id: string, stage_id: string, created_at: string) => ({ id, stage_id, created_at });
const etapas = [etapa("contato", 2), etapa("novo", 1), etapa("antiga", 0, { is_active: false }), etapa("venda", 3, { is_won: true })];
const leads = [lead("b", "novo", "2026-12-26T12:00:00Z"), lead("a", "novo", "2026-12-25T12:00:00Z"), lead("c", "contato", "2026-12-20T12:00:00Z"), lead("d", "venda", "2026-12-20T12:00:00Z")];

describe("Início por área", () => {
  it("põe na fila quem está na primeira etapa ativa, o mais antigo primeiro", () => expect(leadsParaAtender(leads, etapas).map(l => l.id)).toEqual(["a", "b"]));
  it("conta por etapa aberta, na ordem do funil", () => expect(leadsPorEtapa(leads, etapas)).toEqual([{ id: "novo", nome: "novo", total: 2 }, { id: "contato", nome: "contato", total: 1 }]));
  it("diz há quanto tempo o lead espera", () => {
    const agora = Date.parse("2026-12-26T14:00:00Z");
    expect(esperaDoLead(leads[0], agora)).toBe("há 2 h");
    expect(esperaDoLead(leads[1], agora)).toBe("há 1 dia");
  });
});
