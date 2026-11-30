// @vitest-environment node
import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ orgs: vi.fn(), resolve: vi.fn(), admin: vi.fn(), discover: vi.fn() }));
vi.mock("@/lib/supabase-admin", () => ({ createAdminSupabaseClient: m.admin }));
vi.mock("@/lib/marketing/competitor-discovery", () => ({
  discoveryOrganizations: m.orgs,
  resolveDiscoveryCredentials: m.resolve,
  discover:m.discover,
}));
import { GET, POST } from "../route";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", "cron-test");
  vi.stubEnv("META_DISCOVERY_ORGANIZATION_ID", "org");
  vi.stubEnv(
    "INSTAGRAM_SCHEDULER_SECRET_SHA256",
    createHash("sha256").update("vault-test").digest("hex"),
  );
  m.orgs.mockResolvedValue([]);
  m.admin.mockReturnValue({ from: vi.fn() });
});
afterEach(() => vi.unstubAllEnvs());
it("rejects missing and invalid authentication", async () => {
  expect((await GET(new NextRequest("https://test.local"))).status).toBe(401);
  expect(
    (
      await POST(
        new NextRequest("https://test.local", {
          headers: { "x-cron-secret": "wrong" },
        }),
      )
    ).status,
  ).toBe(401);
  expect(m.admin).not.toHaveBeenCalled();
});
it("accepts the existing Vault scheduler without exposing or replacing the secret", async () => {
  const r = await POST(
    new NextRequest("https://test.local", {
      headers: { "x-cron-secret": "vault-test" },
    }),
  );
  expect(r.status).toBe(200);
  expect(await r.json()).toMatchObject({ skipped: true });
  expect(m.admin.mock.results[0].value.from).not.toHaveBeenCalled();
});
it("also accepts the standard bearer cron secret", async () => {
  expect(
    (
      await GET(
        new NextRequest("https://test.local", {
          headers: { authorization: "Bearer cron-test" },
        }),
      )
    ).status,
  ).toBe(200);
});

it("scopes read-only maintenance diagnostics to the profile organization and never claims or saves a collection",async()=>{
 const creds={token:"t",userId:"1",version:"v25.0",source:"connection"};m.resolve.mockResolvedValue(creds);const q:any={select:vi.fn(),eq:vi.fn(),maybeSingle:vi.fn().mockResolvedValue({data:{organization_id:"org",username:"target"},error:null})};q.select.mockReturnValue(q);q.eq.mockReturnValue(q);const db={from:vi.fn(()=>q),rpc:vi.fn()};m.admin.mockReturnValue(db);m.discover.mockResolvedValue({username:"target",posts:[{id:"1"}]});const r=await POST(new NextRequest("https://test.local?diagnose=11111111-1111-4111-8111-111111111111",{headers:{"x-cron-secret":"vault-test"}}));expect(await r.json()).toMatchObject({diagnostic:true,available:true,source:"connection",publicPosts:1});expect(m.resolve).toHaveBeenCalledWith(db,"org");expect(m.discover).toHaveBeenCalledWith("org","target",creds);expect(db.rpc).not.toHaveBeenCalled();
});
it("never diagnoses a profile that does not exist",async()=>{
 const q:any={select:vi.fn(),eq:vi.fn(),maybeSingle:vi.fn().mockResolvedValue({data:null,error:null})};q.select.mockReturnValue(q);q.eq.mockReturnValue(q);m.admin.mockReturnValue({from:()=>q});const r=await POST(new NextRequest("https://test.local?diagnose=11111111-1111-4111-8111-111111111111",{headers:{"x-cron-secret":"vault-test"}}));expect(r.status).toBe(404);expect(m.discover).not.toHaveBeenCalled();
});
it("collects due profiles only for organizations with a connected account",async()=>{
 m.orgs.mockResolvedValue(["org-a"]);const q:any={select:vi.fn(),in:vi.fn(),eq:vi.fn(),lte:vi.fn(),order:vi.fn(),limit:vi.fn().mockResolvedValue({data:[],error:null})};for(const k of ["select","in","eq","lte","order"])q[k].mockReturnValue(q);m.admin.mockReturnValue({from:()=>q});const r=await GET(new NextRequest("https://test.local",{headers:{authorization:"Bearer cron-test"}}));expect(await r.json()).toEqual({results:[]});expect(q.in).toHaveBeenCalledWith("organization_id",["org-a"]);expect(q.limit).toHaveBeenCalledWith(2);
});
