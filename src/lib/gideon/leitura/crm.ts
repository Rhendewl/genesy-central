// ─────────────────────────────────────────────────────────────────────────────
// Leitura comercial do CRM (aba Análise): entrada de leads, primeiro contato,
// avanço no funil, vendas e perdas, por origem e por responsável.
// calcularLeituraCrm é pura; lerCrm busca no banco e chama ela.
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  FORMATO_RESPOSTA, brlTxt, numero, ordenarSinais, pctTxt, r1, r2, todasAsLinhas,
  type PacoteLeitura, type SinalLeitura,
} from "./tipos";

export interface EtapaCrm { id: string; pipeline_id: string; name: string; order_index: number; is_won: boolean; is_lost: boolean }
export interface LeadCrm { lead_id: string; pipeline_id: string | null; stage_id: string | null; created_at: string; canal: string; assigned_to: string | null; deal_value: number | null }
export interface MovCrm { lead_id: string; stage_id: string | null; moved_at: string }

export interface EntradaCrm {
  titulo: string;
  dias: number;
  de: string; ate: string; deAnt: string;
  agora?: Date;
  etapas: EtapaCrm[];
  /** leads criados desde deAnt (período anterior + atual) */
  leads: LeadCrm[];
  /** movimentações desde deAnt dos leads acima e das vendas/perdas no período */
  movs: MovCrm[];
  /** leads em aberto (fora de ganho/perda), qualquer data, com a última movimentação */
  abertos: Array<{ lead_id: string; stage_id: string | null; ultima: string }>;
  nomes: Map<string, string>;
}

const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const horasTxt = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${r1(h).toString().replace(".", ",")} h` : `${Math.round(h / 24)} dias`);

export function calcularLeituraCrm(e: EntradaCrm): PacoteLeitura {
  const agora = e.agora ?? new Date();
  const etapa = new Map(e.etapas.map(s => [s.id, s]));
  const ganho = new Set(e.etapas.filter(s => s.is_won).map(s => s.id));
  const perda = new Set(e.etapas.filter(s => s.is_lost).map(s => s.id));

  const noPeriodo = (iso: string) => iso >= e.de;
  const leadsAtual = e.leads.filter(l => noPeriodo(l.created_at));
  const leadsAnt = e.leads.filter(l => !noPeriodo(l.created_at) && l.created_at >= e.deAnt);
  const leadPorId = new Map(e.leads.map(l => [l.lead_id, l]));

  // Movimentações por lead (ordenadas)
  const movsPorLead = new Map<string, MovCrm[]>();
  for (const m of [...e.movs].sort((a, b) => a.moved_at.localeCompare(b.moved_at))) {
    const lista = movsPorLead.get(m.lead_id) ?? [];
    lista.push(m); movsPorLead.set(m.lead_id, lista);
  }

  // Primeiro contato = primeira mudança de etapa depois de entrar
  const contato = (ls: LeadCrm[]) => {
    const horas: number[] = [];
    let sem = 0;
    for (const l of ls) {
      const p = movsPorLead.get(l.lead_id)?.find(m => m.moved_at > l.created_at);
      if (p) horas.push((new Date(p.moved_at).getTime() - new Date(l.created_at).getTime()) / 3_600_000);
      else sem++;
    }
    return { mediana: mediana(horas), sem, total: ls.length };
  };
  const cAtual = contato(leadsAtual), cAnt = contato(leadsAnt);

  // Vendas e perdas pela data em que o lead entrou na etapa de ganho/perda
  const fechamentos = (alvo: Set<string>, de: string, ate: string) => {
    const ids = new Set<string>();
    for (const m of e.movs) if (m.stage_id && alvo.has(m.stage_id) && m.moved_at >= de && m.moved_at < ate) ids.add(m.lead_id);
    return ids;
  };
  const fimAtual = new Date(new Date(e.ate).getTime() + 86_400_000).toISOString();
  const vendas = fechamentos(ganho, e.de, fimAtual), vendasAnt = fechamentos(ganho, e.deAnt, e.de);
  const perdas = fechamentos(perda, e.de, fimAtual);
  const valor = (ids: Set<string>) => Array.from(ids).reduce((s, id) => s + Number(leadPorId.get(id)?.deal_value ?? 0), 0);

  // Funil dos leads que entraram no período: quantos chegaram a cada etapa (ordem do pipeline)
  const funil: Array<{ etapa: string; chegaram: number }> = [];
  const etapasOrdenadas = e.etapas.filter(s => !s.is_lost).sort((a, b) => a.order_index - b.order_index);
  if (new Set(etapasOrdenadas.map(s => s.pipeline_id)).size === 1) {
    for (const s of etapasOrdenadas) {
      let n = 0;
      for (const l of leadsAtual) {
        const atual = l.stage_id ? etapa.get(l.stage_id) : undefined;
        const passou = (movsPorLead.get(l.lead_id) ?? []).some(m => m.stage_id && (etapa.get(m.stage_id)?.order_index ?? -1) >= s.order_index && !perda.has(m.stage_id));
        if ((atual && !atual.is_lost && atual.order_index >= s.order_index) || passou) n++;
      }
      funil.push({ etapa: s.name, chegaram: n });
    }
  }

  // Por origem e por responsável
  const agrupar = (chave: (l: LeadCrm) => string) => {
    const g = new Map<string, { leads: number; vendas: number; horas: number[] }>();
    for (const l of leadsAtual) {
      const k = chave(l);
      const v = g.get(k) ?? { leads: 0, vendas: 0, horas: [] };
      v.leads++;
      const atual = l.stage_id ? etapa.get(l.stage_id) : undefined;
      if (atual?.is_won) v.vendas++;
      const p = movsPorLead.get(l.lead_id)?.find(m => m.moved_at > l.created_at);
      if (p) v.horas.push((new Date(p.moved_at).getTime() - new Date(l.created_at).getTime()) / 3_600_000);
      g.set(k, v);
    }
    return Array.from(g.entries()).sort((a, b) => b[1].leads - a[1].leads);
  };
  const porOrigem = agrupar(l => l.canal || "outro");
  const porResp = agrupar(l => (l.assigned_to ? e.nomes.get(l.assigned_to) ?? "Sem nome" : "Sem responsável"));

  // Parados: em aberto sem mudar de etapa há 7 dias ou mais
  const parados = e.abertos.filter(a => (agora.getTime() - new Date(a.ultima).getTime()) / 86_400_000 >= 7);
  const paradosPorEtapa = new Map<string, number>();
  for (const p of parados) { const n = p.stage_id ? etapa.get(p.stage_id)?.name ?? "Sem etapa" : "Sem etapa"; paradosPorEtapa.set(n, (paradosPorEtapa.get(n) ?? 0) + 1); }

  const sinais: SinalLeitura[] = [];
  const suficiente = leadsAtual.length >= 5 || vendas.size > 0;
  if (suficiente) {
    if (leadsAnt.length >= 10) {
      const rel = (leadsAtual.length - leadsAnt.length) / leadsAnt.length;
      if (rel <= -0.25) sinais.push({ nivel: "atencao", peso: 2, texto: `Entraram ${leadsAtual.length} leads, contra ${leadsAnt.length} no período anterior (${Math.round(rel * 100)}%).` });
      else if (rel >= 0.25) sinais.push({ nivel: "positivo", peso: 1, texto: `Entrada de leads subiu: ${leadsAnt.length} → ${leadsAtual.length}.` });
    }
    const pctSem = leadsAtual.length ? (cAtual.sem / leadsAtual.length) * 100 : 0;
    if (leadsAtual.length >= 5 && pctSem >= 30) sinais.push({ nivel: "atencao", peso: 3, texto: `${cAtual.sem} de ${leadsAtual.length} leads do período (${Math.round(pctSem)}%) ainda não tiveram nenhum contato.` });
    if (cAtual.mediana != null && cAtual.mediana > 24) sinais.push({ nivel: "atencao", peso: 3, texto: `O primeiro contato está levando ${horasTxt(cAtual.mediana)} (mediana).${cAnt.mediana != null ? ` Antes: ${horasTxt(cAnt.mediana)}.` : ""}` });
    else if (cAtual.mediana != null && cAnt.mediana != null && cAtual.mediana < cAnt.mediana * 0.7) sinais.push({ nivel: "positivo", peso: 1, texto: `Primeiro contato mais rápido: ${horasTxt(cAtual.mediana)}, contra ${horasTxt(cAnt.mediana)} antes.` });

    if (vendasAnt.size >= 2 && vendas.size < vendasAnt.size * 0.6) sinais.push({ nivel: "atencao", peso: 3, texto: `${vendas.size} ${vendas.size === 1 ? "venda" : "vendas"} no período, contra ${vendasAnt.size} no anterior.` });
    else if (vendas.size > 0 && vendas.size >= vendasAnt.size * 1.4 && vendasAnt.size > 0) sinais.push({ nivel: "positivo", peso: 2, texto: `${vendas.size} ${vendas.size === 1 ? "venda" : "vendas"} no período, contra ${vendasAnt.size} no anterior.` });

    // Etapa onde o funil mais perde
    let gargalo: { de: string; para: string; pct: number } | null = null;
    for (let i = 1; i < funil.length; i++) {
      const a = funil[i - 1].chegaram, b = funil[i].chegaram;
      if (a < 5) continue;
      const pct = ((a - b) / a) * 100;
      if (!gargalo || pct > gargalo.pct) gargalo = { de: funil[i - 1].etapa, para: funil[i].etapa, pct };
    }
    if (gargalo && gargalo.pct >= 50) sinais.push({ nivel: "atencao", peso: 2, texto: `${Math.round(gargalo.pct)}% dos leads param entre "${gargalo.de}" e "${gargalo.para}".` });

    const origemSemVenda = porOrigem.find(([, v]) => v.leads >= 10 && v.vendas === 0);
    if (origemSemVenda && vendas.size > 0) sinais.push({ nivel: "info", peso: 1, texto: `${origemSemVenda[1].leads} leads de ${origemSemVenda[0]} e nenhuma venda ainda.` });

    // Responsável muito acima ou abaixo da média no primeiro contato
    const medGeral = cAtual.mediana;
    if (medGeral != null) {
      const lento = porResp.filter(([, v]) => v.leads >= 5 && (mediana(v.horas) ?? 0) > Math.max(24, medGeral * 2)).sort((a, b) => (mediana(b[1].horas) ?? 0) - (mediana(a[1].horas) ?? 0))[0];
      if (lento) sinais.push({ nivel: "atencao", peso: 2, texto: `${lento[0]} leva ${horasTxt(mediana(lento[1].horas)!)} para o primeiro contato (${lento[1].leads} leads).` });
    }
  }
  if (parados.length >= 5) {
    const pior = Array.from(paradosPorEtapa.entries()).sort((a, b) => b[1] - a[1])[0];
    sinais.push({ nivel: "atencao", peso: 2, texto: `${parados.length} leads em aberto sem mudar de etapa há 7 dias ou mais (mais em "${pior[0]}": ${pior[1]}).` });
  }

  const conv = (v: number, l: number) => (l > 0 ? r1((v / l) * 100) : null);
  return {
    tipo: "crm",
    titulo: e.titulo,
    periodo: { de: e.de.slice(0, 10), ate: e.ate.slice(0, 10), dias: e.dias, comparado_com: { de: e.deAnt.slice(0, 10), ate: e.de.slice(0, 10) } },
    dados_suficientes: suficiente,
    numeros: [
      numero("Leads novos", leadsAtual.length, leadsAnt.length, "int"),
      numero("Vendas", vendas.size, vendasAnt.size, "int"),
      numero("Valor vendido", r2(valor(vendas)), r2(valor(vendasAnt)), "brl"),
      numero("Perdas", perdas.size, null, "int"),
      numero("Mediana até o 1º contato (h)", cAtual.mediana == null ? null : r1(cAtual.mediana), cAnt.mediana == null ? null : r1(cAnt.mediana), "int", "menor"),
      numero("Leads sem nenhum contato", cAtual.sem, cAnt.sem, "int", "menor"),
      numero("Parados há 7+ dias (em aberto)", parados.length, null, "int", "menor"),
    ],
    sinais: ordenarSinais(sinais).slice(0, 8),
    recortes: {
      funil,
      por_origem: porOrigem.slice(0, 6).map(([k, v]) => ({ origem: k, leads: v.leads, vendas: v.vendas, conversao_pct: conv(v.vendas, v.leads) })),
      por_responsavel: porResp.slice(0, 8).map(([k, v]) => ({ responsavel: k, leads: v.leads, vendas: v.vendas, conversao_pct: conv(v.vendas, v.leads), mediana_1o_contato_h: mediana(v.horas) == null ? null : r1(mediana(v.horas)!) })),
      parados_por_etapa: Object.fromEntries(paradosPorEtapa),
      ticket_medio: vendas.size ? brlTxt(valor(vendas) / vendas.size) : null,
    },
    formato_resposta: FORMATO_RESPOSTA,
  };
}

export interface AlvoCrm { pipelineIds?: string[]; dias: number }

/** Busca os dados comerciais do CRM (pipelines escolhidos ou todos os ativos) e devolve o pacote. */
export async function lerCrm(db: SupabaseClient, ownerId: string, alvo: AlvoCrm, agora = new Date()): Promise<PacoteLeitura> {
  const DIA = 86_400_000;
  const ate = agora.toISOString();
  const de = new Date(agora.getTime() - alvo.dias * DIA).toISOString();
  const deAnt = new Date(agora.getTime() - 2 * alvo.dias * DIA).toISOString();

  const { data: pipes } = await db.from("crm_pipelines").select("id,name").eq("user_id", ownerId).eq("is_active", true);
  const todos = (pipes ?? []) as Array<{ id: string; name: string }>;
  const escolhidos = alvo.pipelineIds?.length ? todos.filter(p => alvo.pipelineIds!.includes(p.id)) : todos;
  if (!escolhidos.length) throw new Error("Nenhum pipeline ativo encontrado.");
  const ids = escolhidos.map(p => p.id);

  const { data: etapasRaw } = await db.from("crm_stages").select("id,pipeline_id,name,order_index,is_won,is_lost").in("pipeline_id", ids);
  const etapas = ((etapasRaw ?? []) as EtapaCrm[]).map(s => ({ ...s, is_won: !!s.is_won, is_lost: !!s.is_lost }));
  const finais = new Set(etapas.filter(s => s.is_won || s.is_lost).map(s => s.id));

  const leads = await todasAsLinhas<LeadCrm>(d => d.from("gideon_lead_origem")
    .select("lead_id,pipeline_id,stage_id,created_at,canal,assigned_to,deal_value")
    .eq("owner_id", ownerId).in("pipeline_id", ids).gte("created_at", deAnt).order("created_at"), db);

  // Movimentações: dos leads do período e todas as entradas em ganho/perda no período
  const movs: MovCrm[] = [];
  const leadIds = leads.map(l => l.lead_id);
  for (let i = 0; i < leadIds.length; i += 200) {
    const { data } = await db.from("crm_lead_stage_history").select("lead_id,stage_id,moved_at").in("lead_id", leadIds.slice(i, i + 200)).gte("moved_at", deAnt);
    movs.push(...((data ?? []) as MovCrm[]));
  }
  if (finais.size) {
    const fechou = await todasAsLinhas<MovCrm>(d => d.from("crm_lead_stage_history").select("lead_id,stage_id,moved_at")
      .in("stage_id", Array.from(finais)).gte("moved_at", deAnt).order("moved_at"), db);
    const vistos = new Set(movs.map(m => `${m.lead_id}|${m.moved_at}`));
    for (const m of fechou) if (!vistos.has(`${m.lead_id}|${m.moved_at}`)) movs.push(m);
    // valor das vendas de leads antigos
    const faltam = Array.from(new Set(fechou.map(m => m.lead_id))).filter(id => !leads.some(l => l.lead_id === id));
    for (let i = 0; i < faltam.length; i += 200) {
      const { data } = await db.from("gideon_lead_origem").select("lead_id,pipeline_id,stage_id,created_at,canal,assigned_to,deal_value").in("lead_id", faltam.slice(i, i + 200));
      // entram só para o valor das vendas: ficam fora do período de entrada
      for (const l of (data ?? []) as LeadCrm[]) leads.push({ ...l, created_at: "0000-01-01T00:00:00Z" });
    }
  }

  // Em aberto: leads dos pipelines fora de ganho/perda, criados nos últimos 180 dias
  const abertosRaw = await todasAsLinhas<{ id: string; stage_id: string | null; created_at: string }>(d => d.from("leads")
    .select("id,stage_id,created_at").eq("user_id", ownerId).in("pipeline_id", ids)
    .gte("created_at", new Date(agora.getTime() - 180 * DIA).toISOString()).order("created_at"), db);
  const emAberto = abertosRaw.filter(l => !l.stage_id || !finais.has(l.stage_id));
  const ultima = new Map<string, string>();
  for (let i = 0; i < emAberto.length; i += 200) {
    const { data } = await db.from("crm_lead_stage_history").select("lead_id,moved_at").in("lead_id", emAberto.slice(i, i + 200).map(l => l.id)).order("moved_at", { ascending: false });
    for (const m of (data ?? []) as Array<{ lead_id: string; moved_at: string }>) if (!ultima.has(m.lead_id)) ultima.set(m.lead_id, m.moved_at);
  }

  const resp = Array.from(new Set(leads.map(l => l.assigned_to).filter(Boolean))) as string[];
  const nomes = new Map<string, string>();
  if (resp.length) {
    const { data } = await db.from("user_profiles").select("id,full_name").in("id", resp);
    for (const p of (data ?? []) as Array<{ id: string; full_name: string }>) nomes.set(p.id, (p.full_name ?? "").split(" ").slice(0, 2).join(" "));
  }

  return calcularLeituraCrm({
    titulo: escolhidos.length === todos.length && !alvo.pipelineIds?.length ? "CRM · todas as pipelines" : `CRM · ${escolhidos.map(p => p.name).join(", ")}`,
    dias: alvo.dias, de, ate, deAnt, agora,
    etapas, leads, movs,
    abertos: emAberto.map(l => ({ lead_id: l.id, stage_id: l.stage_id, ultima: ultima.get(l.id) ?? l.created_at })),
    nomes,
  });
}
