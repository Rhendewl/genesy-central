// ─────────────────────────────────────────────────────────────────────────────
// Relatório que cruza tráfego pago e CRM: contas puras, sem banco.
// Uma campanha pode alimentar várias pipelines (ex.: três corretores da mesma
// imobiliária). O lead é contado uma vez, mesmo quando tem cópia em outra pipeline.
// ─────────────────────────────────────────────────────────────────────────────

import type { CriativoRelatorio, CrmRelatorio, EstrategiaRelatorio, MarcoFunil, PassoFunil, PerformanceReportData, RetornoRelatorio } from "@/types/performance-report";

export interface EtapaRel { id: string; pipeline_id: string; name: string; order_index: number; is_won: boolean | null; is_lost: boolean | null; metric_type?: string | null; stage_kind?: string | null }
export interface LeadRel { id: string; canonical_lead_id: string | null; pipeline_id: string; stage_id: string | null; ad_name: string | null; deal_value: number | string | null }
export interface MovRel { lead_id: string; stage_id: string | null }

export const chaveTexto = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
/** Nome de campanha comparável: links às vezes chegam com "+" no lugar do espaço. */
export const chaveCampanha = (v: unknown) => {
  const bruto = String(v ?? "");
  return chaveTexto(!bruto.includes(" ") && bruto.includes("+") ? bruto.replace(/\+/g, " ") : bruto);
};

const FORA_DO_FUNIL = /no.?show|nao compareceu|perdid|declin|desist|desqualific|numero errado|descart|futuro|arquivad/;
const ganha = (e: EtapaRel) => Boolean(e.is_won) || e.metric_type === "sale";
/** Etapas que representam avanço. Perda, espera e no-show ficam na ordem do quadro, mas não são um passo a mais. */
export function etapaDeAvanco(e: EtapaRel) {
  if (ganha(e)) return true;
  if (e.is_lost || e.metric_type === "lost" || e.stage_kind === "espera" || e.stage_kind === "encerrada") return false;
  return !FORA_DO_FUNIL.test(chaveTexto(e.name));
}

const ROTULOS: Record<MarcoFunil, string> = {
  leads: "Leads no CRM", contatados: "Contatados", qualificados: "Qualificados", reuniao_agendada: "Reunião agendada",
  reuniao_realizada: "Reunião realizada", reservas: "Reserva", vendas: "Venda",
};
const ORDEM: MarcoFunil[] = ["leads", "contatados", "qualificados", "reuniao_agendada", "reuniao_realizada", "reservas", "vendas"];

function marcoDaEtapa(e: EtapaRel): MarcoFunil | null {
  if (ganha(e)) return "vendas";
  const n = chaveTexto(e.name);
  if (/reserv/.test(n)) return "reservas";
  if (e.metric_type === "meeting_held" || /(reuniao|visita).*(realizad|feita)/.test(n)) return "reuniao_realizada";
  if (e.metric_type === "meeting_scheduled" || /(reuniao|visita).*(agendad|marcad)/.test(n)) return "reuniao_agendada";
  if (e.metric_type === "qualified_lead" || /qualific/.test(n)) return "qualificados";
  return null;
}

interface PipelineMontada { avanco: EtapaRel[]; porId: Map<string, EtapaRel>; inicial: EtapaRel | null; marcos: Partial<Record<MarcoFunil, number>> }

function montarPipeline(etapas: EtapaRel[]): PipelineMontada {
  const avanco = etapas.filter(etapaDeAvanco).sort((a, b) => a.order_index - b.order_index);
  const marcos: PipelineMontada["marcos"] = {};
  avanco.forEach((e, i) => {
    const m = i === 0 && !ganha(e) ? null : marcoDaEtapa(e);
    if (m && marcos[m] === undefined) marcos[m] = i;
  });
  if (avanco.length > 1) marcos.contatados = 1;
  return { avanco, porId: new Map(etapas.map(e => [e.id, e])), inicial: avanco[0] ?? null, marcos };
}

/** Uma linha por pessoa: entre as cópias, fica a que mais avançou. */
export function semCopias<T extends LeadRel>(leads: T[], nivel: (l: T) => number): T[] {
  const unicos = new Map<string, T>();
  for (const l of leads) {
    const k = l.canonical_lead_id || l.id;
    const atual = unicos.get(k);
    if (!atual || nivel(l) > nivel(atual)) unicos.set(k, l);
  }
  return Array.from(unicos.values());
}

export interface ResultadoLead { ad_name: string | null; reuniao: boolean; reserva: boolean; venda: boolean }

export function montarCrm(p: { pipelines: Array<{ id: string; nome: string }>; etapas: EtapaRel[]; leads: LeadRel[]; movs: MovRel[] }): { crm: CrmRelatorio; porLead: ResultadoLead[] } {
  const pipes = new Map(p.pipelines.map(x => [x.id, montarPipeline(p.etapas.filter(e => e.pipeline_id === x.id))]));
  const historico = new Map<string, string[]>();
  for (const m of p.movs) if (m.stage_id) historico.set(m.lead_id, [...(historico.get(m.lead_id) ?? []), m.stage_id]);

  // Até onde o lead chegou, como posição entre as etapas de avanço da pipeline dele.
  const etapaAtual = (l: LeadRel) => (l.stage_id ? pipes.get(l.pipeline_id)?.porId.get(l.stage_id) : undefined);
  const vendeu = (l: LeadRel) => { const e = etapaAtual(l); return Boolean(e && ganha(e)); };
  const niveis = new Map<string, number>();
  const nivel = (l: LeadRel) => {
    const guardado = niveis.get(l.id);
    if (guardado !== undefined) return guardado;
    const pipe = pipes.get(l.pipeline_id);
    let max = 0;
    for (const id of [l.stage_id, ...(historico.get(l.id) ?? [])]) {
      const i = pipe?.avanco.findIndex(e => e.id === id) ?? -1;
      // Venda desfeita (movida por engano) não conta como venda.
      if (i > max && (!ganha(pipe!.avanco[i]) || vendeu(l))) max = i;
    }
    niveis.set(l.id, max);
    return max;
  };

  const validos = p.leads.filter(l => pipes.has(l.pipeline_id));
  const leads = semCopias(validos, l => nivel(l) + (vendeu(l) ? 1000 : 0));
  const chegou = (l: LeadRel, m: MarcoFunil) => {
    if (m === "leads") return true;
    if (m === "vendas") return vendeu(l);
    const marcos = pipes.get(l.pipeline_id)!.marcos;
    return ORDEM.slice(ORDEM.indexOf(m)).some(x => marcos[x] !== undefined && nivel(l) >= marcos[x]!);
  };
  const reservaAberta = (l: LeadRel) => { const e = etapaAtual(l); return Boolean(e && !ganha(e) && marcoDaEtapa(e) === "reservas"); };
  const naEntrada = (l: LeadRel) => { const pipe = pipes.get(l.pipeline_id)!; return nivel(l) === 0 && (!l.stage_id || l.stage_id === pipe.inicial?.id); };

  const existe = (m: MarcoFunil) => m === "leads" || Array.from(pipes.values()).some(x => x.marcos[m] !== undefined);
  const marcos: PassoFunil[] = ORDEM.filter(existe).map(m => ({ chave: m, rotulo: ROTULOS[m], total: leads.filter(l => chegou(l, m)).length }));

  // Etapas reais só quando todas as pipelines têm o mesmo desenho.
  const desenho = (x: PipelineMontada) => x.avanco.map(e => chaveTexto(e.name)).join("|");
  const montadas = Array.from(pipes.values());
  const iguais = montadas.length > 0 && montadas.every(x => desenho(x) === desenho(montadas[0]));
  const base = montadas[0]?.avanco ?? [];
  const funil: PassoFunil[] = iguais && base.length >= 3 && base.length <= 9
    ? base.map((e, i) => ({ chave: e.id, rotulo: e.name, total: leads.filter(l => (ganha(e) ? vendeu(l) : nivel(l) >= i)).length }))
    : marcos;

  // Onde estão hoje, somando etapas de mesmo nome.
  const etapas = new Map<string, { nome: string; total: number; inicial: boolean; ordem: number }>();
  for (const l of leads) {
    const e = etapaAtual(l);
    const k = e ? chaveTexto(e.name) : "sem etapa";
    const v = etapas.get(k) ?? { nome: e?.name ?? "Sem etapa", total: 0, inicial: Boolean(e && pipes.get(l.pipeline_id)!.avanco.indexOf(e) >= 0 && pipes.get(l.pipeline_id)!.avanco.indexOf(e) <= 1), ordem: e?.order_index ?? 999 };
    v.total++;
    etapas.set(k, v);
  }

  const vendidos = leads.filter(vendeu);
  const valor = (l: LeadRel) => Number(l.deal_value) || 0;
  const conta = (ls: LeadRel[]) => ({
    leads: ls.length, semContato: ls.filter(naEntrada).length, reunioes: ls.filter(l => chegou(l, "reuniao_agendada")).length,
    reservas: ls.filter(reservaAberta).length, vendas: ls.filter(vendeu).length,
  });
  const total = conta(leads);
  return {
    crm: {
      leads: total.leads, vendas: total.vendas, reservas: total.reservas, semContato: total.semContato,
      valorVendido: vendidos.reduce((s, l) => s + valor(l), 0),
      vendasSemValor: vendidos.filter(l => valor(l) <= 0).length,
      marcos, funil,
      etapas: Array.from(etapas.values()).sort((a, b) => a.ordem - b.ordem).map(({ nome, total: t, inicial }) => ({ nome, total: t, inicial })),
      pipelines: p.pipelines.map(x => ({ id: x.id, nome: x.nome, ...conta(leads.filter(l => l.pipeline_id === x.id)) })).sort((a, b) => b.leads - a.leads),
    },
    porLead: leads.map(l => ({ ad_name: l.ad_name, reuniao: chegou(l, "reuniao_agendada"), reserva: reservaAberta(l), venda: vendeu(l) })),
  };
}

export const COMISSAO_PADRAO = 5;

/** O que foi digitado substitui o CRM. Sem venda nenhuma, não há retorno a mostrar. */
export function montarRetorno(p: { investimento: number; crm: Pick<CrmRelatorio, "vendas" | "valorVendido" | "vendasSemValor"> | null; informado: { vendas: number; vgv: number } | null; comissaoPct: number }): RetornoRelatorio | null {
  const vendas = p.informado?.vendas ?? p.crm?.vendas ?? 0;
  if (vendas <= 0) return null;
  // Valor do CRM só vale quando cobre exatamente as vendas do relatório.
  const vgvCrm = p.crm && p.crm.vendas === vendas && !p.crm.vendasSemValor ? p.crm.valorVendido : 0;
  const vgv = p.informado?.vgv || vgvCrm;
  const comissao = (vgv * p.comissaoPct) / 100;
  const por = (v: number) => (p.investimento > 0 ? v / p.investimento : 0);
  return { vendas, vgv, comissaoPct: p.comissaoPct, comissao, roas: por(comissao), roasVgv: por(vgv), origem: p.informado ? "informado" : "crm" };
}

export interface MetricaCriativoRel { nome: string; spend: number; leads: number; impressions: number; link_clicks: number }

/** Junta anúncios de mesmo nome e cruza com o que aconteceu no CRM (o lead guarda o nome do anúncio). */
export function montarCriativos(metricas: MetricaCriativoRel[], porLead: ResultadoLead[] | null): CriativoRelatorio[] {
  const g = new Map<string, MetricaCriativoRel>();
  for (const m of metricas) {
    const k = chaveTexto(m.nome);
    const v = g.get(k) ?? { nome: m.nome, spend: 0, leads: 0, impressions: 0, link_clicks: 0 };
    v.spend += m.spend; v.leads += m.leads; v.impressions += m.impressions; v.link_clicks += m.link_clicks;
    g.set(k, v);
  }
  return Array.from(g.entries()).filter(([, v]) => v.spend > 0).map(([k, v]) => {
    const daqui = porLead?.filter(l => chaveTexto(l.ad_name) === k) ?? null;
    return {
      nome: v.nome, investimento: v.spend, leads: v.leads, ctr: v.impressions ? (v.link_clicks / v.impressions) * 100 : null,
      reunioes: daqui ? daqui.filter(l => l.reuniao).length : null, reservas: daqui ? daqui.filter(l => l.reserva).length : null, vendas: daqui ? daqui.filter(l => l.venda).length : null,
    };
  }).sort((a, b) => cpl(a) - cpl(b) || b.investimento - a.investimento);
}
const cpl = (x: { investimento: number; leads: number }) => (x.leads ? x.investimento / x.leads : Number.MAX_SAFE_INTEGER);

/** Barras por dia; períodos longos viram semanas para o gráfico continuar legível. */
export function agruparDias(dias: EstrategiaRelatorio["dias"]): { porSemana: boolean; barras: Array<{ rotulo: string; leads: number }> } {
  const ordenados = [...dias].sort((a, b) => a.data.localeCompare(b.data));
  const curto = (iso: string) => iso.slice(5).split("-").reverse().join("/");
  if (!ordenados.length) return { porSemana: false, barras: [] };
  const inicio = Date.parse(`${ordenados[0].data}T12:00:00Z`);
  const posicao = (iso: string) => Math.round((Date.parse(`${iso}T12:00:00Z`) - inicio) / 86_400_000);
  const totalDias = posicao(ordenados[ordenados.length - 1].data) + 1;
  const tamanho = totalDias <= 31 ? 1 : totalDias <= 186 ? 7 : 28;
  const barras = Array.from({ length: Math.ceil(totalDias / tamanho) }, (_, i) => ({ rotulo: curto(new Date(inicio + i * tamanho * 86_400_000).toISOString().slice(0, 10)), leads: 0 }));
  for (const d of ordenados) barras[Math.floor(posicao(d.data) / tamanho)].leads += d.leads;
  return { porSemana: tamanho > 1, barras };
}

const n = (v: number, um: string, varios: string) => `${v.toLocaleString("pt-BR")} ${v === 1 ? um : varios}`;

/** Ações sugeridas a partir dos números. Só na versão Genesy. */
export function proximosPassos(d: PerformanceReportData): Array<{ forte: string; resto: string }> {
  const passos: Array<{ forte: string; resto: string }> = [];
  const { crm, estrategia, trafego } = d;
  if (crm) {
    if (crm.semContato) passos.push({ forte: `Falar com ${n(crm.semContato, "lead que ainda está", "leads que ainda estão")} na etapa de entrada`, resto: "." });
    const segunda = crm.etapas.filter(e => e.inicial).slice(1).sort((a, b) => b.total - a.total)[0];
    if (segunda && segunda.total >= crm.leads * 0.3) passos.push({ forte: `Retomar ${n(segunda.total, "lead que segue", "leads que seguem")} em ${segunda.nome}`, resto: "." });
    const agendada = crm.marcos.find(m => m.chave === "reuniao_agendada")?.total ?? 0;
    const realizada = crm.marcos.find(m => m.chave === "reuniao_realizada")?.total;
    if (realizada !== undefined && agendada > realizada) passos.push({ forte: "Confirmar as reuniões", resto: `: de ${n(agendada, "agendada", "agendadas")}, ${n(realizada, "foi realizada", "foram realizadas")} até agora.` });
    if (crm.reservas) passos.push({ forte: `Acompanhar ${n(crm.reservas, "reserva em aberto", "reservas em aberto")}`, resto: " até a assinatura." });
    const foraDoCrm = (d.retorno?.vendas ?? 0) - crm.vendas;
    if (foraDoCrm > 0) passos.push({ forte: `Lançar no CRM ${n(foraDoCrm, "venda que ainda não está lá", "vendas que ainda não estão lá")}`, resto: ", para identificar o lead e o criativo de origem." });
    if (crm.vendasSemValor) passos.push({ forte: "Preencher o valor da venda no CRM", resto: `: ${n(crm.vendasSemValor, "venda está", "vendas estão")} sem valor e o retorno não pode ser calculado.` });
  }
  const bons = estrategia?.criativos.filter(c => c.leads >= 3) ?? [];
  if (bons.length > 1 && trafego.metrics.cpl > 0 && cpl(bons[0]) < trafego.metrics.cpl * 0.9) passos.push({ forte: `Testar variações de "${bons[0].nome}"`, resto: ", o criativo com o lead mais barato do período." });
  return passos.slice(0, 6);
}

export function periodoPorExtenso(since: string, until: string) {
  const M = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const [ya, ma, da] = since.split("-").map(Number), [yb, mb, db] = until.split("-").map(Number);
  if (since === until) return `${da} de ${M[ma - 1]} de ${ya}`;
  if (ya === yb && ma === mb) return `${da} a ${db} de ${M[ma - 1]} de ${ya}`;
  return `${da} de ${M[ma - 1]}${ya === yb ? "" : ` de ${ya}`} a ${db} de ${M[mb - 1]} de ${yb}`;
}

export function performanceReportFilename(cliente: string, versao: string, since: string, until: string) {
  const c = chaveTexto(cliente).replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "cliente";
  return `relatorio-resultados-${c}-${versao}-${since}-a-${until}.pdf`;
}
