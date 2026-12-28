// Central do WhatsApp — agenda de reuniões da IA. Regras puras (sem banco nem
// Google): configuração, cálculo dos horários livres e o texto que a IA lê.

const FUSO = "America/Fortaleza"; // UTC-3 o ano inteiro
const DESLOCAMENTO = "-03:00";

/** Por dia da semana (0 = domingo): [hora de início, hora de fim] ou null. */
export type WaHorarios = Record<string, [number, number] | null>;

export interface WaAgendaConfig {
  ativa: boolean;
  reuniao_minutos: number;
  antecedencia_horas: number;
  horarios: WaHorarios;
  titulo: string;
  endereco_presencial: string;
  stage_reuniao_id: string | null;
}

export const WA_AGENDA_PADRAO: WaAgendaConfig = {
  ativa: false,
  reuniao_minutos: 60,
  antecedencia_horas: 24,
  horarios: { "0": null, "1": [9, 19], "2": [9, 19], "3": [9, 19], "4": [9, 19], "5": [9, 19], "6": [9, 13] },
  titulo: "Reunião Genesy",
  endereco_presencial: "",
  stage_reuniao_id: null,
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const inteiro = (v: unknown, min: number, max: number, padrao: number) => {
  const n = Math.round(Number(v));
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? padrao : Math.min(max, Math.max(min, n));
};

export function normalizarAgendaConfig(v: unknown): WaAgendaConfig {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const h = (o.horarios && typeof o.horarios === "object" ? o.horarios : WA_AGENDA_PADRAO.horarios) as Record<string, unknown>;
  const horarios: WaHorarios = {};
  for (let d = 0; d < 7; d++) {
    const par = h[String(d)];
    if (Array.isArray(par) && par.length === 2) {
      const ini = inteiro(par[0], 0, 23, 9);
      const fim = inteiro(par[1], 1, 24, 18);
      horarios[String(d)] = fim > ini ? [ini, fim] : null;
    } else horarios[String(d)] = null;
  }
  return {
    ativa: o.ativa === true,
    reuniao_minutos: inteiro(o.reuniao_minutos, 15, 240, 60),
    antecedencia_horas: inteiro(o.antecedencia_horas, 0, 336, 24),
    horarios,
    titulo: String(o.titulo ?? WA_AGENDA_PADRAO.titulo).trim().slice(0, 120) || WA_AGENDA_PADRAO.titulo,
    endereco_presencial: String(o.endereco_presencial ?? "").trim().slice(0, 300),
    stage_reuniao_id: typeof o.stage_reuniao_id === "string" && UUID_RE.test(o.stage_reuniao_id) ? o.stage_reuniao_id : null,
  };
}

export interface Ocupado { inicio: Date; fim: Date }
export interface Horario { inicio: Date; fim: Date; /** "2026-12-10T10:00": é assim que a IA devolve o horário escolhido. */ chave: string }

const diaLocal = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: FUSO });
const semanaLocal = (dia: string) => new Date(`${dia}T12:00:00${DESLOCAMENTO}`).getUTCDay();
const doisDigitos = (n: number) => String(n).padStart(2, "0");

/**
 * Horários em que cabe uma reunião: dentro da janela de cada dia, depois da
 * antecedência mínima e sem encostar em nada ocupado. Começam sempre em hora cheia
 * (ou meia hora, para reuniões de 30 min ou menos).
 */
export function horariosLivres(config: WaAgendaConfig, agora: Date, ocupados: Ocupado[], dias = 10): Horario[] {
  const passo = config.reuniao_minutos <= 30 ? 30 : 60;
  const duracao = config.reuniao_minutos * 60_000;
  // "Antecedência de 1 dia" também quer dizer: nunca no mesmo dia.
  const minimo = agora.getTime() + config.antecedencia_horas * 3_600_000;
  const hoje = diaLocal(agora);
  const livres: Horario[] = [];
  for (let i = 0; i <= dias; i++) {
    const dia = diaLocal(new Date(agora.getTime() + i * 86_400_000));
    if (config.antecedencia_horas >= 24 && dia === hoje) continue;
    const janela = config.horarios[String(semanaLocal(dia))];
    if (!janela) continue;
    for (let minuto = janela[0] * 60; minuto + config.reuniao_minutos <= janela[1] * 60; minuto += passo) {
      const hhmm = `${doisDigitos(Math.floor(minuto / 60))}:${doisDigitos(minuto % 60)}`;
      const inicio = new Date(`${dia}T${hhmm}:00${DESLOCAMENTO}`);
      const fim = new Date(inicio.getTime() + duracao);
      if (inicio.getTime() < minimo) continue;
      if (ocupados.some((o) => o.inicio.getTime() < fim.getTime() && o.fim.getTime() > inicio.getTime())) continue;
      livres.push({ inicio, fim, chave: `${dia}T${hhmm}` });
    }
  }
  return livres;
}

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "quarta 10/12: 09:00, 10:00, 14:00" por dia, para a IA oferecer. */
export function horariosEmTexto(livres: Horario[], maxDias = 6, maxPorDia = 8): string {
  const porDia = new Map<string, string[]>();
  for (const h of livres) {
    const [dia, hora] = h.chave.split("T");
    porDia.set(dia, [...(porDia.get(dia) ?? []), hora]);
  }
  return Array.from(porDia.entries())
    .slice(0, maxDias)
    .map(([dia, horas]) => `- ${SEMANA[semanaLocal(dia)]} ${dia.slice(8, 10)}/${dia.slice(5, 7)} (${dia}): ${horas.slice(0, maxPorDia).join(", ")}`)
    .join("\n");
}

export function quandoLegivel(inicio: Date): string {
  const dia = diaLocal(inicio);
  const hora = inicio.toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
  return `${SEMANA[semanaLocal(dia)]}, ${dia.slice(8, 10)}/${dia.slice(5, 7)}, às ${hora}`;
}

/** O horário que a IA devolveu ("2026-12-10T10:00") vira a mesma chave dos horários livres. */
export function chaveDoHorario(v: unknown): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(String(v ?? ""));
  return m ? `${m[1]}T${m[2]}:${m[3]}` : null;
}

export interface ContextoDeReuniao {
  /** Quem atende a reunião, como a IA deve dizer. */
  com: string;
  minutos: number;
  endereco: string;
  horarios: string;
  /** Já há reunião marcada com este contato. */
  marcada: string | null;
  /** Quando a agenda é de um produto (ex.: uma consultoria): o nome dele. */
  produto?: string | null;
}

/** O trecho das instruções sobre reunião. Muda a cada conversa (os horários mudam). */
export function instrucoesDeReuniao(r: ContextoDeReuniao): string {
  if (r.marcada) return `## Reunião\nJá existe reunião marcada com este lead: ${r.marcada}. Não marque outra. Se ele pedir para mudar ou cancelar, diga que a equipe vai ajustar e use a decisão "encaminhar".`;
  if (!r.horarios) return `## Reunião\nNão há horário livre na agenda nos próximos dias. Se o lead ${r.produto ? "aceitar" : "estiver qualificado"}, diga que a equipe vai combinar o horário e use a decisão "qualificado" sem preencher "reuniao".`;
  return [
    "## Reunião",
    r.produto
      ? `Quando o lead aceitar ${r.produto}, marque você mesma a chamada de ${r.minutos} minutos${r.com ? ` com ${r.com}` : ""}.`
      : `Quando o lead estiver qualificado, convide para uma reunião de ${r.minutos} minutos${r.com ? ` com ${r.com}` : ""} e marque você mesma. Isto substitui a orientação de avisar que alguém do time vai falar com ele para marcar: com a agenda ligada, quem marca é você.`,
    "- Ofereça 2 ou 3 horários da lista abaixo, em dias diferentes quando der. Nunca ofereça horário fora da lista.",
    `- O padrão é por Google Meet.${r.endereco ? ` Se fizer sentido ser presencial, o endereço é: ${r.endereco}.` : ""}`,
    "- Peça o e-mail para mandar o convite. Se ele não quiser passar, marque assim mesmo.",
    '- Quando o lead escolher um horário da lista, preencha "reuniao" com o início (no formato AAAA-MM-DDTHH:MM da lista), o formato e o e-mail, e confirme o dia e a hora na mensagem. O link do Meet a plataforma envia logo depois: não invente link.',
    '- Enquanto ele não escolher, mantenha a decisão "qualificado" e deixe "reuniao" vazio.',
    "",
    "Horários livres (horário de Brasília):",
    r.horarios,
  ].join("\n");
}
