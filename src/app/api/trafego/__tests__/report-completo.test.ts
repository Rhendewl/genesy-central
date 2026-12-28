import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const m = vi.hoisted(() => ({ tabelas: {} as Record<string, Array<Record<string, unknown>>>, idade: vi.fn() }));
/** Banco de mentira que aplica os filtros usados pela rota. */
function consulta(tabela: string) {
  let linhas = [...(m.tabelas[tabela] ?? [])];
  const q: Record<string, unknown> = {};
  const passo = (f: (l: Record<string, unknown>) => boolean) => { linhas = linhas.filter(f); return q; };
  Object.assign(q, {
    select: () => q, order: () => q, limit: () => q,
    eq: (c: string, v: unknown) => passo(l => l[c] === v), in: (c: string, v: unknown[]) => passo(l => v.includes(l[c])),
    gte: (c: string, v: string) => passo(l => String(l[c]) >= v), lte: (c: string, v: string) => passo(l => String(l[c]) <= v),
    range: async (a: number, b: number) => ({ data: linhas.slice(a, b + 1), error: null }),
    maybeSingle: async () => ({ data: linhas[0] ?? null, error: null }),
    then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: linhas, error: null }).then(ok),
  });
  return q;
}
vi.mock("@/lib/supabase-server", () => ({ createServerSupabaseClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "dono" } } }) }, from: consulta }) }));
vi.mock("@/lib/crypto", () => ({ decryptToken: () => "token" }));
vi.mock("@/lib/meta-api", async original => ({ ...await original<object>(), getInsightsPorIdade: m.idade }));
import { POST } from "../report/completo/route";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const CAMP = id(1), SIMONE = id(11), DIOGO = id(12), VAZIA = id(13);
const pedir = async (extra: object) => {
  const r = await POST(new NextRequest("http://x/api", { method: "POST", body: JSON.stringify({ campaignIds: [CAMP], since: "2026-12-01", until: "2026-12-21", ...extra }) }));
  return { status: r.status, json: await r.json() };
};
const lead = (n: number, p: string, etapa: string, extra: object = {}) => ({ id: id(n), user_id: "dono", canonical_lead_id: id(n), is_pipeline_copy: false, pipeline_id: p, stage_id: `${p}:${etapa}`, campaign_name: "[ORA] - Estáticos", ad_name: "AD 01", deal_value: 0, created_at: "2026-12-10T12:00:00Z", ...extra });

beforeEach(() => {
  m.idade.mockReset().mockResolvedValue([{ age: "35-44", spend: "60", actions: [{ action_type: "lead", value: "2" }] }]);
  m.tabelas = {
    campaigns: [{ id: CAMP, user_id: "dono", name: "[ORA] - Estáticos", external_id: "ext", platform_account_id: "conta" }, { id: id(2), user_id: "outro", name: "x", external_id: "y", platform_account_id: "z" }],
    crm_pipelines: [[SIMONE, "Simone"], [DIOGO, "Diogo"], [VAZIA, "Outra"]].map(([i, name]) => ({ id: i, name, user_id: "dono", is_active: true })),
    crm_stages: [SIMONE, DIOGO, VAZIA].flatMap(p => ["Novo Lead", "Primeiro Contato", "Reunião Agendada", "Venda"].map((name, i) => ({ id: `${p}:${name}`, pipeline_id: p, name, order_index: i, is_won: name === "Venda", is_lost: false }))),
    crm_lead_stage_history: [],
    leads: [
      lead(21, SIMONE, "Venda", { deal_value: 500000 }),
      lead(22, SIMONE, "Novo Lead", { created_at: "2026-12-22T02:30:00Z" }), // 23h30 do dia 21 em Brasília
      lead(23, SIMONE, "Novo Lead", { created_at: "2026-12-22T03:30:00Z" }), // já é dia 22
      lead(24, DIOGO, "Primeiro Contato", { campaign_name: null }), // pelo UTM
      lead(25, DIOGO, "Primeiro Contato", { campaign_name: "Nome antigo" }), // pelo anúncio
      lead(26, DIOGO, "Primeiro Contato", { campaign_name: "Outra campanha" }),
      lead(27, DIOGO, "Reunião Agendada", { canonical_lead_id: id(22), is_pipeline_copy: true, created_at: "2026-12-23T12:00:00Z" }), // cópia feita depois do período
    ],
    gideon_lead_origem: [{ lead_id: id(24), owner_id: "dono", campanha: "[ORA]+-+Estáticos", meta_ad_id: null }, { lead_id: id(25), owner_id: "dono", campanha: "Nome antigo", meta_ad_id: "ad-ext" }, { lead_id: id(26), owner_id: "dono", campanha: "Outra campanha", meta_ad_id: "outro" }],
    meta_ads: [{ id: "ad", name: "AD 01", user_id: "dono", external_id: "ad-ext", campaign_id: CAMP }],
    meta_ad_metrics: [{ ad_id: "ad", date: "2026-12-10", spend: 60, leads: 3, impressions: 1000, link_clicks: 20 }],
    campaign_metrics: [{ campaign_id: CAMP, date: "2026-12-10", spend: 60, leads: 3 }],
    ad_platform_accounts: [{ id: "conta", user_id: "dono", account_id: "1" }],
    meta_tokens: [{ platform_account_id: "conta", user_id: "dono", encrypted_token: "x" }],
  };
});

describe("relatório cruzado", () => {
  it("diz quais pipelines receberam leads da campanha", async () => {
    const { json } = await pedir({ acao: "opcoes" });
    expect(json.pipelines.map((p: { nome: string; leads: number }) => [p.nome, p.leads])).toEqual([["Diogo", 3], ["Simone", 2], ["Outra", 0]]);
    expect(json.pipelines[1]).toMatchObject({ vendas: 1, valorVendido: 500000 });
  });
  it("cruza duas pipelines, conta a cópia uma vez e não manda estratégia para o cliente", async () => {
    const { json } = await pedir({ acao: "relatorio", versao: "cliente", pipelineIds: [SIMONE, DIOGO] });
    expect(json.estrategia).toBeNull();
    expect(json.crm).toMatchObject({ leads: 4, vendas: 1, valorVendido: 500000 });
    expect(json.crm.pipelines.map((p: { nome: string; leads: number }) => [p.nome, p.leads])).toEqual([["Diogo", 3], ["Simone", 1]]);
    expect(m.idade).not.toHaveBeenCalled();
  });
  it("versão Genesy traz criativos com o resultado no CRM e continua sem as idades se a Meta falhar", async () => {
    const ok = await pedir({ acao: "relatorio", versao: "genesy", pipelineIds: [SIMONE, DIOGO] });
    expect(ok.json.estrategia.criativos[0]).toMatchObject({ nome: "AD 01", leads: 3, vendas: 1, reunioes: 2 });
    expect(ok.json.estrategia.idades).toEqual([{ faixa: "35-44", investimento: 60, leads: 2 }]);
    m.idade.mockRejectedValue(new Error("fora do ar"));
    const falha = await pedir({ acao: "relatorio", versao: "genesy", pipelineIds: [] });
    expect(falha.json).toMatchObject({ crm: null, estrategia: { idades: [] } });
    expect(falha.json.avisos).toHaveLength(1);
  });
  it("recusa campanha de outra conta e pedido incompleto", async () => {
    expect((await pedir({ acao: "relatorio", campaignIds: [id(2)] })).status).toBe(404);
    expect((await pedir({ acao: "relatorio", campaignIds: [] })).status).toBe(400);
  });
});
