const fixo = (min: number, max: number) => (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max });
export const n0 = fixo(0, 0);
export const n1 = fixo(1, 1);
export const n2 = fixo(2, 2);
export const mil = (v: number | null | undefined) => (v == null ? "—" : v >= 10_000 ? `${fixo(0, 1)(v / 1000)} mil` : n0(v));
export const plural = (n: number, um: string, varios: string) => `${n0(n)} ${n === 1 ? um : varios}`;

const FUSO = { timeZone: "America/Fortaleza" } as const;
const dia = (d: Date) => d.toLocaleDateString("en-CA", FUSO);
export const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { ...FUSO, hour: "2-digit", minute: "2-digit" }).replace(/^0(\d)/, "$1").replace(":", "h");
/** "hoje", "ontem", "há 4 dias" ou "12 de dez." */
export function quando(iso: string, agora = new Date()): string {
  const d = new Date(iso), dias = Math.round((Date.parse(dia(agora)) - Date.parse(dia(d))) / 86_400_000);
  if (dias === 0) return "hoje";
  if (dias === -1) return "amanhã";
  if (dias === 1) return "ontem";
  return dias > 1 && dias < 7 ? `há ${dias} dias` : d.toLocaleDateString("pt-BR", { ...FUSO, day: "numeric", month: "short" });
}
