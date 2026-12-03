// Datas e tempos do Ao Vivo. Horários de Fortaleza (UTC-3, sem horário de verão).
import type { EstadoAcesso } from "./types";

export const FUSO_OFFSET = "-03:00";
const OFFSET_MS = -3 * 60 * 60 * 1000;

const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-04" + "20:00" (Fortaleza) → Date. Null se inválido. */
export function instanteLocal(data: string, hora: string): Date | null {
  if (!DATA.test(data) || !HORA.test(hora)) return null;
  const t = Date.parse(`${data}T${hora}:00${FUSO_OFFSET}`);
  return Number.isFinite(t) ? new Date(t) : null;
}

/** Date/ISO → { data: "2026-12-04", hora: "20:00" } em Fortaleza. */
export function partesLocais(valor: Date | string): { data: string; hora: string } {
  const ms = typeof valor === "string" ? Date.parse(valor) : valor.getTime();
  const iso = new Date(ms + OFFSET_MS).toISOString();
  return { data: iso.slice(0, 10), hora: iso.slice(11, 16) };
}

/** A pessoa entra a qualquer momento entre o início e o término da sessão. */
export function estadoAcesso(params: { inicioMs: number; fimMs: number; agoraMs: number }): EstadoAcesso {
  const { inicioMs, fimMs, agoraMs } = params;
  if (agoraMs >= fimMs) return "encerrada";
  if (agoraMs < inicioMs) return "espera";
  return "sala";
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
  const alvo = partesLocais(new Date(ms));
  const hoje = partesLocais(new Date(agoraMs)).data;
  const amanha = partesLocais(new Date(agoraMs + 24 * 60 * 60 * 1000)).data;
  if (alvo.data === hoje) return `hoje às ${alvo.hora}`;
  if (alvo.data === amanha) return `amanhã às ${alvo.hora}`;
  const semana = new Date(ms + OFFSET_MS).getUTCDay();
  return `${DIAS_SEMANA[semana]}, ${alvo.data.slice(8, 10)}/${alvo.data.slice(5, 7)} às ${alvo.hora}`;
}

/** Seleções prontas para o selo ao lado do título. */
export const SELOS_PRONTOS = ["Ao vivo", "Estreia", "Gravado", "Reprise", "Exclusivo"];

/**
 * Converte { data, inicio, fim } (Fortaleza) em datas. Se o término for antes
 * do início, é no dia seguinte (sessão que passa da meia-noite).
 */
export function lerHorario(body: Record<string, unknown> | null): { inicio: Date; fim: Date } | { erro: string } {
  const data = typeof body?.data === "string" ? body.data : "";
  const ini = instanteLocal(data, typeof body?.inicio === "string" ? body.inicio : "");
  let fim = instanteLocal(data, typeof body?.fim === "string" ? body.fim : "");
  if (!ini) return { erro: "Informe a data e a hora de início" };
  if (!fim) return { erro: "Informe a hora de término" };
  if (fim <= ini) fim = new Date(fim.getTime() + 24 * 60 * 60 * 1000);
  if (fim.getTime() - ini.getTime() > 12 * 60 * 60 * 1000) return { erro: "A transmissão pode durar no máximo 12 horas" };
  return { inicio: ini, fim };
}

