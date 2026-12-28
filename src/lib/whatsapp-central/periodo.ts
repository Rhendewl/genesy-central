// Período da Visão geral da Central do WhatsApp. Dias são de Fortaleza (UTC-3,
// sem horário de verão). Puro: usado no navegador (atalhos) e na rota (validação).

export const PERIODO_MAX_DIAS = 366;
/** Acima disto o gráfico agrupa por semana, para não virar uma faixa de barras finas. */
export const SERIE_MAX_DIAS_DIARIA = 62;

export const ATALHOS = [
  { id: "hoje", rotulo: "Hoje" },
  { id: "ontem", rotulo: "Ontem" },
  { id: "7d", rotulo: "Últimos 7 dias" },
  { id: "14d", rotulo: "Últimos 14 dias" },
  { id: "30d", rotulo: "Últimos 30 dias" },
  { id: "90d", rotulo: "Últimos 90 dias" },
  { id: "este_mes", rotulo: "Este mês" },
  { id: "mes_passado", rotulo: "Mês passado" },
  { id: "este_ano", rotulo: "Este ano" },
] as const;
export type AtalhoId = (typeof ATALHOS)[number]["id"];
export const ATALHO_PADRAO: AtalhoId = "7d";

export interface Periodo { de: string; ate: string }

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const MS_DIA = 86_400_000;

/** Data de hoje (AAAA-MM-DD) em Fortaleza. */
export function hojeLocal(agora: Date): string {
  return new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
}

function somarDias(dia: string, n: number): string {
  return new Date(Date.parse(`${dia}T12:00:00Z`) + n * MS_DIA).toISOString().slice(0, 10);
}

export function diasNoPeriodo(p: Periodo): number {
  return Math.round((Date.parse(`${p.ate}T12:00:00Z`) - Date.parse(`${p.de}T12:00:00Z`)) / MS_DIA) + 1;
}

export function periodoDoAtalho(id: AtalhoId, agora: Date): Periodo {
  const hoje = hojeLocal(agora);
  const [ano, mes] = hoje.split("-").map(Number);
  switch (id) {
    case "hoje": return { de: hoje, ate: hoje };
    case "ontem": { const d = somarDias(hoje, -1); return { de: d, ate: d }; }
    case "7d": return { de: somarDias(hoje, -6), ate: hoje };
    case "14d": return { de: somarDias(hoje, -13), ate: hoje };
    case "30d": return { de: somarDias(hoje, -29), ate: hoje };
    case "90d": return { de: somarDias(hoje, -89), ate: hoje };
    case "este_mes": return { de: `${hoje.slice(0, 7)}-01`, ate: hoje };
    case "mes_passado": {
      const inicio = new Date(Date.UTC(mes === 1 ? ano - 1 : ano, mes === 1 ? 11 : mes - 2, 1)).toISOString().slice(0, 10);
      return { de: inicio, ate: somarDias(`${hoje.slice(0, 7)}-01`, -1) };
    }
    case "este_ano": return { de: `${ano}-01-01`, ate: hoje };
  }
}

/**
 * Valida o período pedido. Sem período (ou inválido demais para corrigir), volta
 * para os últimos 7 dias. Datas no futuro param em hoje; de > ate é trocado.
 */
export function lerPeriodo(de: string | null | undefined, ate: string | null | undefined, agora: Date): { periodo: Periodo; erro?: string } {
  if (!de && !ate) return { periodo: periodoDoAtalho(ATALHO_PADRAO, agora) };
  if (!de || !ate || !DIA.test(de) || !DIA.test(ate) || Number.isNaN(Date.parse(de)) || Number.isNaN(Date.parse(ate))) {
    return { periodo: periodoDoAtalho(ATALHO_PADRAO, agora), erro: "Período inválido" };
  }
  const hoje = hojeLocal(agora);
  let [a, b] = de <= ate ? [de, ate] : [ate, de];
  if (b > hoje) b = hoje;
  if (a > hoje) a = hoje;
  if (diasNoPeriodo({ de: a, ate: b }) > PERIODO_MAX_DIAS) return { periodo: { de: somarDias(b, -(PERIODO_MAX_DIAS - 1)), ate: b }, erro: `O período vai até ${PERIODO_MAX_DIAS} dias` };
  return { periodo: { de: a, ate: b } };
}

/** Início (00:00 do primeiro dia) e fim exclusivo (00:00 do dia seguinte ao último), em UTC. */
export function limitesUtc(p: Periodo): { inicio: Date; fim: Date } {
  return { inicio: new Date(`${p.de}T03:00:00.000Z`), fim: new Date(Date.parse(`${p.ate}T03:00:00.000Z`) + MS_DIA) };
}

export interface Balde { dia: string; enviadas: number; responderam: number }

/** Baldes do gráfico: um por dia até 62 dias; acima disso, um por semana (rotulado pelo primeiro dia). */
export function baldesDaSerie(p: Periodo): { baldes: Balde[]; passo: 1 | 7 } {
  const total = diasNoPeriodo(p);
  const passo = total > SERIE_MAX_DIAS_DIARIA ? 7 : 1;
  const baldes = Array.from({ length: Math.ceil(total / passo) }, (_, i) => ({ dia: somarDias(p.de, i * passo), enviadas: 0, responderam: 0 }));
  return { baldes, passo };
}

export function indiceDoBalde(iso: string | null | undefined, p: Periodo, passo: number): number {
  if (!iso) return -1;
  const t = new Date(iso).getTime();
  const { inicio, fim } = limitesUtc(p);
  if (t < inicio.getTime() || t >= fim.getTime()) return -1;
  return Math.floor((t - inicio.getTime()) / (passo * MS_DIA));
}

const curta = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** Rótulo do período: o nome do atalho, ou "01/12 a 15/12" (com ano quando não é o atual). */
export function rotuloDoPeriodo(p: Periodo, agora: Date): string {
  const atalho = ATALHOS.find((a) => {
    const q = periodoDoAtalho(a.id, agora);
    return q.de === p.de && q.ate === p.ate;
  });
  if (atalho) return atalho.rotulo;
  const anoAtual = hojeLocal(agora).slice(0, 4);
  // Se um dos dias for de outro ano, os dois levam o ano (senão "02/12/25 a 09/01" fica ambíguo).
  const comAno = p.de.slice(0, 4) !== anoAtual || p.ate.slice(0, 4) !== anoAtual;
  const fmt = (d: string) => (comAno ? `${curta(d)}/${d.slice(2, 4)}` : curta(d));
  return p.de === p.ate ? fmt(p.de) : `${fmt(p.de)} a ${fmt(p.ate)}`;
}
