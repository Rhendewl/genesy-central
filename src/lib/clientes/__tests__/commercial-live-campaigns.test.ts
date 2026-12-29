import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
vi.mock("@/lib/meta-sync", () => ({ syncMetaAccount: vi.fn() }));
import { groupLeadCampaigns, loadLeadDevelopments, type CommercialMetricRow } from "../commercial-live-campaigns";
import { brokerCommercialAccounts, commercialCollectionExpired, mergeCollectionDevelopments, resolveCurrentCommercialCollection } from "../commercial-current-collection";
import { commercialLinkWindow } from "../commercial-automation";

const row = (campaignId: string, campaignName: string, leads: number, spend = 10): CommercialMetricRow => ({ campaignId, campaignName, leads, spend, platformAccountId: "conta", date: "2026-12-28", impressions: spend * 10, clicks: 1 });

type Result = { data: unknown; error: { message: string; code?: string } | null };
/** Banco falso: cada tabela responde ao select com o que foi dado e registra as gravações. */
function fakeDb(tables: Record<string, unknown>, metricsError?: string) {
  const writes: Array<{ table: string; op: string; values: Record<string, unknown> }> = [];
  const db = { from(table: string) {
    let single = false; let write: Record<string, unknown> | null = null;
    const result = (): Result => {
      if (table === "campaign_metrics" && metricsError) return { data: null, error: { message: metricsError } };
      if (write) return { data: { id: "nova" }, error: null };
      const rows = tables[table];
      return { data: single ? (rows as unknown[])?.[0] ?? null : rows ?? [], error: null };
    };
    const chain: Record<string, unknown> = { then: (ok: (value: Result) => unknown) => Promise.resolve(result()).then(ok) };
    for (const name of ["select", "eq", "neq", "in", "gte", "lte", "order", "range", "limit"]) chain[name] = () => chain;
    for (const name of ["single", "maybeSingle"]) chain[name] = () => { single = true; return chain; };
    for (const op of ["insert", "update"]) chain[op] = (values: Record<string, unknown>) => { write = values; writes.push({ table, op, values }); return chain; };
    return chain;
  } } as unknown as SupabaseClient;
  return { db, writes };
}
const settings = [{ user_id: "u", client_id: "c", frequency: "weekly", automation_enabled: false, meta_account_ids: ["conta"], parser_pattern: "\\[([^\\]]+)\\]", parser_group: 1 }];
const metric = (id: string, name: string, leads: number) => ({ id, campaign_id: id, date: "2026-12-28", spend: 10, leads, impressions: 100, clicks: 1, campaigns: { name, platform_account_id: "conta" } });
const old = { name: "Antigo", campaignIds: ["velha"], campaignNames: ["[ANTIGO]"], spend: 1, leads: 1, impressions: 1, clicks: 1 };

describe("campanhas do formulário da Análise Comercial", () => {
  it("só entram campanhas ativas que geraram leads, somadas por empreendimento", () => {
    const result = groupLeadCampaigns([row("a", "[ORA] - v1", 2), row("a", "[ORA] - v1", 3), row("b", "[ORA] - v2", 1), row("c", "[SELETTO]", 0), row("d", "[PARADA]", 4, 0)]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ name: "Ora", leads: 6, campaignIds: ["a", "b"] });
  });

  it("consulta recusada vira erro, nunca lista de campanhas sem lead", async () => {
    await expect(loadLeadDevelopments(fakeDb({}, "URI too long").db, { accountIds: ["conta"], since: "a", until: "b" })).rejects.toThrow("URI too long");
  });

  it("dá prazo à automação antes de o link criar a coleta", () => {
    expect(commercialCollectionExpired("2026-12-22", "2026-12-29", "weekly", false)).toBe(true);
    expect(commercialCollectionExpired("2026-12-23", "2026-12-29", "weekly", false)).toBe(false);
    expect(commercialCollectionExpired("2026-12-22", "2026-12-29", "weekly", true)).toBe(false);
    expect(commercialCollectionExpired("2026-12-22", "2026-12-31", "weekly", true)).toBe(true);
  });

  it("mantém no histórico só o que já teve resposta", () => {
    expect(mergeCollectionDevelopments([], [old], new Set())).toEqual([]);
    expect(mergeCollectionDevelopments([], [old], new Set(["Antigo"]))).toEqual([old]);
  });

  it("corretor preso a conta que saiu do cliente responde pelas atuais", () => {
    expect(brokerCommercialAccounts(["velha"], ["nova"])).toEqual(["nova"]);
    expect(brokerCommercialAccounts(["a"], ["a", "b"])).toEqual(["a"]);
  });

  it("troca a coleta vencida e encerra a antiga", async () => {
    const { db, writes } = fakeDb({ commercial_collections: [{ id: "x", period_end: "2026-10-08", developments: [old] }], commercial_intelligence_settings: settings, campaign_metrics: [metric("a", "[ORA]", 3), metric("b", "[SELETTO]", 0)] });
    const result = await resolveCurrentCommercialCollection(db, "c");
    expect(result?.developments.map((item) => item.name)).toEqual(["Ora"]);
    expect(writes.map((item) => item.op)).toEqual(["insert", "update"]);
    expect(writes[1].values).toEqual({ status: "closed" });
  });

  it("atualiza a coleta em curso e não grava quando nada mudou", async () => {
    const today = commercialLinkWindow().end;
    const base = { commercial_intelligence_settings: settings, campaign_metrics: [metric("a", "[ORA]", 3)] };
    const changed = fakeDb({ ...base, commercial_collections: [{ id: "x", period_end: today, developments: [old] }] });
    await resolveCurrentCommercialCollection(changed.db, "c");
    expect(changed.writes).toHaveLength(1);
    expect((changed.writes[0].values.developments as Array<{ name: string }>).map((item) => item.name)).toEqual(["Ora"]);
    const same = fakeDb({ ...base, commercial_collections: [{ id: "x", period_end: today, developments: [{ ...old, name: "Ora", campaignIds: ["a"] }] }] });
    await resolveCurrentCommercialCollection(same.db, "c");
    expect(same.writes).toHaveLength(0);
  });

  it("sem campanha no período, não mexe na coleta e devolve lista vazia", async () => {
    const { db, writes } = fakeDb({ commercial_collections: [{ id: "x", period_end: "2026-10-13", developments: [old] }], commercial_intelligence_settings: settings });
    expect((await resolveCurrentCommercialCollection(db, "c"))?.developments).toEqual([]);
    expect(writes).toHaveLength(0);
  });
});
