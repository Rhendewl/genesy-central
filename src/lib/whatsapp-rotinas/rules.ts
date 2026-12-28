// Rotinas de WhatsApp: regras puras (sem banco nem rede).
//
// Uma rotina é uma mensagem (um ou mais blocos) que sai sozinha, de tempos em
// tempos, para um ou mais grupos. Ex.: toda segunda às 9h, o link da análise
// comercial para os grupos dos clientes. Horários sempre em Fortaleza.

import { ErroGrupo, relogioLocal, validarPost, type PostEntrada, type TipoPost } from "@/lib/whatsapp-grupo/rules";

export const FUSO_ROTINA = "America/Fortaleza";
export const MAX_DESTINOS = 60;
export const MAX_BLOCOS_ROTINA = 10;
export const INTERVALO_BLOCOS_MS = 3000;
export const INTERVALO_DESTINOS_MS = 4000;
/** Intervalos entre grupos que o painel oferece (segundos). A partir de 30 s o envio continua no próximo minuto do cron. */
export const INTERVALOS = [4, 60, 120, 300, 600] as const;
/** Rotina que não conseguiu sair (número caído) tenta de novo por até 2 horas; depois pula para a próxima vez. */
export const TOLERANCIA_MIN = 120;
export const TIPOS_ROTINA: TipoPost[] = ["texto", "imagem", "enquete"];

export type Frequencia = "diaria" | "semanal" | "mensal";

export interface Destino {
  jid: string;
  nome: string;
  /** Preenche {link} na mensagem deste destino (ex.: link da análise comercial do cliente). */
  link: string;
}

export type BlocoRotina = Omit<PostEntrada, "agendada_para" | "status">;

export interface Rotina {
  id: string;
  nome: string;
  ativa: boolean;
  frequencia: Frequencia;
  dias_semana: number[];
  dia_mes: number | null;
  hora_min: number;
  intervalo_seg: number;
  destinos: Destino[];
  blocos: BlocoRotina[];
  proxima_em: string | null;
  ultima_em: string | null;
  ultimo_status: string | null;
  ultimo_erro: string | null;
  created_at: string;
  updated_at: string;
}

export const ROTINA_COLUNAS = "id, nome, ativa, frequencia, dias_semana, dia_mes, hora_min, intervalo_seg, destinos, blocos, proxima_em, ultima_em, ultimo_status, ultimo_erro, created_at, updated_at";

export interface DetalheEnvio { jid: string; nome: string; ok: boolean; erro?: string }

export interface RotinaEnvio {
  id: string;
  rotina_id: string;
  agendada_para: string;
  status: "enviando" | "enviada" | "parcial" | "falhou";
  total: number;
  enviados: number;
  falhas: number;
  detalhes: DetalheEnvio[];
  erro: string | null;
  continuar_em: string | null;
  concluida_em: string | null;
  created_at: string;
}

export const ENVIO_COLUNAS = "id, rotina_id, agendada_para, status, total, enviados, falhas, detalhes, erro, continuar_em, concluida_em, created_at";

// ── Leitura do banco ───────────────────────────────────────────────────────────

export function linhaParaRotina(row: Record<string, unknown>): Rotina {
  const destinos = Array.isArray(row.destinos) ? (row.destinos as Record<string, unknown>[]) : [];
  const blocos = Array.isArray(row.blocos) ? (row.blocos as BlocoRotina[]) : [];
  return {
    id: String(row.id),
    nome: String(row.nome ?? ""),
    ativa: row.ativa === true,
    frequencia: (["diaria", "semanal", "mensal"].includes(String(row.frequencia)) ? row.frequencia : "semanal") as Frequencia,
    dias_semana: Array.isArray(row.dias_semana) ? (row.dias_semana as unknown[]).map(Number).filter((d) => d >= 0 && d <= 6) : [],
    dia_mes: row.dia_mes == null ? null : Number(row.dia_mes),
    hora_min: Number(row.hora_min ?? 540),
    intervalo_seg: Math.max(0, Number(row.intervalo_seg ?? 4)),
    destinos: destinos.map((d) => ({ jid: String(d.jid ?? ""), nome: String(d.nome ?? ""), link: String(d.link ?? "") })).filter((d) => d.jid),
    blocos,
    proxima_em: (row.proxima_em as string | null) ?? null,
    ultima_em: (row.ultima_em as string | null) ?? null,
    ultimo_status: (row.ultimo_status as string | null) ?? null,
    ultimo_erro: (row.ultimo_erro as string | null) ?? null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function linhaParaEnvio(row: Record<string, unknown>): RotinaEnvio {
  return {
    id: String(row.id),
    rotina_id: String(row.rotina_id),
    agendada_para: String(row.agendada_para),
    status: (row.status as RotinaEnvio["status"]) ?? "enviando",
    total: Number(row.total ?? 0),
    enviados: Number(row.enviados ?? 0),
    falhas: Number(row.falhas ?? 0),
    detalhes: Array.isArray(row.detalhes) ? (row.detalhes as DetalheEnvio[]) : [],
    erro: (row.erro as string | null) ?? null,
    continuar_em: (row.continuar_em as string | null) ?? null,
    concluida_em: (row.concluida_em as string | null) ?? null,
    created_at: String(row.created_at ?? ""),
  };
}

// ── Quando sai ────────────────────────────────────────────────────────────────

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function horaLegivel(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

function lista(partes: string[]) {
  return partes.length <= 1 ? partes.join("") : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

/** "Toda segunda e quinta às 9h", "Todo dia às 8h30", "Todo dia 1 às 9h". */
export function descreverQuando(r: Pick<Rotina, "frequencia" | "dias_semana" | "dia_mes" | "hora_min">): string {
  const hora = `às ${horaLegivel(r.hora_min)}`;
  if (r.frequencia === "diaria") return `Todo dia ${hora}`;
  if (r.frequencia === "mensal") return `Todo dia ${r.dia_mes ?? 1} do mês ${hora}`;
  const dias = [...r.dias_semana].sort();
  if (dias.length === 7) return `Todo dia ${hora}`;
  if (dias.join() === "1,2,3,4,5") return `De segunda a sexta ${hora}`;
  if (!dias.length) return `Toda semana ${hora}`;
  const nomes = dias.map((d) => (dias.length > 3 ? DIAS_CURTOS[d] : DIAS[d]));
  return `Toda ${lista(nomes)} ${hora}`;
}

/** Data local (YYYY-MM-DD) + minutos desde 0h em Fortaleza → instante. Fortaleza não tem horário de verão. */
export function instanteLocal(data: string, minutos: number): Date {
  const h = String(Math.floor(minutos / 60)).padStart(2, "0");
  const m = String(minutos % 60).padStart(2, "0");
  return new Date(`${data}T${h}:${m}:00-03:00`);
}

function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function diaDaSemana(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay();
}

function ultimoDiaDoMes(data: string): number {
  const [a, m] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/** Próxima vez que a rotina deve sair, estritamente depois de `apos`. null se a rotina não tem dia válido. */
export function proximaExecucao(r: Pick<Rotina, "frequencia" | "dias_semana" | "dia_mes" | "hora_min">, apos: Date): Date | null {
  const hoje = relogioLocal(apos).data;
  for (let i = 0; i <= 62; i++) {
    const data = somarDias(hoje, i);
    let cabe = false;
    if (r.frequencia === "diaria") cabe = true;
    else if (r.frequencia === "semanal") cabe = r.dias_semana.includes(diaDaSemana(data));
    else {
      const dia = Math.min(r.dia_mes ?? 1, ultimoDiaDoMes(data));
      cabe = Number(data.slice(8, 10)) === dia;
    }
    if (!cabe) continue;
    const instante = instanteLocal(data, r.hora_min);
    if (instante.getTime() > apos.getTime()) return instante;
  }
  return null;
}

// ── Variáveis da mensagem ─────────────────────────────────────────────────────

export const VARIAVEIS = ["{grupo}", "{link}", "{data}"] as const;

/** Troca {grupo}, {link} e {data} pelo que vale para este destino. */
export function aplicarVariaveis(texto: string, destino: Destino, agora: Date): string {
  const data = agora.toLocaleDateString("pt-BR", { timeZone: FUSO_ROTINA, day: "2-digit", month: "2-digit" });
  return texto
    .replaceAll("{grupo}", destino.nome)
    .replaceAll("{link}", destino.link)
    .replaceAll("{data}", data)
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

export function usaLink(blocos: BlocoRotina[]): boolean {
  return blocos.some((b) => b.texto.includes("{link}"));
}

// ── Validação do que vem do painel ────────────────────────────────────────────

export interface RotinaEntrada {
  nome: string;
  frequencia: Frequencia;
  dias_semana: number[];
  dia_mes: number | null;
  hora_min: number;
  intervalo_seg: number;
  destinos: Destino[];
  blocos: BlocoRotina[];
}

export function validarRotina(body: Record<string, unknown> | null): RotinaEntrada {
  if (!body) throw new ErroGrupo("Dados inválidos.");
  const nome = String(body.nome ?? "").trim().slice(0, 120);
  if (!nome) throw new ErroGrupo("Dê um nome à rotina (ex.: Link da análise comercial).");

  const frequencia = String(body.frequencia ?? "semanal") as Frequencia;
  if (!["diaria", "semanal", "mensal"].includes(frequencia)) throw new ErroGrupo("Frequência inválida.");
  const dias_semana = Array.from(new Set((Array.isArray(body.dias_semana) ? body.dias_semana : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort();
  if (frequencia === "semanal" && !dias_semana.length) throw new ErroGrupo("Marque pelo menos um dia da semana.");
  const dia_mes = frequencia === "mensal" ? Number(body.dia_mes ?? 1) : null;
  if (dia_mes !== null && (!Number.isInteger(dia_mes) || dia_mes < 1 || dia_mes > 31)) throw new ErroGrupo("O dia do mês vai de 1 a 31.");

  const hora = String(body.hora ?? "");
  const partes = /^(\d{1,2}):(\d{2})$/.exec(hora);
  if (!partes) throw new ErroGrupo("Escolha o horário.");
  const hora_min = Number(partes[1]) * 60 + Number(partes[2]);
  if (hora_min < 0 || hora_min >= 1440) throw new ErroGrupo("Horário inválido.");
  const intervalo_seg = Number(body.intervalo_seg ?? 4);
  if (!INTERVALOS.includes(intervalo_seg as (typeof INTERVALOS)[number])) throw new ErroGrupo("Intervalo entre grupos inválido.");

  const brutos = Array.isArray(body.destinos) ? (body.destinos as Record<string, unknown>[]) : [];
  const vistos = new Set<string>();
  const destinos: Destino[] = [];
  for (const d of brutos) {
    const jid = String(d?.jid ?? "").trim();
    if (!/^[\w.-]+@(g\.us|s\.whatsapp\.net)$/.test(jid) || vistos.has(jid)) continue;
    vistos.add(jid);
    const link = String(d?.link ?? "").trim().slice(0, 500);
    if (link && !/^https?:\/\//i.test(link)) throw new ErroGrupo(`O link de "${String(d?.nome ?? jid)}" precisa começar com https://`);
    destinos.push({ jid, nome: String(d?.nome ?? "").trim().slice(0, 120) || jid, link });
  }
  if (!destinos.length) throw new ErroGrupo("Escolha pelo menos um grupo.");
  if (destinos.length > MAX_DESTINOS) throw new ErroGrupo(`Uma rotina manda para até ${MAX_DESTINOS} grupos.`);

  const blocosBrutos = Array.isArray(body.blocos) ? (body.blocos as Record<string, unknown>[]) : [];
  if (!blocosBrutos.length) throw new ErroGrupo("Escreva a mensagem.");
  if (blocosBrutos.length > MAX_BLOCOS_ROTINA) throw new ErroGrupo(`Uma rotina tem no máximo ${MAX_BLOCOS_ROTINA} blocos.`);
  const agora = new Date().toISOString();
  const blocos: BlocoRotina[] = blocosBrutos.map((b, i) => {
    if (!TIPOS_ROTINA.includes(String(b.tipo ?? "texto") as TipoPost)) throw new ErroGrupo(`Bloco ${i + 1}: rotina aceita texto, imagem ou enquete.`);
    try {
      const { agendada_para: _a, status: _s, ...resto } = validarPost({ ...b, titulo: nome, agendada_para: agora, status: "rascunho" });
      void _a; void _s;
      return resto;
    } catch (e) {
      if (e instanceof ErroGrupo && blocosBrutos.length > 1) throw new ErroGrupo(`Bloco ${i + 1}: ${e.message}`);
      throw e;
    }
  });
  if (usaLink(blocos)) {
    const semLink = destinos.filter((d) => !d.link);
    if (semLink.length) throw new ErroGrupo(`A mensagem usa {link}, mas ${semLink.length === 1 ? `o grupo "${semLink[0].nome}" está` : `${semLink.length} grupos estão`} sem link.`);
  }
  return { nome, frequencia, dias_semana, dia_mes, hora_min, intervalo_seg, destinos, blocos };
}

/** Resultado de um envio para o painel. */
export function statusDoEnvio(total: number, enviados: number, falhas: number): RotinaEnvio["status"] {
  if (enviados + falhas < total) return "enviando";
  if (falhas === 0) return "enviada";
  if (enviados === 0) return "falhou";
  return "parcial";
}

export function descreverIntervalo(seg: number): string {
  if (seg < 30) return "um atrás do outro";
  return seg < 60 ? `${seg} s entre grupos` : `${Math.round(seg / 60)} min entre grupos`;
}
