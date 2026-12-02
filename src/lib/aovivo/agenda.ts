// Agenda das sessões. Os horários são de Fortaleza (UTC-3, sem horário de verão).
import type { AoVivoAgenda, AoVivoEvento, EstadoAcesso } from "./types";

export const FUSO_OFFSET = "-03:00";
const OFFSET_MS = -3 * 60 * 60 * 1000;

export const AGENDA_PADRAO: AoVivoAgenda = {
  modo: "fixos",
  dias: [1, 2, 3, 4, 5],
  horarios: ["20:00"],
  intervaloMin: 60,
  janelaInicio: "09:00",
  janelaFim: "22:00",
};

const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function normalizarHora(valor: unknown, padrao: string): string {
  return typeof valor === "string" && HORA.test(valor.trim()) ? valor.trim() : padrao;
}

export function normalizarAgenda(raw: unknown): AoVivoAgenda {
  const a = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const dias = Array.isArray(a.dias)
    ? Array.from(new Set(a.dias.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort()
    : AGENDA_PADRAO.dias;
  const horarios = Array.isArray(a.horarios)
    ? Array.from(new Set(a.horarios.filter((h): h is string => typeof h === "string" && HORA.test(h.trim())).map((h) => h.trim()))).sort()
    : AGENDA_PADRAO.horarios;
  const intervalo = Math.round(Number(a.intervaloMin));
  return {
    modo: a.modo === "intervalo" ? "intervalo" : "fixos",
    dias,
    horarios,
    intervaloMin: Number.isFinite(intervalo) && intervalo >= 15 && intervalo <= 1440 ? intervalo : AGENDA_PADRAO.intervaloMin,
    janelaInicio: normalizarHora(a.janelaInicio, AGENDA_PADRAO.janelaInicio),
    janelaFim: normalizarHora(a.janelaFim, AGENDA_PADRAO.janelaFim),
  };
}

function minutos(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Data local de Fortaleza (YYYY-MM-DD) e dia da semana de um instante. */
function diaLocal(ms: number): { iso: string; semana: number } {
  const d = new Date(ms + OFFSET_MS);
  return { iso: d.toISOString().slice(0, 10), semana: d.getUTCDay() };
}

function instante(diaIso: string, minutoDoDia: number): number {
  const h = String(Math.floor(minutoDoDia / 60)).padStart(2, "0");
  const m = String(minutoDoDia % 60).padStart(2, "0");
  return Date.parse(`${diaIso}T${h}:${m}:00${FUSO_OFFSET}`);
}

/** Horários (minutos do dia) em que há sessão, conforme o modo. */
export function minutosDoDia(agenda: AoVivoAgenda): number[] {
  if (agenda.modo === "fixos") return agenda.horarios.map(minutos);
  const inicio = minutos(agenda.janelaInicio);
  const fim = minutos(agenda.janelaFim);
  const lista: number[] = [];
  for (let t = inicio; t <= fim && lista.length < 96; t += agenda.intervaloMin) lista.push(t);
  return lista;
}

/**
 * Próximos inícios de sessão a partir de `desdeMs` (inclusive), em ordem.
 * Procura até 21 dias à frente.
 */
export function proximosInicios(agenda: AoVivoAgenda, desdeMs: number, quantidade: number): Date[] {
  const horarios = minutosDoDia(agenda);
  if (!horarios.length || !agenda.dias.length || quantidade <= 0) return [];
  const saida: Date[] = [];
  const DIA = 24 * 60 * 60 * 1000;
  for (let i = 0; i < 21 && saida.length < quantidade; i++) {
    const { iso, semana } = diaLocal(desdeMs + i * DIA);
    if (!agenda.dias.includes(semana)) continue;
    for (const m of horarios) {
      const t = instante(iso, m);
      if (t >= desdeMs) saida.push(new Date(t));
      if (saida.length >= quantidade) break;
    }
  }
  return saida;
}

/** Sessões abertas para inscrição agora (fecham `fechar_inscricao_min` antes). */
export function sessoesAbertas(evento: Pick<AoVivoEvento, "agenda" | "fechar_inscricao_min">, agoraMs: number, quantidade = 4): Date[] {
  const antecedencia = Math.max(0, evento.fechar_inscricao_min) * 60_000;
  return proximosInicios(evento.agenda, agoraMs + antecedencia, quantidade);
}

/** Em que situação a pessoa está em relação à sessão dela. */
export function estadoAcesso(params: {
  inicioMs: number;
  fimMs: number;
  agoraMs: number;
  toleranciaMin: number;
  jaEntrou: boolean;
}): EstadoAcesso {
  const { inicioMs, fimMs, agoraMs, toleranciaMin, jaEntrou } = params;
  if (agoraMs >= fimMs) return "encerrada";
  if (agoraMs < inicioMs) return "espera";
  if (jaEntrou) return "sala";
  if (agoraMs <= inicioMs + Math.max(0, toleranciaMin) * 60_000) return "sala";
  return "atrasado";
}

/** "05:14" ou "1:02:03" a partir de segundos. */
export function formatarTempo(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(r).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Aceita "5:14", "05:14", "1:02:03" ou segundos. Devolve null se inválido. */
export function lerTempo(valor: string): number | null {
  const v = valor.trim();
  if (/^\d+$/.test(v)) return Number(v);
  const partes = v.split(":");
  if (partes.length < 2 || partes.length > 3 || partes.some((p) => !/^\d{1,2}$/.test(p))) return null;
  const nums = partes.map(Number);
  if (nums.slice(1).some((n) => n > 59)) return null;
  return nums.length === 3 ? nums[0] * 3600 + nums[1] * 60 + nums[2] : nums[0] * 60 + nums[1];
}

const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "hoje às 20:00", "amanhã às 14:00" ou "quinta, 04/12 às 20:00" (horário de Fortaleza). */
export function rotuloSessao(inicio: Date | string, agoraMs = Date.now()): string {
  const ms = typeof inicio === "string" ? Date.parse(inicio) : inicio.getTime();
  const alvo = diaLocal(ms);
  const hoje = diaLocal(agoraMs);
  const amanha = diaLocal(agoraMs + 24 * 60 * 60 * 1000);
  const local = new Date(ms + OFFSET_MS);
  const hora = `${String(local.getUTCHours()).padStart(2, "0")}:${String(local.getUTCMinutes()).padStart(2, "0")}`;
  if (alvo.iso === hoje.iso) return `hoje às ${hora}`;
  if (alvo.iso === amanha.iso) return `amanhã às ${hora}`;
  const dd = alvo.iso.slice(8, 10);
  const mm = alvo.iso.slice(5, 7);
  return `${DIAS_SEMANA[alvo.semana]}, ${dd}/${mm} às ${hora}`;
}
