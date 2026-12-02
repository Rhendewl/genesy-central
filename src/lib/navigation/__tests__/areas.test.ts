import { describe, expect, it } from "vitest";
import { NAV_AREAS, areaForLocation, moduleForLocation, searchModules, visibleAreas } from "@/lib/navigation/areas";

describe("navegação por áreas", () => {
  it("mantém a ordem do Dock pedida", () => {
    expect(NAV_AREAS.map((area) => area.id)).toEqual(["inicio", "equipe", "comercial", "marketing", "clientes", "financeiro", "config"]);
  });

  it("acha a área pela rota, com o caminho mais longo vencendo", () => {
    expect(areaForLocation("/")).toBe("inicio");
    expect(areaForLocation("/workspace/kanban")).toBe("equipe");
    expect(areaForLocation("/workspace/onboarding/templates")).toBe("clientes");
    expect(areaForLocation("/crm")).toBe("comercial");
    expect(areaForLocation("/marketing/trafego")).toBe("marketing");
    expect(areaForLocation("/marketing")).toBe("marketing");
    expect(areaForLocation("/esteira")).toBe("equipe");
    expect(areaForLocation("/financeiro")).toBe("financeiro");
    expect(areaForLocation("/configuracoes/usuarios")).toBe("config");
  });

  it("usa a aba para separar entradas da mesma página", () => {
    expect(moduleForLocation("/clientes", "?tab=vgv")?.mod.id).toBe("vgv");
    expect(moduleForLocation("/clientes", "")?.mod.id).toBe("carteira");
    expect(moduleForLocation("/trafego", "?tab=portais")?.mod.id).toBe("portais");
    expect(moduleForLocation("/trafego", "?tab=contas")?.mod.id).toBe("trafego");
  });

  it("mostra só o que a pessoa pode ver e some com áreas vazias", () => {
    const areas = visibleAreas({ isOwner: false, member: { role: "member", is_active: true, permissions: ["dashboard", "crm", "marketing", "marketing.trafego"] } });
    expect(areas.map((area) => area.id)).toEqual(["inicio", "comercial", "marketing", "clientes"]);
    expect(areas.find((area) => area.id === "marketing")?.modules.map((mod) => mod.id)).toEqual(["trafego"]);
    expect(areas.find((area) => area.id === "clientes")?.modules.map((mod) => mod.id)).toEqual(["portais"]);
    expect(areas.find((area) => area.id === "comercial")?.modules.map((mod) => mod.id)).toEqual(["crm"]);
  });

  it("libera tudo para dono e administrador, e só o início para inativo", () => {
    const all = NAV_AREAS.flatMap((area) => area.modules).length;
    expect(visibleAreas({ isOwner: true, member: null }).flatMap((area) => area.modules)).toHaveLength(all);
    expect(visibleAreas({ isOwner: false, member: { role: "admin", is_active: true, permissions: [] } }).flatMap((area) => area.modules)).toHaveLength(all);
    expect(visibleAreas({ isOwner: false, member: { role: "member", is_active: false, permissions: ["crm"] } }).map((area) => area.id)).toEqual(["inicio"]);
  });

  it("busca sem acento e por palavra extra", () => {
    expect(searchModules("analise", NAV_AREAS)[0].mod.id).toBe("analise-comercial");
    expect(searchModules("alfred", NAV_AREAS)[0].mod.id).toBe("agentes");
    expect(searchModules("crm", NAV_AREAS)[0].mod.id).toBe("crm");
    expect(searchModules("xyz-nada", NAV_AREAS)).toHaveLength(0);
  });
});
