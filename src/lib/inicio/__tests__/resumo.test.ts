import { describe, expect, it } from "vitest";
import type { GideonSinal } from "@/hooks/useGideonSinais";
import type { WorkspaceTask } from "@/types/workspace";
import { alertaSemTarefa, cplPorConta, leadsPorDia, linkDaTarefa, metaVigente, ocultarReais, partesDoAlerta, rotuloPrazo, separarTarefas, taxaDePassagem } from "../resumo";

const HOJE = "2026-12-23";
const tarefa = (id: string, extra: Partial<WorkspaceTask> = {}) =>
  ({ id, title: id, status: "a_fazer", priority: "media", due_date: null, ...extra }) as WorkspaceTask;

describe("Início", () => {
  it("conta os leads por dia no fuso de Fortaleza e preenche os dias vazios", () => {
    const serie = leadsPorDia([
      { received_at: "2026-12-24T01:30:00Z", entered_at: "2026-12-24" }, // 22h30 do dia 23
      { received_at: null, entered_at: "2026-12-21" },
      { received_at: null, entered_at: "2026-11-01" },
    ], HOJE, 3);
    expect(serie).toEqual([{ dia: "2026-12-21", leads: 1 }, { dia: "2026-12-22", leads: 0 }, { dia: HOJE, leads: 1 }]);
  });

  it("separa o que é foco do que ficou velho", () => {
    const { foco, antigas, depois } = separarTarefas([
      tarefa("semana", { due_date: "2026-12-28" }), tarefa("hoje", { due_date: HOJE }), tarefa("atraso", { due_date: "2026-12-18" }),
      tarefa("velha", { due_date: "2026-10-23" }), tarefa("velha-alta", { due_date: "2026-11-28", priority: "alta" }),
      tarefa("sem-prazo"), tarefa("urgente", { priority: "urgente" }), tarefa("feita", { due_date: HOJE, status: "concluido" }),
    ], HOJE);
    expect(foco.map(t => t.id)).toEqual(["atraso", "hoje", "semana", "urgente"]);
    expect(antigas.map(t => t.id)).toEqual(["velha-alta", "velha"]);
    expect(depois.map(t => t.id)).toEqual(["sem-prazo"]);
  });

  it("escreve o prazo em palavras", () => {
    expect(rotuloPrazo("2026-12-22", HOJE)).toEqual({ texto: "1 dia de atraso", tom: "atrasado" });
    expect(rotuloPrazo(HOJE, HOJE).texto).toBe("Hoje");
    expect(rotuloPrazo("2026-12-24", HOJE).texto).toBe("Amanhã");
    expect(rotuloPrazo("2026-12-28", HOJE).texto).toBe("Segunda, 28");
    expect(rotuloPrazo("2026-10-23", HOJE)).toEqual({ texto: "23 out", tom: "normal" });
    expect(rotuloPrazo("2029-10-23", HOJE).texto).toBe("23 out 2029");
  });

  it("lê o alerta e o link que o Gideon deixa na tarefa", () => {
    expect(partesDoAlerta("9 leads sem atendimento em Thiago | Remax")).toEqual({ titulo: "9 leads sem atendimento", onde: "Thiago | Remax" });
    expect(linkDaTarefa("Texto.\n\nAbrir: /crm?pipeline=1\n\nCriada pelo Gideon.")).toBe("/crm?pipeline=1");
    expect(linkDaTarefa("Abrir: https://fora.com")).toBeNull();
  });

  it("não repete como aviso o alerta que já é tarefa aberta", () => {
    const sinal = (id: string, url: string, task: string | null) => ({ id, action_url: url, tarefa: task ? { id: task } : null }) as unknown as GideonSinal;
    const sinais = [sinal("a", "/crm", "t1"), sinal("b", "gideon:etapas", null), sinal("c", "/crm", "fechada")];
    expect(alertaSemTarefa(sinais, new Set(["t1"]))?.id).toBe("c");
    expect(alertaSemTarefa(sinais.slice(0, 2), new Set(["t1"]))).toBeNull();
  });

  it("oculta valores em reais dentro de textos", () => {
    expect(ocultarReais("Oferta de R$ 2.500/mês", "••••")).toBe("Oferta de R$ ••••/mês");
    expect(ocultarReais("Fazer 4 posts", "••••")).toBe("Fazer 4 posts");
  });

  it("mostra as contas que mais investem, da mais cara para a mais barata", () => {
    const linha = (conta: string, spend: number, leads: number, date = "2026-12-10") => ({ date, spend, leads, platform_account_id: conta });
    const contas = ["a", "b", "c"].map(id => ({ id, account_name: id }));
    const r = cplPorConta([linha("a", 100, 10), linha("a", 100, 10, "2026-12-22"), linha("b", 300, 3), linha("c", 5, 0)], contas, HOJE);
    expect(r.map(c => [c.id, c.cpl, c.noAr, c.caro])).toEqual([["b", 100, false, true], ["a", 10, true, false]]);
  });

  it("calcula a passagem entre etapas do funil", () => {
    expect(taxaDePassagem(258, 8)?.texto).toBe("3%");
    expect(taxaDePassagem(900, 2)?.texto).toBe("<1%");
    expect(taxaDePassagem(2, 0)?.texto).toBe("0%");
    expect(taxaDePassagem(0, 0)).toBeNull();
  });

  it("usa a última meta definida até o mês atual", () => {
    const metas = [{ year: 2026, month: 11, mrr_goal: "8000" }, { year: 2026, month: 12, mrr_goal: 0 }, { year: 2027, month: 1, mrr_goal: 20000 }];
    expect(metaVigente(metas, HOJE)).toBe(8000);
    expect(metaVigente([], HOJE)).toBeNull();
  });
});
