import { describe, expect, it } from "vitest";
import { linkMeta, rotuloOrcamento, serieDiaria, somar, statusMeta, totaisPor } from "../trafego-gerenciador";

describe("gerenciador do tráfego", () => {
  it("soma e calcula os derivados", () => {
    const t = somar([
      { spend: 60, impressions: 4000, link_clicks: 80, resultados: 4 },
      { spend: 40, impressions: 1000, link_clicks: 20, resultados: 1 },
    ]);
    expect(t.gasto).toBe(100);
    expect(t.cpr).toBe(20);
    expect(t.ctr).toBe(2);
    expect(t.cpm).toBe(20);
    expect(t.conversao).toBe(5);
    expect(somar([]).cpr).toBeNull();
  });

  it("agrupa por chave e ignora linhas sem chave", () => {
    const m = totaisPor([{ id: "a", spend: 10 }, { id: "a", spend: 5 }, { id: null, spend: 99 }], r => r.id);
    expect(m.size).toBe(1);
    expect(m.get("a")!.gasto).toBe(15);
  });

  it("monta a série dos últimos dias com zeros", () => {
    const s = serieDiaria([{ date: "2026-11-28", spend: 12, resultados: 2 }], "2026-11-29", 3);
    expect(s).toEqual([
      { date: "2026-11-27", gasto: 0, resultados: 0 },
      { date: "2026-11-28", gasto: 12, resultados: 2 },
      { date: "2026-11-29", gasto: 0, resultados: 0 },
    ]);
  });

  it("traduz status, orçamento e link", () => {
    expect(statusMeta("CAMPAIGN_PAUSED").tom).toBe("pausado");
    expect(statusMeta(null, "ativa").rotulo).toBe("Ativo");
    expect(rotuloOrcamento(0, 900)).toEqual({ valor: 900, tipo: "total" });
    expect(rotuloOrcamento(null, null)).toBeNull();
    expect(linkMeta("act_123", "adsets", "9")).toBe("https://adsmanager.facebook.com/adsmanager/manage/adsets?act=123&selected_adset_ids=9");
  });
});
