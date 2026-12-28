import { describe, expect, it, vi } from "vitest";
import { AstraCallsAdmin } from "@/lib/whatsapp-nurture/astracalls";

function sse(eventos: unknown[]) {
  const texto = eventos.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");
  return new Response(new ReadableStream({
    start(c) {
      const bytes = new TextEncoder().encode(texto);
      // Em dois pedaços, cortando no meio de um evento.
      c.enqueue(bytes.slice(0, 40));
      c.enqueue(bytes.slice(40));
      c.close();
    },
  }), { status: 200, headers: { "Content-Type": "text/event-stream" } });
}

describe("QR do AstraCalls", () => {
  it("abre os eventos, pede o pareamento e devolve o QR da conta certa", async () => {
    const chamadas: string[] = [];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/api/events")) {
        return sse([
          { type: "session-list", sessions: [] },
          { type: "session-qr", sessionId: "OUTRA", qr: "2@nao-e-esta" },
          { type: "session-qr", sessionId: "S1", qr: "2@abc,def" },
        ]);
      }
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    const r = await new AstraCallsAdmin({ baseUrl: "https://api.x", apiKey: "k" }, fetcher).esperarQr("S1", 2000);
    expect(r).toEqual({ qr: "2@abc,def", conectado: false });
    expect(chamadas).toContain("POST https://api.x/api/sessions/S1/pair");
  });

  it("se a conta já parear, avisa que conectou", async () => {
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith("/api/events") ? sse([{ type: "auth-state", sessionId: "S1", state: "open", paired: true }]) : new Response(null, { status: 204 }),
    ) as unknown as typeof fetch;
    const r = await new AstraCallsAdmin({ baseUrl: "https://api.x", apiKey: "k" }, fetcher).esperarQr("S1", 2000);
    expect(r).toEqual({ qr: null, conectado: true });
  });

  it("sem QR no tempo, devolve vazio", async () => {
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith("/api/events") ? sse([{ type: "session-list", sessions: [] }]) : new Response(null, { status: 204 }),
    ) as unknown as typeof fetch;
    const r = await new AstraCallsAdmin({ baseUrl: "https://api.x", apiKey: "k" }, fetcher).esperarQr("S1", 500);
    expect(r).toEqual({ qr: null, conectado: false });
  });
});
