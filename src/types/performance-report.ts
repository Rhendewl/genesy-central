import type { TrafficReportData } from "./traffic-report";

/** Cliente: só o essencial (custos e retorno). Genesy: tudo, com a parte estratégica. */
export type VersaoRelatorio = "cliente" | "genesy";

export type MarcoFunil = "leads" | "contatados" | "qualificados" | "reuniao_agendada" | "reuniao_realizada" | "reservas" | "vendas";

export interface PassoFunil { chave: string; rotulo: string; total: number }

export interface PipelineRelatorio { id: string; nome: string; leads: number; semContato: number; reunioes: number; reservas: number; vendas: number }

export interface CrmRelatorio {
  leads: number;
  vendas: number;
  valorVendido: number;
  vendasSemValor: number;
  /** Leads que estão hoje numa etapa de reserva (ainda não venderam). */
  reservas: number;
  /** Leads que seguem na etapa de entrada. */
  semContato: number;
  marcos: PassoFunil[];
  /** Etapas reais, quando as pipelines têm o mesmo desenho; senão, os marcos. */
  funil: PassoFunil[];
  etapas: Array<{ nome: string; total: number; inicial: boolean }>;
  pipelines: PipelineRelatorio[];
}

export interface CriativoRelatorio { nome: string; investimento: number; leads: number; ctr: number | null; reunioes: number | null; reservas: number | null; vendas: number | null }

export interface EstrategiaRelatorio {
  criativos: CriativoRelatorio[];
  dias: Array<{ data: string; investimento: number; leads: number }>;
  idades: Array<{ faixa: string; investimento: number; leads: number }>;
}

/** Vendas do período: do CRM ou digitadas por quem gera, quando o CRM está desatualizado. */
export interface RetornoRelatorio {
  vendas: number;
  /** Valor geral de vendas. Zero = não informado: sem comissão nem ROAS. */
  vgv: number;
  comissaoPct: number;
  comissao: number;
  /** Comissão dividida pelo investimento, a mesma regra do módulo VGV. */
  roas: number;
  roasVgv: number;
  origem: "crm" | "informado";
}

export interface PerformanceReportData {
  versao: VersaoRelatorio;
  trafego: TrafficReportData;
  crm: CrmRelatorio | null;
  retorno: RetornoRelatorio | null;
  estrategia: EstrategiaRelatorio | null;
}

export interface PipelineOpcao { id: string; nome: string; leads: number; vendas: number; valorVendido: number }
