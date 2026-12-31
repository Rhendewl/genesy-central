import { describe, expect, it } from "vitest";
import { categoriaDoAviso, categoriasDoPapel, recebeAviso } from "../categorias";
import { dispatchPushToUser } from "../push-dispatcher";

describe("categorias de aviso", () => {
  it("separa resposta de contato, IA e queda do WhatsApp", () => {
    expect(categoriaDoAviso("whatsapp_central", "wa-central-resposta:1:x")).toBe("whatsapp_respostas");
    expect(categoriaDoAviso("whatsapp_central", "wa-central-ia-aceitou:1")).toBe("whatsapp_ia");
    expect(categoriaDoAviso("whatsapp_nurture", "whatsapp-session-down:2026-12-31")).toBe("whatsapp_conexao");
    expect(categoriaDoAviso("whatsapp_nurture", "whatsapp-reply:1")).toBe("whatsapp_respostas");
    expect(categoriaDoAviso("origem_nova", "x")).toBeUndefined();
  });

  it("respeita a chave geral, o tipo desligado e a pausa", () => {
    expect(recebeAviso({}, "gideon")).toBe(true);
    expect(recebeAviso({ avisos_desligados: ["gideon"] }, "gideon")).toBe(false);
    expect(recebeAviso({ avisos_desligados: ["gideon"] }, "tarefas")).toBe(true);
    expect(recebeAviso({ avisos_ativos: false })).toBe(false);
    expect(recebeAviso({ is_active: false }, "tarefas")).toBe(false);
  });

  it("na pausa, mantém os avisos dos leads da pessoa e corta os da empresa", () => {
    const pausado = { is_active: false, pausado_em: "2026-12-31" };
    expect(recebeAviso(pausado, "crm_leads")).toBe(true);
    expect(recebeAviso(pausado, "gideon")).toBe(true);
    expect(recebeAviso(pausado, "clientes_pagamentos")).toBe(false);
    expect(recebeAviso(pausado)).toBe(false);
    expect(recebeAviso({ ...pausado, avisos_desligados: ["crm_leads"] }, "crm_leads")).toBe(false);
  });

  it("não oferece a um corretor os avisos que só administradores recebem", () => {
    const corretor = categoriasDoPapel("comercial").map(({ key }) => key);
    expect(corretor).toContain("crm_leads");
    expect(corretor).not.toContain("clientes_pagamentos");
  });

  it("não envia push do tipo desligado", async () => {
    const db = { from: (tabela: string) => {
      if (tabela !== "user_profiles") throw new Error("não deveria buscar aparelhos");
      return { select: () => ({ eq: async () => ({ data: [{ is_active: true, avisos_ativos: true, avisos_desligados: ["gideon"] }], error: null }) }) };
    } };
    const r = await dispatchPushToUser(db as never, "u", "t", "c", { categoria: "gideon" });
    expect(r.skippedReason).toBe("muted");
  });
});
