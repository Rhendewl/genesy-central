import { STUDIO_TIME_ZONE } from "./instagram-studio";

export type HorarioDePico = { hora: string; rotulo: string; alcance: number | null; melhor: boolean };

/** Faixas do dia em que procuramos o pico de alcance (hora do pico, horário de Fortaleza). */
const FAIXAS: Array<{ rotulo: string; horas: number[]; padrao: number }> = [
  { rotulo: "manhã", horas: [6, 7, 8, 9, 10, 11], padrao: 8 },
  { rotulo: "almoço", horas: [12, 13], padrao: 12 },
  { rotulo: "fim de tarde", horas: [14, 15, 16, 17], padrao: 17 },
  { rotulo: "noite", horas: [18, 19, 20], padrao: 19 },
  { rotulo: "noite tardia", horas: [21, 22, 23], padrao: 22 },
];

const horaDe = (iso: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: STUDIO_TIME_ZONE, hour: "2-digit", hourCycle: "h23" }).format(new Date(iso)));
const dez = (h: number) => `${String((h + 23) % 24).padStart(2, "0")}:50`;

/**
 * Um horário por faixa do dia: 10 minutos antes da hora em que os posts do perfil tiveram mais
 * alcance médio (precisa de 2 posts na hora pra contar). Sem dados suficientes, usa a hora padrão.
 */
export function horariosDePico(media: Array<{ published_at: string; reach: number | null }>, desde = Date.now() - 365 * 864e5): HorarioDePico[] {
  const porHora = new Map<number, { n: number; soma: number }>();
  for (const m of media) {
    const t = new Date(m.published_at).getTime();
    if (!Number.isFinite(t) || t < desde || !m.reach) continue;
    const h = horaDe(m.published_at);
    const atual = porHora.get(h) ?? { n: 0, soma: 0 };
    porHora.set(h, { n: atual.n + 1, soma: atual.soma + m.reach });
  }
  const lista = FAIXAS.map((f) => {
    let melhor: { h: number; media: number } | null = null;
    for (const h of f.horas) {
      const v = porHora.get(h);
      if (!v || v.n < 2) continue;
      const media = v.soma / v.n;
      if (!melhor || media > melhor.media) melhor = { h, media };
    }
    return { hora: dez(melhor?.h ?? f.padrao), rotulo: f.rotulo, alcance: melhor ? Math.round(melhor.media) : null, melhor: false };
  });
  const top = lista.reduce<HorarioDePico | null>((a, b) => (b.alcance !== null && (!a || (a.alcance ?? 0) < b.alcance) ? b : a), null);
  if (top) top.melhor = true;
  return lista;
}
