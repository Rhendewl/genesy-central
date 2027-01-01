import { describe, expect, it } from "vitest";
import { GIDEON_REGRAS, resolveRegras, shiftDate, sugerirTipoEtapa, type GideonDados } from "@/lib/gideon/regras";
import { descricaoTarefa, inicioDoDia } from "@/lib/gideon/tarefas";
import { planejarConciliacao } from "@/lib/gideon/motor";

const NOW = new Date("2026-11-29T15:00:00Z");
const H = 3_600_000;
const D = 24 * H;
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

function base(): GideonDados {
  return {
    now: NOW,
    today: "2026-11-29",
    pipelines: [{ id: "p1", name: "Vendas" }],
    stages: [
      { id: "s1", pipeline_id: "p1", name: "Novo", order_index: 0, is_active: true, is_won: false, is_lost: false },
      { id: "s2", pipeline_id: "p1", name: "Proposta", order_index: 1, is_active: true, is_won: false, is_lost: false },
      { id: "s3", pipeline_id: "p1", name: "Ganho", order_index: 2, is_active: true, is_won: true, is_lost: false },
    ],
    leads: [],
    lastMoveByLead: new Map(),
    accounts: [{ id: "a1", account_name: "Conta A", status: "connected", last_sync_at: ago(2 * H) }],
    campaigns: [{ id: "c1", name: "ORA", objective: "leads", platform_account_id: "a1" }],
    metrics: [],
    overdueRevenues: [],
  };
}

function rodar(code: string, dados: GideonDados) {
  const item = resolveRegras([]).find(r => r.regra.code === code);
  if (!item) throw new Error(code);
  return item.regra.avaliar(dados, item.params);
}

const lead = (id: string, stage: string, createdAgo: number, extra: Partial<GideonDados["leads"][number]> = {}) => ({
  id, pipeline_id: "p1", stage_id: stage, created_at: ago(createdAgo), source: "meta_lead_ads", campaign_name: "ORA", ...extra,
});

describe("crm.lead_sem_atendimento", () => {
  it("conta leads na primeira etapa depois do limite de horas", () => {
    const dados = base();
    dados.leads = [lead("l1", "s1", 5 * H), lead("l2", "s1", 1 * H), lead("l3", "s2", 10 * H)];
    const [sinal] = rodar("crm.lead_sem_atendimento", dados);
    expect(sinal.metrics.leads).toBe(1);
    expect(sinal.severity).toBe("media");
    expect(sinal.title).toBe("1 lead sem atendimento em Vendas");
  });

  it("vira alta quando o mais antigo passa de 2 dias", () => {
    const dados = base();
    dados.leads = [lead("l1", "s1", 3 * D)];
    expect(rodar("crm.lead_sem_atendimento", dados)[0].severity).toBe("alta");
  });

  it("não conta leads atendidos pela nutrição automática do WhatsApp", () => {
    const dados = base();
    dados.leads = [lead("l1", "s1", 5 * H, { source: "site_guia_impulsionar" })];
    expect(rodar("crm.lead_sem_atendimento", dados)).toHaveLength(0);
  });

  it("ignora leads fora da janela", () => {
    const dados = base();
    dados.leads = [lead("l1", "s1", 20 * D)];
    expect(rodar("crm.lead_sem_atendimento", dados)).toHaveLength(0);
  });
});

describe("crm.leads_parados", () => {
  it("usa a última mudança de etapa e ignora ganhos", () => {
    const dados = base();
    dados.leads = [
      lead("l1", "s2", 20 * D), lead("l2", "s2", 20 * D), lead("l3", "s2", 20 * D),
      lead("l4", "s2", 20 * D), lead("l5", "s3", 20 * D),
    ];
    dados.lastMoveByLead.set("l4", ago(1 * D));
    const [sinal] = rodar("crm.leads_parados", dados);
    expect(sinal.metrics).toMatchObject({ leads: 3, etapa_principal: "Proposta" });
  });

  it("ignora etapas de perda e de espera mesmo sem a marcação no CRM", () => {
    const dados = base();
    dados.stages.push(
      { id: "s4", pipeline_id: "p1", name: "Perdido", order_index: 3, is_active: true, is_won: false, is_lost: false },
      { id: "s5", pipeline_id: "p1", name: "Contato Futuro", order_index: 4, is_active: true, is_won: false, is_lost: false },
      { id: "s6", pipeline_id: "p1", name: "Nome sujo", order_index: 5, is_active: true, is_won: false, is_lost: false },
    );
    dados.leads = ["s4", "s5", "s6", "s4", "s5"].map((stage, i) => lead(`x${i}`, stage, 20 * D));
    expect(rodar("crm.leads_parados", dados)).toHaveLength(0);
  });

  it("leads parados não chega a urgente", () => {
    const dados = base();
    dados.leads = Array.from({ length: 12 }, (_, i) => lead(`p${i}`, "s2", 20 * D));
    expect(rodar("crm.leads_parados", dados)[0].severity).toBe("media");
  });

  it("não abre abaixo do mínimo", () => {
    const dados = base();
    dados.leads = [lead("l1", "s2", 20 * D)];
    expect(rodar("crm.leads_parados", dados)).toHaveLength(0);
  });
});

describe("crm.queda_volume_leads", () => {
  it("compara as duas últimas semanas", () => {
    const dados = base();
    dados.leads = [
      ...Array.from({ length: 12 }, (_, i) => lead(`a${i}`, "s2", 10 * D)),
      ...Array.from({ length: 4 }, (_, i) => lead(`b${i}`, "s2", 2 * D)),
    ];
    const [sinal] = rodar("crm.queda_volume_leads", dados);
    expect(sinal.metrics).toMatchObject({ atual: 4, anterior: 12, queda_pct: 67 });
    expect(sinal.severity).toBe("alta");
  });

  it("precisa de base mínima", () => {
    const dados = base();
    dados.leads = [lead("a", "s2", 10 * D)];
    expect(rodar("crm.queda_volume_leads", dados)).toHaveLength(0);
  });
});

describe("tráfego", () => {
  it("acusa gasto sem leads nos últimos 3 dias", () => {
    const dados = base();
    dados.metrics = [0, 1, 2].map(i => ({ campaign_id: "c1", date: shiftDate("2026-11-29", -i), spend: "40", leads: 0, conversions: 0 }));
    const [sinal] = rodar("trafego.gasto_sem_resultado", dados);
    expect(sinal.metrics.gasto).toBe(120);
  });

  it("conversas contam como resultado (já vêm dentro de leads)", () => {
    const dados = base();
    dados.metrics = [{ campaign_id: "c1", date: "2026-11-29", spend: 150, leads: 2, conversions: 0 }];
    expect(rodar("trafego.gasto_sem_resultado", dados)).toHaveLength(0);
  });

  it("ignora campanhas de contas não conectadas", () => {
    const dados = base();
    dados.accounts = [];
    dados.metrics = [{ campaign_id: "c1", date: "2026-11-29", spend: 500, leads: 0, conversions: 0 }];
    expect(rodar("trafego.gasto_sem_resultado", dados)).toHaveLength(0);
  });

  it("compara o CPL da semana com as 3 anteriores", () => {
    const dados = base();
    dados.metrics = [
      { campaign_id: "c1", date: "2026-11-27", spend: 300, leads: 5, conversions: 0 },
      { campaign_id: "c1", date: "2026-11-10", spend: 300, leads: 15, conversions: 0 },
    ];
    const [sinal] = rodar("trafego.cpl_subiu", dados);
    expect(sinal.metrics).toMatchObject({ cpl_atual: 60, cpl_base: 20, variacao_pct: 200 });
    expect(sinal.severity).toBe("alta");
  });

  it("avisa conta que não sincroniza", () => {
    const dados = base();
    dados.accounts = [
      { id: "a1", account_name: "Conta A", status: "connected", last_sync_at: ago(3 * D) },
      { id: "a2", account_name: "Conta parada", status: "connected", last_sync_at: ago(3 * D) },
    ];
    dados.campaigns = [{ id: "cx", name: "X", objective: "leads", platform_account_id: "a1" }];
    dados.metrics = [{ campaign_id: "cx", date: "2026-11-27", spend: 50, leads: 1, conversions: 0 }];
    const sinais = rodar("trafego.conta_desatualizada", dados);
    // Só a conta em uso (com gasto) gera aviso; a que não é usada fica quieta.
    expect(sinais).toHaveLength(1);
    expect(sinais[0].title).toBe("Conta A não sincroniza há 3 dias");
  });
});

describe("financeiro e atribuição", () => {
  it("soma receitas vencidas", () => {
    const dados = base();
    dados.overdueRevenues = [
      { id: "r1", amount: "1500", due_date: "2026-11-20", description: null },
      { id: "r2", amount: 500, due_date: "2026-11-28", description: null },
    ];
    const [sinal] = rodar("financeiro.receitas_vencidas", dados);
    expect(sinal.metrics).toMatchObject({ quantidade: 2, total: 2000, dias_mais_antiga: 9 });
    expect(sinal.severity).toBe("alta");
  });

  it("mede leads do Meta sem campanha", () => {
    const dados = base();
    dados.leads = Array.from({ length: 10 }, (_, i) => lead(`l${i}`, "s2", D, { campaign_name: i < 4 ? null : "ORA" }));
    expect(rodar("atribuicao.meta_sem_campanha", dados)[0].metrics.pct).toBe(40);
  });
});

describe("resolveRegras", () => {
  it("aplica ajustes e desliga regras", () => {
    const regras = resolveRegras([
      { code: "crm.lead_sem_atendimento", enabled: true, params: { horas: 1, inventado: 5 } },
      { code: "trafego.cpl_subiu", enabled: false, params: null },
    ]);
    expect(regras.find(r => r.regra.code === "crm.lead_sem_atendimento")?.params).toMatchObject({ horas: 1 });
    expect(regras.find(r => r.regra.code === "crm.lead_sem_atendimento")?.params).not.toHaveProperty("inventado");
    expect(regras.some(r => r.regra.code === "trafego.cpl_subiu")).toBe(false);
    expect(regras).toHaveLength(GIDEON_REGRAS.length - 1);
  });
});

describe("planejarConciliacao", () => {
  const sinal = (fp: string, severity: "alta" | "media" = "media", ruleCode = "crm.x") => ({
    ruleCode, module: "crm" as const, severity, fingerprint: fp, title: fp, detail: "", actionUrl: "/crm", metrics: {},
  });

  it("abre, atualiza e resolve", () => {
    const plano = planejarConciliacao(
      [sinal("novo"), sinal("segue")],
      [
        { id: "1", fingerprint: "segue", severity: "media", status: "visto", notified_at: null, rule_code: "crm.x" },
        { id: "2", fingerprint: "sumiu", severity: "media", status: "aberto", notified_at: null, rule_code: "crm.x" },
        { id: "3", fingerprint: "falhou", severity: "media", status: "aberto", notified_at: null, rule_code: "trafego.y" },
      ],
      new Set(["crm.x"]),
      new Map(),
    );
    expect(plano.inserir.map(s => s.fingerprint)).toEqual(["novo"]);
    expect(plano.atualizar).toEqual([expect.objectContaining({ id: "1", reabrir: false, notificar: false })]);
    expect(plano.resolver).toEqual(["2"]);
  });

  it("reabre e notifica quando piora para alta", () => {
    const plano = planejarConciliacao(
      [sinal("segue", "alta")],
      [{ id: "1", fingerprint: "segue", severity: "media", status: "visto", notified_at: null, rule_code: "crm.x" }],
      new Set(["crm.x"]),
      new Map([["crm.x", true]]),
    );
    expect(plano.atualizar[0]).toMatchObject({ reabrir: true, notificar: true });
  });

  it("descartado não volta a notificar", () => {
    const plano = planejarConciliacao(
      [sinal("segue", "alta")],
      [{ id: "1", fingerprint: "segue", severity: "media", status: "descartado", notified_at: null, rule_code: "crm.x" }],
      new Set(["crm.x"]),
      new Map([["crm.x", true]]),
    );
    expect(plano.atualizar[0]).toMatchObject({ reabrir: false, notificar: false });
  });
});

describe("tipo de etapa", () => {
  it("o tipo revisado vence a dedução pelo nome", () => {
    const dados = base();
    dados.stages.push({ id: "s4", pipeline_id: "p1", name: "Aguardando retorno", order_index: 3, is_active: true, is_won: false, is_lost: false, stage_kind: "andamento" });
    dados.leads = ["a", "b", "c"].map(id => lead(id, "s4", 20 * D));
    expect(rodar("crm.leads_parados", dados)[0].metrics.leads).toBe(3);
  });

  it("sugere encerrada, espera ou andamento", () => {
    expect(sugerirTipoEtapa({ name: "Desqualificado", is_won: false, is_lost: false })).toBe("encerrada");
    expect(sugerirTipoEtapa({ name: "Contato Futuro", is_won: false, is_lost: false })).toBe("espera");
    expect(sugerirTipoEtapa({ name: "Proposta enviada", is_won: false, is_lost: false })).toBe("andamento");
    expect(sugerirTipoEtapa({ name: "Fechado", is_won: true, is_lost: false })).toBe("encerrada");
  });

  it("pede revisão só das etapas com leads e sem tipo", () => {
    const dados = base();
    dados.leads = [lead("a", "s2", D)];
    const [sinal] = rodar("crm.etapas_sem_tipo", dados);
    expect(sinal.metrics.etapas).toBe(1);
    expect(sinal.actionUrl).toBe("gideon:etapas");
    dados.stages = dados.stages.map(s => (s.id === "s2" ? { ...s, stage_kind: "andamento" as const } : s));
    expect(rodar("crm.etapas_sem_tipo", dados)).toHaveLength(0);
  });
});

describe("tarefas", () => {
  it("lead sem atendimento vira tarefa de hoje para o responsável do pipeline", () => {
    const dados = base();
    dados.leads = [lead("l1", "s1", 5 * H), lead("l2", "s1", 6 * H)];
    expect(rodar("crm.lead_sem_atendimento", dados)[0].tarefa).toEqual({ titulo: "Atender hoje 2 leads novos em Vendas", prazoDias: 0, prioridade: "alta", para: "pipeline" });
  });

  it("descrição explica que a tarefa fecha sozinha", () => {
    expect(descricaoTarefa({ detail: "Detalhe.", actionUrl: "/crm" })).toBe("Detalhe.\n\nAbrir: /crm\n\nCriada pelo Gideon. Ela fecha sozinha quando o problema for resolvido.");
    expect(inicioDoDia(new Date("2026-11-29T02:00:00Z"))).toBe("2026-11-28T03:00:00.000Z");
  });
});
