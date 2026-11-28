// ─────────────────────────────────────────────────────────────────────────────
// Venda realizada — regras compartilhadas entre a janela do CRM e a API.
//
// Ao entrar numa etapa de venda ganha (is_won), o lead recebe o produto vendido
// e o valor. O produto vem de um catálogo da conta: escolher um existente manda
// o id; digitar um nome novo manda o nome e o servidor cria o produto.
// ─────────────────────────────────────────────────────────────────────────────

export const PRODUCT_NAME_MAX = 80;
export const CLIENT_NAME_MAX = 120;
export const SALE_VALUE_MAX = 1_000_000_000;
export const CONTRACT_MONTHS_MAX = 60;
export const CONTRACT_MONTHS_DEFAULT = 12;

/** Mensal: o valor se repete todo mês. Único: o contrato é pago de uma vez. */
export type SaleBilling = "mensal" | "unico";

export interface CrmProduct {
  id: string;
  name: string;
  created_at?: string;
}

/** O que a janela de venda envia junto com a movimentação. */
export interface SaleInput {
  productId?: string | null;
  productName?: string | null;
  /** Cliente da agência (agency_clients). Nome novo é cadastrado na confirmação. */
  clientId?: string | null;
  clientName?: string | null;
  /** Valor mensal (billing "mensal") ou valor total (billing "unico"). */
  value: number;
  billing?: SaleBilling;
  /** Duração do contrato em meses, só para billing "mensal". */
  months?: number | null;
  /** Lança as receitas pendentes no Financeiro. */
  addToFinance?: boolean;
  /** Primeiro vencimento (AAAA-MM-DD). Padrão: hoje. */
  firstDueDate?: string | null;
}

export interface RevenueInstallment {
  /** Data do vencimento (AAAA-MM-DD); também é a data da receita. */
  dueDate: string;
  amount: number;
  /** 1 de 12, 2 de 12… Para pagamento único: 1 de 1. */
  index: number;
  total: number;
}

/** Espaços repetidos viram um só; pontas são removidas. */
export function normalizeProductName(name: string): string {
  return normalizeName(name, PRODUCT_NAME_MAX);
}

export function normalizeName(name: string, max: number): string {
  return name.replace(/\s+/g, " ").trim().slice(0, max);
}

/** Chave usada para comparar nomes sem diferenciar maiúsculas nem espaços extras. */
export function productKey(name: string): string {
  return normalizeProductName(name).toLocaleLowerCase("pt-BR");
}

export function findProductByName<T extends CrmProduct>(products: T[], name: string): T | undefined {
  const key = productKey(name);
  if (!key) return undefined;
  return products.find((product) => productKey(product.name) === key);
}

/**
 * Converte o que a pessoa digitou no campo de valor para número.
 * Aceita "2000", "2.000", "2.000,50", "2000,5", "R$ 2.000,00" e "2000.50".
 * Devolve null quando não dá para entender o valor.
 */
export function parseBrlInput(raw: string): number | null {
  const cleaned = raw.replace(/R\$|\s/gi, "").trim();
  if (!cleaned) return null;
  if (!/^[\d.,]+$/.test(cleaned)) return null;

  let normalized: string;
  if (cleaned.includes(",")) {
    // Formato brasileiro: ponto separa milhar, vírgula separa centavos.
    if ((cleaned.match(/,/g) ?? []).length > 1) return null;
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else {
    const dots = (cleaned.match(/\./g) ?? []).length;
    // "2.000" e "1.250.000" são milhares; "2000.5" é decimal.
    if (dots > 1 || /\.\d{3}$/.test(cleaned)) normalized = cleaned.replace(/\./g, "");
    else normalized = cleaned;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100) / 100;
}

export function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Hoje no fuso da agência (America/Fortaleza), em AAAA-MM-DD. */
export function todayInFortaleza(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
}

/**
 * Soma meses a uma data AAAA-MM-DD mantendo o dia. Quando o mês não tem esse
 * dia (31 de fevereiro), usa o último dia do mês.
 */
export function addMonthsIso(iso: string, months: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

/** As receitas que a venda gera no Financeiro: uma por mês ou uma só. */
export function buildRevenueSchedule(sale: Pick<SaleInput, "value" | "billing" | "months" | "firstDueDate">, today: string): RevenueInstallment[] {
  const first = sale.firstDueDate && ISO_DATE.test(sale.firstDueDate) ? sale.firstDueDate : today;
  const total = sale.billing === "mensal"
    ? Math.min(Math.max(Math.round(sale.months ?? CONTRACT_MONTHS_DEFAULT), 1), CONTRACT_MONTHS_MAX)
    : 1;
  return Array.from({ length: total }, (_, i) => ({
    dueDate: addMonthsIso(first, i),
    amount: sale.value,
    index: i + 1,
    total,
  }));
}

/** Valida o corpo `sale` recebido pela API. Devolve a venda limpa ou o erro. */
export function validateSaleInput(input: unknown): { sale: SaleInput | null; error: string | null } {
  if (input === undefined || input === null) return { sale: null, error: null };
  if (typeof input !== "object") return { sale: null, error: "Dados da venda inválidos" };

  const raw = input as Record<string, unknown>;
  const value = typeof raw.value === "number" ? raw.value : Number.NaN;
  if (!Number.isFinite(value) || value <= 0) return { sale: null, error: "Informe o valor da venda" };
  if (value > SALE_VALUE_MAX) return { sale: null, error: "Valor da venda acima do limite" };

  const productId = typeof raw.productId === "string" && raw.productId.trim() ? raw.productId.trim() : null;
  const productName = typeof raw.productName === "string" ? normalizeProductName(raw.productName) : "";
  if (!productId && !productName) return { sale: null, error: "Informe o que foi vendido" };

  const clientId = typeof raw.clientId === "string" && raw.clientId.trim() ? raw.clientId.trim() : null;
  const clientName = typeof raw.clientName === "string" ? normalizeName(raw.clientName, CLIENT_NAME_MAX) : "";
  if (!clientId && !clientName) return { sale: null, error: "Informe o cliente" };

  const billing: SaleBilling = raw.billing === "mensal" ? "mensal" : "unico";
  if (raw.billing !== undefined && raw.billing !== "mensal" && raw.billing !== "unico") {
    return { sale: null, error: "Forma de pagamento inválida" };
  }

  let months: number | null = null;
  if (billing === "mensal") {
    months = raw.months === undefined || raw.months === null ? CONTRACT_MONTHS_DEFAULT : Number(raw.months);
    if (!Number.isInteger(months) || months < 1 || months > CONTRACT_MONTHS_MAX) {
      return { sale: null, error: `A duração do contrato deve ser de 1 a ${CONTRACT_MONTHS_MAX} meses` };
    }
  }

  let firstDueDate: string | null = null;
  if (raw.firstDueDate !== undefined && raw.firstDueDate !== null && raw.firstDueDate !== "") {
    if (typeof raw.firstDueDate !== "string" || !ISO_DATE.test(raw.firstDueDate) || Number.isNaN(Date.parse(raw.firstDueDate))) {
      return { sale: null, error: "Data do primeiro vencimento inválida" };
    }
    firstDueDate = raw.firstDueDate;
  }

  return {
    sale: {
      productId,
      productName: productId ? null : productName,
      clientId,
      clientName: clientId ? null : clientName,
      value: Math.round(value * 100) / 100,
      billing,
      months,
      addToFinance: raw.addToFinance === true,
      firstDueDate,
    },
    error: null,
  };
}
