import { describe, expect, it } from "vitest";
import { linkDaAcao } from "../acoes";

describe("link da tarefa criada pelo Gideon", () => {
  it("leva ao quadro da tarefa quando ele vem no resultado", () => {
    expect(linkDaAcao("criar_tarefa", { tarefa: { id: "t1", board_id: "b1" } })).toBe("/workspace/kanban?board=b1&task=t1");
  });
  it("sem quadro, abre só a tarefa (o Workspace descobre o quadro)", () => {
    expect(linkDaAcao("criar_tarefa", null, "t2")).toBe("/workspace/kanban?task=t2");
  });
});
