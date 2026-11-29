import { describe, expect, it } from "vitest";
import { lerAgente, lerTextoMensagem } from "../mensagens";
import { lerRespostaAgente } from "@/lib/gideon/agente/ponte";

describe("conversa com os agentes", () => {
  it("valida agente e texto", () => {
    expect(lerAgente("alfred")).toBe("alfred");
    expect(lerAgente("gideon")).toBeNull();
    expect(lerTextoMensagem("  oi  ")).toBe("oi");
    expect(lerTextoMensagem("")).toBeNull();
    expect(lerTextoMensagem("x".repeat(4001))).toBeNull();
  });
  it("o Gideon pode propor um pedido ao agente", () => {
    const r = lerRespostaAgente({ texto: "Posso pedir ao Alfred.", propostas: [{ tool: "pedir_agente", args: { agente: "alfred", pedido: "Subir a verba" } }] });
    expect(r.ok).toBe(true);
  });
});
