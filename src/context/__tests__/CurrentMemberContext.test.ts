import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ user: "ana", permissions: ["marketing"] as string[], avisar: (() => undefined) as (evento: string, sessao: unknown) => void, leituras: 0 }));
vi.mock("@/lib/supabase", () => {
  const db = {
    auth: {
      getSession: async () => { await new Promise((r) => setTimeout(r, 15)); return { data: { session: { user: { id: s.user } } }, error: null }; },
      onAuthStateChange: (fn: typeof s.avisar) => { s.avisar = fn; return { data: { subscription: { unsubscribe() {} } } }; },
    },
    from: () => ({ select: () => ({ eq: async (_: string, id: string) => { s.leituras++; return { data: [{ id, owner_id: "dono", auth_user_id: id, full_name: id, is_active: true, permissions: s.permissions }], error: null }; } }) }),
  };
  return { getSupabaseClient: () => db };
});
import { CurrentMemberProvider, useCurrentMember } from "../CurrentMemberContext";

let root: Root, host: HTMLDivElement, vistos: string[];
function Tela() { const { member, isLoading } = useCurrentMember(); vistos.push(isLoading ? "carregando" : `${member?.full_name}:${member?.permissions.join()}`); return null; }
// Vários act curtos: dentro de um só, o React junta tudo e o "carregando" nem é desenhado.
const esperar = async () => { for (let i = 0; i < 10; i++) await act(async () => { await new Promise((r) => setTimeout(r, 6)); }); };
const avisar = async (evento: string, id: string) => { await act(async () => { s.avisar(evento, { user: { id } }); }); await esperar(); };

describe("usuário atual", () => {
  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    Object.assign(s, { user: "ana", permissions: ["marketing"], leituras: 0 }); vistos = [];
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    await act(async () => root.render(createElement(CurrentMemberProvider, null, createElement(Tela)))); await esperar();
    vistos = [];
  });
  afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

  it("não volta ao carregamento quando a mesma pessoa retorna à aba, e ainda confere o acesso", async () => {
    const antes = s.leituras; s.permissions = [];
    await avisar("SIGNED_IN", "ana");
    expect(vistos).not.toContain("carregando");
    expect(s.leituras).toBeGreaterThan(antes);
    expect(vistos.at(-1)).toBe("ana:");
  });
  it("recarrega tudo quando entra outra pessoa", async () => {
    s.user = "bia"; await avisar("SIGNED_IN", "bia");
    expect(vistos).toContain("carregando");
    expect(vistos.at(-1)).toBe("bia:marketing");
  });
  it("recarrega quando a mesma pessoa entra depois de sair", async () => {
    await act(async () => { s.avisar("SIGNED_OUT", null); }); vistos = [];
    await avisar("SIGNED_IN", "ana");
    expect(vistos).toContain("carregando");
  });
});
