import { describe, expect, it } from "vitest";
import { calcularLeituraSite, origemDaSessao, type SessaoSite } from "../site";
import { calcularLeituraTrafego } from "../trafego";

const DIA = 86_400_000;
const ATE = new Date("2026-11-29T15:00:00Z");
const iso = (diasAtras: number) => new Date(ATE.getTime() - diasAtras * DIA).toISOString();

function sessoes(n: number, base: number, device: string, utm: string | null, inicio = 0): SessaoSite[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `${device}-${utm}-${base}-${i + inicio}`, visitor_id: null, started_at: iso(base + (i % 6) * 0.9),
    active_seconds: 40, device, referrer: null, utm_source: utm,
  }));
}

describe("leitura do site", () => {
  it("identifica a origem como a tela de insights", () => {
    expect(origemDaSessao({ utm_source: "IG", referrer: null })).toBe("instagram");
    expect(origemDaSessao({ utm_source: null, referrer: "https://l.instagram.com/x" })).toBe("instagram");
    expect(origemDaSessao({ utm_source: null, referrer: null })).toBe("direto");
  });

  it("aponta queda de conversão no celular e origem sem lead", () => {
    const cel = sessoes(60, 1, "mobile", "facebook");
    const desk = sessoes(40, 1, "desktop", "google");
    const ig = sessoes(30, 1, "mobile", "instagram", 100);
    const celAnt = sessoes(60, 8, "mobile", "facebook");
    const deskAnt = sessoes(40, 8, "desktop", "google");
    const p = calcularLeituraSite({
      nome: "Site Scripts", dias: 7,
      de: iso(7), ate: ATE.toISOString(), deAnt: iso(14), ateAnt: iso(7),
      sessoes: [...cel, ...desk, ...ig], sessoesAnt: [...celAnt, ...deskAnt],
      leads: [...cel.slice(0, 1), ...desk.slice(0, 4)].map(s => ({ session_id: s.id, created_at: s.started_at })),
      leadsAnt: [...celAnt.slice(0, 6), ...deskAnt.slice(0, 4)].map(s => ({ session_id: s.id, created_at: s.started_at })),
      eventos: [], pixelAtivo: true,
    });
    expect(p.dados_suficientes).toBe(true);
    const textos = p.sinais.map(s => s.texto).join(" | ");
    expect(textos).toContain("No mobile, a conversão caiu");
    expect(textos).toContain("30 acessos vindos de instagram e nenhum lead");
    expect(p.sinais[0].nivel).toBe("atencao");
    expect(p.numeros.find(n => n.nome === "Leads")).toMatchObject({ atual: 5, anterior: 10, variacao_pct: -50 });
  });

  it("avisa quando não há dados suficientes", () => {
    const p = calcularLeituraSite({ nome: "X", dias: 7, de: iso(7), ate: ATE.toISOString(), deAnt: iso(14), ateAnt: iso(7), sessoes: sessoes(5, 1, "mobile", null), sessoesAnt: [], leads: [], leadsAnt: [], eventos: [], pixelAtivo: false });
    expect(p.dados_suficientes).toBe(false);
    expect(p.formato_resposta).toContain("dados_suficientes");
  });
});

describe("leitura do tráfego", () => {
  const dia = (d: string, campaign_id: string, spend: number, resultados: number, impressions = 4000, link_clicks = 60) =>
    ({ campaign_id, date: d, spend, impressions, reach: impressions * 0.7, link_clicks, leads: resultados, resultados });
  const datas = ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"];
  const datasAnt = ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22"];

  it("aponta custo subindo, anúncio sem resultado e o melhor anúncio", () => {
    const p = calcularLeituraTrafego({
      titulo: "Conta X", dias: 7, de: datas[0], ate: datas[6], deAnt: datasAnt[0], ateAnt: datasAnt[6],
      ultimaSincronizacao: "2026-11-29T12:00:00Z", agora: new Date("2026-11-29T15:00:00Z"),
      campanhas: [{ id: "c1", name: "Lançamento", status: "ativa", daily_budget: 100, total_budget: null }],
      metricas: datas.map(d => dia(d, "c1", 100, 2)),
      metricasAnt: datasAnt.map(d => dia(d, "c1", 100, 4)),
      anuncios: [
        { id: "a1", name: "Vídeo tour", campaign_id: "c1", status: "ACTIVE", effective_status: "ACTIVE" },
        { id: "a2", name: "Carrossel planta", campaign_id: "c1", status: "ACTIVE", effective_status: "ACTIVE" },
        { id: "a3", name: "Imagem fachada", campaign_id: "c1", status: "ACTIVE", effective_status: "ACTIVE" },
      ],
      metricasAnuncio: [
        ...datas.map(d => ({ ad_id: "a1", date: d, spend: 30, impressions: 1500, reach: 1000, link_clicks: 25, leads: 2, resultados: 2 })),
        ...datas.map(d => ({ ad_id: "a2", date: d, spend: 40, impressions: 1500, reach: 1000, link_clicks: 20, leads: 0, resultados: 0 })),
        ...datas.map(d => ({ ad_id: "a3", date: d, spend: 30, impressions: 1000, reach: 800, link_clicks: 15, leads: 0, resultados: 0 })),
      ],
      crm: new Map([["c1", { leads: 12, vendas: 1 }]]),
    });
    const textos = p.sinais.map(s => s.texto).join(" | ");
    expect(textos).toContain("Custo por resultado subiu de R$ 25,00 para R$ 50,00");
    expect(textos).toContain("2 anúncios gastaram");
    expect(textos).toContain('"Vídeo tour" é o mais barato');
    expect(p.numeros.find(n => n.nome === "Custo por resultado")).toMatchObject({ atual: 50, anterior: 25, melhor: "menor" });
    expect((p.recortes.anuncios as unknown[]).length).toBe(3);
  });

  it("avisa quando os anúncios pararam de gastar", () => {
    const p = calcularLeituraTrafego({
      titulo: "Conta Y", dias: 7, de: datas[0], ate: datas[6], deAnt: datasAnt[0], ateAnt: datasAnt[6],
      ultimaSincronizacao: null, campanhas: [{ id: "c1", name: "C", status: "ativa", daily_budget: 50, total_budget: null }],
      metricas: datas.slice(0, 4).map(d => dia(d, "c1", 50, 2)), metricasAnt: [], anuncios: [], metricasAnuncio: [], crm: new Map(),
    });
    expect(p.sinais.map(s => s.texto).join(" ")).toContain("pararam de gastar");
  });
});
