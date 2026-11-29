// ─────────────────────────────────────────────────────────────────────────────
// Gerenciador do Tráfego — contas, totais e derivados (CPR, CTR, CPM, CPC).
// Puro: recebe linhas já carregadas e devolve o que a tela mostra.
// ─────────────────────────────────────────────────────────────────────────────

export interface LinhaMetrica {
  date: string;
  spend: number;
  impressions: number;
  reach: number;
  link_clicks: number;
  leads: number;
  resultados: number;
}

export interface Totais {
  gasto: number;
  impressoes: number;
  alcance: number;
  cliques: number;
  leads: number;
  resultados: number;
  /** custo por resultado */
  cpr: number | null;
  ctr: number | null;
  cpm: number | null;
  cpc: number | null;
  /** cliques → resultados */
  conversao: number | null;
}

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? 0));
  return Number.isFinite(n) ? n : 0;
};

export function somar(rows: Array<Partial<LinhaMetrica>>): Totais {
  let gasto = 0, impressoes = 0, alcance = 0, cliques = 0, leads = 0, resultados = 0;
  for (const r of rows) {
    gasto += num(r.spend);
    impressoes += num(r.impressions);
    alcance += num(r.reach);
    cliques += num(r.link_clicks);
    leads += num(r.leads);
    resultados += num(r.resultados);
  }
  gasto = Math.round(gasto * 100) / 100;
  return {
    gasto, impressoes, alcance, cliques, leads, resultados,
    cpr: resultados > 0 ? gasto / resultados : null,
    ctr: impressoes > 0 ? (cliques / impressoes) * 100 : null,
    cpm: impressoes > 0 ? (gasto / impressoes) * 1000 : null,
    cpc: cliques > 0 ? gasto / cliques : null,
    conversao: cliques > 0 ? (resultados / cliques) * 100 : null,
  };
}

/** Agrupa linhas por uma chave (campanha, conjunto, anúncio) e soma cada grupo. */
export function totaisPor<T extends Partial<LinhaMetrica>>(rows: T[], chave: (r: T) => string | null | undefined): Map<string, Totais> {
  const grupos = new Map<string, T[]>();
  for (const r of rows) {
    const k = chave(r);
    if (!k) continue;
    const g = grupos.get(k);
    if (g) g.push(r); else grupos.set(k, [r]);
  }
  const out = new Map<string, Totais>();
  grupos.forEach((g, k) => out.set(k, somar(g)));
  return out;
}

/** Série diária dos últimos `dias` até `ate` (inclusive), com zero nos dias sem dado. */
export function serieDiaria(rows: Array<Partial<LinhaMetrica>>, ate: string, dias = 14): Array<{ date: string; gasto: number; resultados: number }> {
  const porDia = new Map<string, { gasto: number; resultados: number }>();
  for (const r of rows) {
    if (!r.date) continue;
    const d = porDia.get(r.date) ?? { gasto: 0, resultados: 0 };
    d.gasto += num(r.spend);
    d.resultados += num(r.resultados);
    porDia.set(r.date, d);
  }
  const fim = new Date(`${ate}T12:00:00Z`);
  const out: Array<{ date: string; gasto: number; resultados: number }> = [];
  for (let i = dias - 1; i >= 0; i--) {
    const d = new Date(fim);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const v = porDia.get(key) ?? { gasto: 0, resultados: 0 };
    out.push({ date: key, gasto: Math.round(v.gasto * 100) / 100, resultados: v.resultados });
  }
  return out;
}

/** Status da Meta → rótulo e tom para a tela. */
export type TomStatus = "ativo" | "pausado" | "problema" | "encerrado";

export function statusMeta(effective: string | null | undefined, status?: string | null): { rotulo: string; tom: TomStatus } {
  const s = (effective || status || "").toUpperCase();
  switch (s) {
    case "ACTIVE": case "ATIVA": return { rotulo: "Ativo", tom: "ativo" };
    case "PAUSED": case "PAUSADA": return { rotulo: "Pausado", tom: "pausado" };
    case "CAMPAIGN_PAUSED": return { rotulo: "Campanha pausada", tom: "pausado" };
    case "ADSET_PAUSED": return { rotulo: "Conjunto pausado", tom: "pausado" };
    case "IN_PROCESS": case "PENDING_REVIEW": case "EM_REVISAO": return { rotulo: "Em análise", tom: "pausado" };
    case "WITH_ISSUES": case "DISAPPROVED": return { rotulo: s === "DISAPPROVED" ? "Reprovado" : "Com problema", tom: "problema" };
    case "ARCHIVED": case "DELETED": case "FINALIZADA": return { rotulo: "Encerrado", tom: "encerrado" };
    default: return { rotulo: s ? s.toLowerCase() : "—", tom: "encerrado" };
  }
}

/** Orçamento legível: diário ou vitalício. */
export function rotuloOrcamento(diario?: number | null, vitalicio?: number | null): { valor: number; tipo: "dia" | "total" } | null {
  if (diario && diario > 0) return { valor: diario, tipo: "dia" };
  if (vitalicio && vitalicio > 0) return { valor: vitalicio, tipo: "total" };
  return null;
}

/** Link do Gerenciador de Anúncios da Meta para a conta e o item. */
export function linkMeta(adAccountId: string | null | undefined, nivel: "campaigns" | "adsets" | "ads", externalId?: string | null): string | null {
  const act = adAccountId?.replace(/^act_/, "");
  if (!act) return null;
  const sel = externalId ? `&selected_${nivel.replace(/s$/, "")}_ids=${externalId}` : "";
  return `https://adsmanager.facebook.com/adsmanager/manage/${nivel}?act=${act}${sel}`;
}
