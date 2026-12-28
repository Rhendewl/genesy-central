// ─────────────────────────────────────────────────────────────────────────────
// Início — cálculos da tela inicial
//
// Funções puras: recebem o que os hooks leram e devolvem o que os cartões
// mostram. Datas sempre como "AAAA-MM-DD" no fuso do CRM (America/Fortaleza).
// ─────────────────────────────────────────────────────────────────────────────

import { crmDate } from "@/lib/crm/operation-analytics";
import type { GideonSinal } from "@/hooks/useGideonSinais";
import type { Lead } from "@/types";
import type { WorkspaceTask, WorkspaceTaskPriority } from "@/types/workspace";

const DIA_MS = 86_400_000;
const paraUtc = (dia: string) => Date.parse(`${dia}T00:00:00Z`);

export const somarDias = (dia: string, dias: number) =>
  new Date(paraUtc(dia) + dias * DIA_MS).toISOString().slice(0, 10);

export const diferencaDias = (de: string, ate: string) => Math.round((paraUtc(ate) - paraUtc(de)) / DIA_MS);

/** Dia em que o lead chegou (o instante real quando existe, senão a data de entrada). */
export const diaDoLead = (lead: Pick<Lead, "received_at" | "entered_at">) =>
  lead.received_at ? crmDate(lead.received_at) : (lead.entered_at ?? "").slice(0, 10);

// ── Leads por dia ────────────────────────────────────────────────────────────

export interface PontoDiario { dia: string; leads: number }

export function leadsPorDia(leads: Array<Pick<Lead, "received_at" | "entered_at">>, hoje: string, dias = 14): PontoDiario[] {
  const contagem = new Map<string, number>();
  for (const lead of leads) {
    const dia = diaDoLead(lead);
    contagem.set(dia, (contagem.get(dia) ?? 0) + 1);
  }
  return Array.from({ length: dias }, (_, i) => {
    const dia = somarDias(hoje, i - dias + 1);
    return { dia, leads: contagem.get(dia) ?? 0 };
  });
}

// ── Funil ────────────────────────────────────────────────────────────────────

/** Quantos passaram de uma etapa para a seguinte, em texto. Sem ninguém na anterior, não há taxa. */
export function taxaDePassagem(de: number, para: number): { texto: string; pct: number } | null {
  if (de <= 0) return null;
  const pct = Math.min(100, (para / de) * 100);
  return { pct, texto: pct > 0 && pct < 1 ? "<1%" : `${Math.round(pct)}%` };
}

// ── Tarefas ──────────────────────────────────────────────────────────────────

/** Prazo vencido há mais que isto sai do foco e vai para "Antigas". */
export const DIAS_EM_FOCO = 7;

const ORDEM: Record<WorkspaceTaskPriority, number> = { urgente: 0, alta: 1, media: 2, baixa: 3 };

export interface TarefasSeparadas { foco: WorkspaceTask[]; antigas: WorkspaceTask[]; depois: WorkspaceTask[] }

/**
 * Em foco: atrasos recentes, hoje e a próxima semana, além de tudo que é urgente.
 * Antigas: vencidas há mais de uma semana. Depois: prazo distante ou sem prazo.
 */
export function separarTarefas(tarefas: WorkspaceTask[], hoje: string): TarefasSeparadas {
  const grupos: TarefasSeparadas = { foco: [], antigas: [], depois: [] };
  for (const tarefa of tarefas) {
    if (tarefa.status === "concluido") continue;
    const faltam = tarefa.due_date ? diferencaDias(hoje, tarefa.due_date) : null;
    if (tarefa.priority === "urgente" || (faltam !== null && Math.abs(faltam) <= DIAS_EM_FOCO)) grupos.foco.push(tarefa);
    else if (faltam !== null && faltam < 0) grupos.antigas.push(tarefa);
    else grupos.depois.push(tarefa);
  }
  const porPrazo = (a: WorkspaceTask, b: WorkspaceTask) =>
    (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || ORDEM[a.priority] - ORDEM[b.priority];
  grupos.foco.sort(porPrazo);
  grupos.depois.sort(porPrazo);
  grupos.antigas.sort((a, b) => ORDEM[a.priority] - ORDEM[b.priority] || (b.due_date ?? "").localeCompare(a.due_date ?? ""));
  return grupos;
}

export type TomPrazo = "atrasado" | "hoje" | "normal";

const SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export const diaCurto = (dia: string) => `${Number(dia.slice(8, 10))} ${MESES[Number(dia.slice(5, 7)) - 1]}`;
export const diaDaSemana = (dia: string) => SEMANA[new Date(paraUtc(dia)).getUTCDay()];

export function rotuloPrazo(dia: string | null, hoje: string): { texto: string; tom: TomPrazo } {
  if (!dia) return { texto: "Sem prazo", tom: "normal" };
  const faltam = diferencaDias(hoje, dia);
  if (faltam === 0) return { texto: "Hoje", tom: "hoje" };
  if (faltam === 1) return { texto: "Amanhã", tom: "normal" };
  if (faltam < 0 && faltam >= -DIAS_EM_FOCO) return { texto: faltam === -1 ? "1 dia de atraso" : `${-faltam} dias de atraso`, tom: "atrasado" };
  if (faltam > 1 && faltam <= DIAS_EM_FOCO) return { texto: `${diaDaSemana(dia)}, ${Number(dia.slice(8, 10))}`, tom: "normal" };
  const ano = dia.slice(0, 4);
  return { texto: ano === hoje.slice(0, 4) ? diaCurto(dia) : `${diaCurto(dia)} ${ano}`, tom: "normal" };
}

/** Link "Abrir: /rota" que o Gideon deixa na descrição das tarefas que cria. */
export const linkDaTarefa = (descricao: string | null) => descricao?.match(/^Abrir: (\/\S*)$/m)?.[1] ?? null;

/** "9 leads sem atendimento em Fulano" → título curto e onde está o problema. */
export function partesDoAlerta(titulo: string): { titulo: string; onde: string | null } {
  const partes = titulo.match(/^(.+?) em (.+)$/);
  return partes ? { titulo: partes[1], onde: partes[2] } : { titulo, onde: null };
}

/** Primeiro alerta vivo que não está representado por uma tarefa aberta e que leva a uma tela. */
export function alertaSemTarefa(sinais: GideonSinal[], tarefasAbertas: Set<string>): GideonSinal | null {
  return sinais.find(s => !!s.action_url?.startsWith("/") && !(s.tarefa?.id && tarefasAbertas.has(s.tarefa.id))) ?? null;
}

/** Tira os valores em reais de um texto livre quando os valores estão ocultos. */
export const ocultarReais = (texto: string, mascara: string) =>
  texto.replace(/R\$\s?\d[\d.,]*(\s?(mil|mi|milhões|bi)\b)?/gi, `R$ ${mascara}`);

// ── Anúncios ─────────────────────────────────────────────────────────────────

export interface LinhaMetrica { date: string; spend: number | string; leads: number; platform_account_id: string | null }
export interface ContaCpl { id: string; nome: string; gasto: number; leads: number; cpl: number; noAr: boolean; caro: boolean }

/**
 * As contas que mais investiram no período, da mais cara para a mais barata por lead.
 * "No ar" é ter gasto ontem ou hoje: uma campanha pode seguir ativa na Meta sem veicular.
 * `leads` já inclui as conversas iniciadas (ver extractLeads); não somar de novo.
 */
export function cplPorConta(
  linhas: LinhaMetrica[],
  contas: Array<{ id: string; account_name: string }>,
  hoje: string,
  limite = 4,
): ContaCpl[] {
  const ontem = somarDias(hoje, -1);
  const noAr = new Set(linhas.filter(l => l.date >= ontem && Number(l.spend) > 0).map(l => l.platform_account_id));
  const soma = new Map<string, { gasto: number; leads: number }>();
  for (const linha of linhas) {
    if (!linha.platform_account_id) continue;
    const atual = soma.get(linha.platform_account_id) ?? { gasto: 0, leads: 0 };
    atual.gasto += Number(linha.spend) || 0;
    atual.leads += linha.leads || 0;
    soma.set(linha.platform_account_id, atual);
  }
  const totais = Array.from(soma.values()).reduce((t, s) => ({ gasto: t.gasto + s.gasto, leads: t.leads + s.leads }), { gasto: 0, leads: 0 });
  const media = totais.leads ? totais.gasto / totais.leads : 0;
  return contas
    .flatMap(conta => {
      const s = soma.get(conta.id);
      if (!s || s.leads === 0 || s.gasto === 0) return [];
      const cpl = s.gasto / s.leads;
      return [{ id: conta.id, nome: conta.account_name, gasto: s.gasto, leads: s.leads, cpl, noAr: noAr.has(conta.id), caro: cpl >= media * 2 }];
    })
    .sort((a, b) => b.gasto - a.gasto)
    .slice(0, limite)
    .sort((a, b) => b.cpl - a.cpl);
}

/** Meta de receita fixa que vale no mês: a do próprio mês ou a última definida antes dele. */
export function metaVigente(metas: Array<{ year: number; month: number; mrr_goal: number | string }>, hoje: string): number | null {
  const mes = Number(hoje.slice(0, 4)) * 12 + Number(hoje.slice(5, 7));
  const validas = metas
    .filter(m => Number(m.mrr_goal) > 0 && m.year * 12 + m.month <= mes)
    .sort((a, b) => b.year * 12 + b.month - (a.year * 12 + a.month));
  return validas[0] ? Number(validas[0].mrr_goal) : null;
}

// ── Início de quem não é administrador ───────────────────────────────────────

type EtapaSimples = { id: string; name: string; order_index: number; is_active: boolean; is_won: boolean; is_lost: boolean };
type LeadSimples = { stage_id: string | null; received_at?: string | null; created_at: string };

const abertas = <E extends EtapaSimples>(etapas: E[]) => etapas.filter(e => e.is_active && !e.is_won && !e.is_lost).sort((a, b) => a.order_index - b.order_index);
const chegada = (l: LeadSimples) => Date.parse(l.received_at ?? l.created_at);

/** Leads parados na primeira etapa do funil, o que espera há mais tempo primeiro. */
export function leadsParaAtender<L extends LeadSimples>(leads: L[], etapas: EtapaSimples[]): L[] {
  const primeira = abertas(etapas)[0]?.id;
  return primeira ? leads.filter(l => l.stage_id === primeira).sort((a, b) => chegada(a) - chegada(b)) : [];
}

/** Total por etapa aberta, na ordem do funil, sem as etapas vazias. */
export function leadsPorEtapa(leads: LeadSimples[], etapas: EtapaSimples[]) {
  return abertas(etapas).map(e => ({ id: e.id, nome: e.name, total: leads.filter(l => l.stage_id === e.id).length })).filter(e => e.total > 0).slice(0, 5);
}

export function esperaDoLead(lead: LeadSimples, agora = Date.now()) {
  const minutos = Math.max(0, Math.floor((agora - chegada(lead)) / 60_000));
  if (minutos < 60) return minutos < 1 ? "agora" : `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  const dias = Math.floor(horas / 24);
  return `há ${dias} ${dias === 1 ? "dia" : "dias"}`;
}
