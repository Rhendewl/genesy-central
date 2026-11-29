import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

const m = vi.hoisted(() => ({ adsets: vi.fn(), daily: vi.fn() }));
vi.mock("@/lib/meta-api", async original => ({ ...await original<object>(), getAdSets: m.adsets, getAdDailyInsights: m.daily }));

import { formatoDoCriativo, resumoPublico, syncAdLevel } from "../meta-ad-sync";

describe("resumo do público e formato", () => {
  it("resume idade, lugares e públicos", () => {
    expect(resumoPublico({ age_min: 35, age_max: 55, geo_locations: { cities: [{ name: "Vitória" }, { name: "Vila Velha" }, { name: "Serra" }] } })).toBe("35–55 · Vitória, Vila Velha +1");
    expect(resumoPublico({ age_min: 25, age_max: 65, custom_audiences: [{ name: "Lookalike 1%" }] })).toBe("25–65+ · Lookalike 1%");
    expect(resumoPublico(undefined)).toBeNull();
  });

  it("detecta carrossel, vídeo e imagem", () => {
    expect(formatoDoCriativo({ object_story_spec: { link_data: { child_attachments: [{}, {}] } } } as never)).toBe("carrossel");
    expect(formatoDoCriativo({ object_type: "VIDEO" })).toBe("video");
    expect(formatoDoCriativo({ image_url: "x" })).toBe("imagem");
  });
});

describe("syncAdLevel", () => {
  it("grava conjuntos, anúncios e métricas ligando os ids internos", async () => {
    m.adsets.mockResolvedValue([{ id: "as1", name: "Conjunto", status: "ACTIVE", campaign_id: "c1", daily_budget: "12000" }]);
    m.daily.mockResolvedValue([{ date_start: "2026-11-28", ad_id: "ad1", spend: "40.5", impressions: "1000", actions: [{ action_type: "lead", value: "3" }] }]);
    const writes: Array<{ table: string; value: Record<string, unknown>[] }> = [];
    const db = {
      from: (table: string) => {
        const q: Record<string, unknown> = {};
        let rows: unknown[] = [];
        for (const k of ["eq", "gte", "lte", "delete"]) q[k] = () => q;
        q.upsert = (value: Record<string, unknown>[]) => {
          writes.push({ table, value });
          rows = value.map((v, i) => ({ id: `${table}-${i}`, external_id: v.external_id }));
          return q;
        };
        q.select = () => q;
        q.then = (resolve: (v: unknown) => void) => resolve({ data: rows, error: null });
        return q;
      },
    } as unknown as SupabaseClient;

    const res = await syncAdLevel({
      supabase: db, userId: "u", platformAccountId: "acc", adAccountId: "act_1", accessToken: "t",
      since: "2026-11-01", until: "2026-11-29", campMap: new Map([["c1", "camp-int"]]),
      ads: [{ id: "ad1", name: "Vídeo", status: "ACTIVE", campaign_id: "c1", adset_id: "as1", creative: { object_type: "VIDEO" } }],
      thumbnailOf: () => "https://img",
    });

    expect(res).toEqual({ adsets: 1, ads: 1, metricas: 1 });
    expect(writes.find(w => w.table === "meta_adsets")!.value[0]).toMatchObject({ campaign_id: "camp-int", daily_budget: 120 });
    expect(writes.find(w => w.table === "meta_ads")!.value[0]).toMatchObject({ adset_id: "meta_adsets-0", formato: "video", thumbnail_url: "https://img" });
    expect(writes.find(w => w.table === "meta_ad_metrics")!.value[0]).toMatchObject({ ad_id: "meta_ads-0", spend: 40.5, leads: 3, resultados: 3 });
  });
});
