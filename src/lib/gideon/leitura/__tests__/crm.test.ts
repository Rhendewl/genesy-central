import { describe, expect, it } from "vitest";
import { calcularLeituraCrm, type LeadCrm, type MovCrm } from "../crm";

const AGORA = new Date("2026-11-29T15:00:00Z");
const DIA = 86_400_000;
const iso = (d: number, h = 0) => new Date(AGORA.getTime() - d * DIA + h * 3_600_000).toISOString();

const etapas = [
  { id: "e1", pipeline_id: "p", name: "Novo", order_index: 0, is_won: false, is_lost: false },
  { id: "e2", pipeline_id: "p", name: "Contato", order_index: 1, is_won: false, is_lost: false },
  { id: "e3", pipeline_id: "p", name: "Visita", order_index: 2, is_won: false, is_lost: false },
  { id: "e4", pipeline_id: "p", name: "Venda", order_index: 3, is_won: true, is_lost: false },
  { id: "e5", pipeline_id: "p", name: "Perdido", order_index: 4, is_won: false, is_lost: true },
];

describe("leitura comercial do CRM", () => {
  it("mede entrada, primeiro contato, vendas, gargalo e responsável lento", () => {
    const leads: LeadCrm[] = [];
    const movs: MovCrm[] = [];
    // período atual: 12 leads; 6 sem contato; 4 contatados em 30h (Ana) e 2 em 1h (Bia); 1 venda
    for (let i = 0; i < 12; i++) {
      const id = `a${i}`;
      const criado = iso(5 - (i % 5) * 0.5);
      leads.push({ lead_id: id, pipeline_id: "p", stage_id: i < 6 ? "e1" : i === 11 ? "e4" : "e2", created_at: criado, canal: i < 8 ? "meta_ads" : "site", assigned_to: i < 10 ? "ana" : "bia", deal_value: i === 11 ? 300000 : null });
      if (i >= 6) movs.push({ lead_id: id, stage_id: "e2", moved_at: new Date(new Date(criado).getTime() + (i < 10 ? 30 : 1) * 3_600_000).toISOString() });
      if (i === 11) movs.push({ lead_id: id, stage_id: "e4", moved_at: iso(1) });
    }
    // período anterior: 20 leads, 3 vendas
    for (let i = 0; i < 20; i++) {
      leads.push({ lead_id: `b${i}`, pipeline_id: "p", stage_id: i < 3 ? "e4" : "e2", created_at: iso(10 + (i % 3)), canal: "meta_ads", assigned_to: "ana", deal_value: 200000 });
      movs.push({ lead_id: `b${i}`, stage_id: "e2", moved_at: iso(10 + (i % 3), 2) });
      if (i < 3) movs.push({ lead_id: `b${i}`, stage_id: "e4", moved_at: iso(9) });
    }
    const p = calcularLeituraCrm({
      titulo: "CRM · Genesy", dias: 7, de: iso(7), ate: AGORA.toISOString(), deAnt: iso(14), agora: AGORA,
      etapas, leads, movs,
      abertos: Array.from({ length: 6 }, (_, i) => ({ lead_id: `x${i}`, stage_id: "e2", ultima: iso(12) })),
      nomes: new Map([["ana", "Ana Lima"], ["bia", "Bia Souza"]]),
    });
    const textos = p.sinais.map(s => s.texto).join(" | ");
    expect(p.numeros.find(n => n.nome === "Leads novos")).toMatchObject({ atual: 12, anterior: 20 });
    expect(p.numeros.find(n => n.nome === "Vendas")).toMatchObject({ atual: 1, anterior: 3 });
    expect(textos).toContain("6 de 12 leads do período (50%) ainda não tiveram nenhum contato");
    expect(textos).toContain("1 venda no período, contra 3");
    expect(textos).toContain("6 leads em aberto sem mudar de etapa há 7 dias");
    expect(textos).toContain('83% dos leads param entre "Contato" e "Visita"');
    expect(textos).toContain("O primeiro contato está levando 30 h (mediana). Antes: 2 h.");
    expect((p.recortes.por_responsavel as Array<{ responsavel: string }>)[0].responsavel).toBe("Ana Lima");
  });
});
