import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AoVivoInscrito } from "@/lib/aovivo/types";
import { InscritosTab } from "../admin/InscritosTab";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => createElement("a", { href, ...rest }, children),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const base: Omit<AoVivoInscrito, "id" | "nome" | "whatsapp" | "email" | "crm_lead_id"> = {
  inscrito_em: "2026-12-03T22:00:00Z",
  sessao_id: "s1",
  sessao_inicio: "2026-12-03T23:00:00Z",
  entrou_em: null,
  assistiu_ate_seg: 0,
  clicou_oferta_em: null,
  comprou_em: null,
  valor_compra: null,
};

const inscritos: AoVivoInscrito[] = [
  { ...base, id: "1", nome: "Ana Souza", whatsapp: "5585999990001", email: "ana@exemplo.com", crm_lead_id: "lead-ana", entrou_em: "2026-12-03T23:01:00Z", assistiu_ate_seg: 754 },
  { ...base, id: "2", nome: "Bruno Lima", whatsapp: "5585999990002", email: null, crm_lead_id: null },
];

async function montar() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ inscritos, limite: false, crm_configurado: true, origem_configurada: false }), { status: 200 })),
  );
  const el = document.createElement("div");
  document.body.appendChild(el);
  await act(async () => createRoot(el).render(createElement(InscritosTab, { eventoId: "e1", tituloEvento: "Live", sessoes: [] })));
  await act(async () => {});
  return el;
}

describe("aba Inscritos", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("lista nome, WhatsApp, e-mail e leva ao lead no CRM", async () => {
    const el = await montar();
    expect(el.textContent).toContain("Ana Souza");
    expect(el.textContent).toContain("(85) 99999-0001");
    expect(el.textContent).toContain("ana@exemplo.com");
    expect(el.textContent).toContain("Assistiu até 12:34");
    const link = el.querySelector('a[href="/crm?lead=lead-ana"]');
    expect(link).not.toBeNull();
    expect(el.querySelector('a[href="https://wa.me/5585999990001"]')).not.toBeNull();
    // Quem não está no CRM aparece no aviso com o botão de enviar.
    expect(el.textContent).toContain("1 inscrito ainda não está no CRM");
    expect(el.textContent).toContain("Enviar ao CRM");
  });

  it("busca por nome e filtra quem entrou", async () => {
    const el = await montar();
    const busca = el.querySelector('input[aria-label="Buscar inscrito"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(busca, "bruno");
      busca.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const tabela = el.querySelector("table")!;
    expect(tabela.textContent).toContain("Bruno Lima");
    expect(tabela.textContent).not.toContain("Ana Souza");

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(busca, "");
      busca.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const entraram = [...el.querySelectorAll("button")].find((b) => b.textContent === "Entraram")!;
    await act(async () => entraram.click());
    expect(el.querySelector("table")!.textContent).toContain("Ana Souza");
    expect(el.querySelector("table")!.textContent).not.toContain("Bruno Lima");
  });
});
