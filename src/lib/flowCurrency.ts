/** Moedas da calculadora de fluxo (clientes de vários países). Formato numérico brasileiro em todas. */
export const FLOW_CURRENCIES = [
  { code: 'BRL', label: 'Real brasileiro' },
  { code: 'USD', label: 'Dólar americano' },
  { code: 'EUR', label: 'Euro' },
  { code: 'GBP', label: 'Libra esterlina' },
  { code: 'CAD', label: 'Dólar canadense' },
  { code: 'AUD', label: 'Dólar australiano' },
  { code: 'CHF', label: 'Franco suíço' },
  { code: 'JPY', label: 'Iene japonês' },
  { code: 'ARS', label: 'Peso argentino' },
  { code: 'CLP', label: 'Peso chileno' },
  { code: 'COP', label: 'Peso colombiano' },
  { code: 'MXN', label: 'Peso mexicano' },
  { code: 'UYU', label: 'Peso uruguaio' },
  { code: 'PYG', label: 'Guarani paraguaio' },
  { code: 'PEN', label: 'Sol peruano' },
] as const;

export type FlowCurrency = (typeof FLOW_CURRENCIES)[number]['code'];
export const DEFAULT_FLOW_CURRENCY: FlowCurrency = 'BRL';

export function isFlowCurrency(value: unknown): value is FlowCurrency {
  return FLOW_CURRENCIES.some((c) => c.code === value);
}

/** Valor com símbolo da moeda, ex.: "R$ 1.000,00", "US$ 1.000,00", "€ 1.000,00". */
export function formatFlowMoney(value: number, currency: FlowCurrency = DEFAULT_FLOW_CURRENCY) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

/** Só o símbolo, para o prefixo dos campos de valor. */
export function flowCurrencySymbol(currency: FlowCurrency = DEFAULT_FLOW_CURRENCY) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency;
}
