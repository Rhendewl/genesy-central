/** Moedas da calculadora de fluxo (clientes de vários países). Formato numérico brasileiro em todas. */
export const FLOW_CURRENCIES = [
  { code: 'BRL', flag: 'BR', label: 'Real brasileiro', countries: 'Brasil' },
  { code: 'USD', flag: 'US', label: 'Dólar americano', countries: 'Estados Unidos, EUA, Equador, Panamá, El Salvador' },
  { code: 'EUR', flag: 'EU', label: 'Euro', countries: 'Portugal, Espanha, França, Itália, Alemanha, Irlanda, Holanda, Bélgica, Áustria, Grécia, Luxemburgo, Finlândia, União Europeia' },
  { code: 'GBP', flag: 'GB', label: 'Libra esterlina', countries: 'Reino Unido, Inglaterra, Escócia' },
  { code: 'CAD', flag: 'CA', label: 'Dólar canadense', countries: 'Canadá' },
  { code: 'AUD', flag: 'AU', label: 'Dólar australiano', countries: 'Austrália' },
  { code: 'CHF', flag: 'CH', label: 'Franco suíço', countries: 'Suíça' },
  { code: 'JPY', flag: 'JP', label: 'Iene japonês', countries: 'Japão' },
  { code: 'CNY', flag: 'CN', label: 'Yuan chinês', countries: 'China' },
  { code: 'AED', flag: 'AE', label: 'Dirham', countries: 'Emirados Árabes Unidos, Dubai' },
  { code: 'ARS', flag: 'AR', label: 'Peso argentino', countries: 'Argentina' },
  { code: 'CLP', flag: 'CL', label: 'Peso chileno', countries: 'Chile' },
  { code: 'COP', flag: 'CO', label: 'Peso colombiano', countries: 'Colômbia' },
  { code: 'MXN', flag: 'MX', label: 'Peso mexicano', countries: 'México' },
  { code: 'UYU', flag: 'UY', label: 'Peso uruguaio', countries: 'Uruguai' },
  { code: 'PYG', flag: 'PY', label: 'Guarani', countries: 'Paraguai' },
  { code: 'PEN', flag: 'PE', label: 'Sol peruano', countries: 'Peru' },
  { code: 'BOB', flag: 'BO', label: 'Boliviano', countries: 'Bolívia' },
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
