import { describe, expect, it } from "vitest";
import {
  escolherParaLer, montarCriativos, montarPromptGanchos, normalizarLeitura, resumirCriativos,
  type AnuncioCriativo, type LeituraCriativo,
} from "../criativos";

const ad = (id: string, campaign_id = "c1", formato = "imagem"): AnuncioCriativo => ({ id, name: `Anúncio ${id}`, campaign_id, platform_account_id: "acc", formato, thumbnail_url: null, permalink: null, copy_texto: `Copy ${id}`, copy_titulo: null, copy_descricao: null, cta_tipo: "LEARN_MORE" });
const leitura = (gancho: LeituraCriativo["gancho"], extra: Partial<LeituraCriativo> = {}): LeituraCriativo => normalizarLeitura({ gancho, frase_gancho: `Frase ${gancho}`, gatilhos: ["escassez", "inventado"], ...extra }, true);

describe("normalizarLeitura", () => {
  it("aceita só categorias e gatilhos conhecidos e limpa textos vazios", () => {
    const l = normalizarLeitura({ gancho: "xyz", gancho_secundario: "localizacao", gatilhos: ["urgencia", "foo", "urgencia"], headline: "  null ", oferta: { preco: "R$ 399 mil" } }, false);
    expect(l.gancho).toBe("outro");
    expect(l.gancho_secundario).toBe("localizacao");
    expect(l.gatilhos).toEqual(["urgencia"]);
    expect(l.headline).toBeNull();
    expect(l.oferta.preco).toBe("R$ 399 mil");
    expect(l.imagem_lida).toBe(false);
  });

  it("não repete o gancho principal como secundário", () => {
    expect(normalizarLeitura({ gancho: "prova", gancho_secundario: "prova" }, true).gancho_secundario).toBeNull();
  });
});

describe("criativos", () => {
  const campanhas = [
    { id: "c1", name: "[PORTUGAL | EUA] Studio", objective: "leads" },
    { id: "c2", name: "[BR] Direct", objective: "mensagens" },
    { id: "c3", name: "Alcance", objective: "alcance" },
  ];
  const metricas = [
    { ad_id: "a", spend: 100, impressions: 1000, link_clicks: 20, leads: 10, conversas: 0 },
    { ad_id: "b", spend: 300, impressions: 2000, link_clicks: 10, leads: 5, conversas: 0 },
    { ad_id: "c", spend: 200, impressions: 500, link_clicks: 2, leads: 0, conversas: 0 },
    { ad_id: "d", spend: 50, impressions: 500, link_clicks: 5, leads: 0, conversas: 10 },
    { ad_id: "e", spend: 80, impressions: 500, link_clicks: 5, leads: 8, conversas: 0 },
    { ad_id: "z", spend: 0, impressions: 0, link_clicks: 0, leads: 0, conversas: 0 },
  ];
  const leituras = new Map<string, LeituraCriativo>([["a", leitura("preco_condicao")], ["b", leitura("localizacao")], ["c", leitura("localizacao")]]);
  const lista = montarCriativos({ anuncios: [ad("a"), ad("b"), ad("c"), ad("d", "c2"), ad("e", "c3"), ad("z")], metricas, campanhas, contas: [{ id: "acc", account_name: "Cliente X" }], leituras });

  it("separa formulário e conversa e ignora alcance e anúncios sem gasto", () => {
    expect(lista.map((c) => c.id).sort()).toEqual(["a", "b", "c", "d"]);
    expect(lista.find((c) => c.id === "d")?.objetivo).toBe("conversa");
    expect(lista.find((c) => c.id === "a")).toMatchObject({ custo: 10, ctr: 2, publico: "exterior", conta: "Cliente X" });
  });

  it("lê primeiro os que mais trazem resultado", () => {
    expect(escolherParaLer(lista, 5).map((c) => c.id)).toEqual(["d"]);
  });

  it("ranqueia ganchos, vencedores e piores", () => {
    const r = resumirCriativos(lista, { dias: 30, iaDisponivel: true });
    expect(r).toMatchObject({ total: 4, lidos: 3, pendentes: 1 });
    expect(r.formulario.custoMedio).toBeCloseTo(40);
    expect(r.formulario.porGancho.map((g) => g.id)).toEqual(["preco_condicao", "localizacao"]);
    expect(r.formulario.porGancho[0]).toMatchObject({ custo: 10, poucosDados: true, exemplo: "Frase preco_condicao" });
    expect(r.formulario.vencedores.map((c) => c.id)).toEqual(["a", "b"]);
    expect(r.formulario.piores.map((c) => c.id)).toEqual(["c"]);
    expect(r.formulario.gatilhos[0]).toMatchObject({ id: "escassez", vencedores: 2, total: 3 });
    expect(r.conversa.vencedores.map((c) => c.id)).toEqual(["d"]);
  });

  it("monta o prompt com os vencedores, o contraste e as regras", () => {
    const r = resumirCriativos(lista, { dias: 30, iaDisponivel: true });
    const prompt = montarPromptGanchos(r.formulario, { dias: 30, quantidade: 6 });
    expect(prompt).toContain("Frase que prende: \"Frase preco_condicao\"");
    expect(prompt).toContain("gastaram e não entregaram");
    expect(prompt).not.toContain("não lido");
    expect(prompt).toContain("Escreva 6 copies novas");
    expect(prompt).toContain("Nunca invente preço");
    expect(prompt).toMatch(/R\$\s10,00 cada/);
  });
});

describe("leituras locais desatualizadas", () => {
  it("entram na fila depois das não lidas e contam como pendentes", () => {
    const base = normalizarLeitura({ gancho: "prova" }, true, "local");
    const lista = montarCriativos({
      anuncios: [ad("n"), ad("v"), ad("ok")],
      metricas: [{ ad_id: "n", spend: 10, impressions: 1, link_clicks: 0, leads: 1, conversas: 0 }, { ad_id: "v", spend: 10, impressions: 1, link_clicks: 0, leads: 9, conversas: 0 }, { ad_id: "ok", spend: 10, impressions: 1, link_clicks: 0, leads: 5, conversas: 0 }],
      campanhas: [{ id: "c1", name: "x", objective: "leads" }],
      leituras: new Map([["v", { ...base, desatualizada: true }], ["ok", base]]),
    });
    expect(escolherParaLer(lista, 5).map((c) => c.id)).toEqual(["n", "v"]);
    expect(escolherParaLer(lista, 5, true).map((c) => c.id)).toEqual(["n", "v", "ok"]);
    expect(resumirCriativos(lista, { dias: 30, iaDisponivel: false }).pendentes).toBe(2);
  });
});
