// Disparos pelo WhatsApp do usuário: regras puras.
//
// É WhatsApp não oficial, então tudo aqui existe para parecer gente mandando mensagem:
// até 3 variações do texto, intervalo aleatório entre envios, janela de horário,
// teto por dia e nada para quem já recebeu há pouco.

import { MAX_CORPO, renderizar } from "@/lib/whatsapp-central/rules";
import type { WaFiltros } from "@/lib/whatsapp-central/types";
import { WA_FILTROS_VAZIOS } from "@/lib/whatsapp-central/types";
import { ErroCorretor } from "./rules";

export type DisparoStatus = "agendado" | "enviando" | "pausado" | "concluido" | "cancelado";
export type ItemStatus = "fila" | "enviado" | "falhou" | "pulado";
export type Ritmo = "cauteloso" | "normal" | "rapido";

/** Segundos entre uma mensagem e a próxima: sorteado entre mínimo e máximo. */
export const RITMOS: Record<Ritmo, { rotulo: string; descricao: string; min: number; max: number }> = {
  cauteloso: { rotulo: "Cauteloso", descricao: "2 a 4 minutos entre mensagens (±20 por hora)", min: 120, max: 240 },
  normal: { rotulo: "Normal", descricao: "45 s a 2 minutos entre mensagens (±45 por hora)", min: 45, max: 120 },
  rapido: { rotulo: "Rápido", descricao: "20 a 40 s entre mensagens (±120 por hora). Só para listas pequenas e quentes.", min: 20, max: 40 },
};
export const MAX_VARIACOES = 3;
export const MAX_DESTINATARIOS = 2000;
/** Mensagens por dia por número, somando todos os disparos. */
export const LIMITE_DIA = 150;
/** Quem recebeu qualquer mensagem automática deste número há menos que isto é pulado. */
export const REPETIDO_DIAS = 3;
export const MAX_TENTATIVAS = 2;
export const FUSO = "America/Fortaleza";

export const MODOS = ["etiquetas", "etapas", "origem", "periodo", "parados", "manual"] as const;
export type Modo = (typeof MODOS)[number];

export const MODO_ROTULO: Record<Modo, { rotulo: string; descricao: string }> = {
  etiquetas: { rotulo: "Por etiqueta", descricao: "Leads com uma ou mais etiquetas do CRM." },
  etapas: { rotulo: "Por etapa", descricao: "Leads que estão em certas etapas do funil." },
  origem: { rotulo: "Por origem ou campanha", descricao: "Leads que vieram de um formulário, origem ou campanha." },
  periodo: { rotulo: "Por período de entrada", descricao: "Leads cadastrados entre duas datas." },
  parados: { rotulo: "Parados há X dias", descricao: "Leads sem nenhuma movimentação no CRM há mais de X dias." },
  manual: { rotulo: "Escolher um a um", descricao: "Você busca e marca os leads." },
};

export interface Selecao {
  modo: Modo;
  filtros: WaFiltros;
  /** periodo: datas locais YYYY-MM-DD. */
  de: string | null;
  ate: string | null;
  /** parados: dias sem movimentação. */
  dias: number | null;
  /** manual: ids dos leads. */
  lead_ids: string[];
  /** Pular quem recebeu mensagem deste número nos últimos dias (padrão sim). */
  pular_recentes: boolean;
}

export interface Anexo { tipo: "imagem" | "documento" | "video"; url: string; nome: string }

export interface Disparo {
  id: string;
  profile_id: string;
  nome: string;
  status: DisparoStatus;
  selecao: Selecao;
  variacoes: string[];
  anexo: Anexo | null;
  ritmo: Ritmo;
  janela_inicio: number;
  janela_fim: number;
  agendado_para: string;
  total: number;
  enviados: number;
  falhas: number;
  pulados: number;
  iniciado_em: string | null;
  concluido_em: string | null;
  ultimo_erro: string | null;
  created_at: string;
}

export const DISPARO_COLUNAS = "id, profile_id, nome, status, selecao, variacoes, anexo, ritmo, janela_inicio, janela_fim, agendado_para, total, enviados, falhas, pulados, iniciado_em, concluido_em, ultimo_erro, created_at";

export interface Item {
  id: string;
  disparo_id: string;
  lead_id: string | null;
  nome: string | null;
  telefone: string;
  jid: string | null;
  variacao: number;
  ordem: number;
  status: ItemStatus;
  motivo: string | null;
  tentativas: number;
  enviado_em: string | null;
}

export const ITEM_COLUNAS = "id, disparo_id, lead_id, nome, telefone, jid, variacao, ordem, status, motivo, tentativas, enviado_em";

export function linhaParaDisparo(row: Record<string, unknown>): Disparo {
  const sel = (row.selecao && typeof row.selecao === "object" ? row.selecao : {}) as Partial<Selecao>;
  const anexo = row.anexo && typeof row.anexo === "object" ? (row.anexo as Anexo) : null;
  return {
    id: String(row.id),
    profile_id: String(row.profile_id),
    nome: String(row.nome ?? ""),
    status: (row.status as DisparoStatus) ?? "agendado",
    selecao: {
      modo: MODOS.includes(sel.modo as Modo) ? (sel.modo as Modo) : "manual",
      filtros: { ...WA_FILTROS_VAZIOS, ...(sel.filtros ?? {}) },
      de: sel.de ?? null, ate: sel.ate ?? null, dias: sel.dias ?? null,
      lead_ids: Array.isArray(sel.lead_ids) ? sel.lead_ids.map(String) : [],
      pular_recentes: sel.pular_recentes !== false,
    },
    variacoes: Array.isArray(row.variacoes) ? (row.variacoes as unknown[]).map(String) : [],
    anexo: anexo?.url ? anexo : null,
    ritmo: (row.ritmo as Ritmo) in RITMOS ? (row.ritmo as Ritmo) : "normal",
    janela_inicio: Number(row.janela_inicio ?? 8),
    janela_fim: Number(row.janela_fim ?? 20),
    agendado_para: String(row.agendado_para ?? ""),
    total: Number(row.total ?? 0),
    enviados: Number(row.enviados ?? 0),
    falhas: Number(row.falhas ?? 0),
    pulados: Number(row.pulados ?? 0),
    iniciado_em: (row.iniciado_em as string | null) ?? null,
    concluido_em: (row.concluido_em as string | null) ?? null,
    ultimo_erro: (row.ultimo_erro as string | null) ?? null,
    created_at: String(row.created_at ?? ""),
  };
}

export function linhaParaItem(row: Record<string, unknown>): Item {
  return {
    id: String(row.id), disparo_id: String(row.disparo_id), lead_id: (row.lead_id as string | null) ?? null,
    nome: (row.nome as string | null) ?? null, telefone: String(row.telefone ?? ""), jid: (row.jid as string | null) ?? null,
    variacao: Number(row.variacao ?? 0), ordem: Number(row.ordem ?? 0), status: (row.status as ItemStatus) ?? "fila",
    motivo: (row.motivo as string | null) ?? null, tentativas: Number(row.tentativas ?? 0), enviado_em: (row.enviado_em as string | null) ?? null,
  };
}

// ── Mensagem ──────────────────────────────────────────────────────────────────

/** Variação que cada destinatário recebe: alterna em ordem, para espalhar por igual. */
export function variacaoDoItem(ordem: number, quantidade: number) {
  return quantidade <= 1 ? 0 : ordem % quantidade;
}

/** Texto final para a pessoa: variação escolhida com {nome} e {primeiro_nome} trocados. */
export function textoDoItem(variacoes: string[], variacao: number, nome: string | null) {
  const base = variacoes[Math.min(variacao, variacoes.length - 1)] ?? "";
  return renderizar(base, { nome });
}

/** Sorteia o intervalo até a próxima mensagem, em milissegundos. */
export function intervaloMs(ritmo: Ritmo, aleatorio = Math.random) {
  const { min, max } = RITMOS[ritmo];
  return Math.round((min + aleatorio() * (max - min)) * 1000);
}

/** Hora local (Fortaleza) de um instante. */
export function horaLocal(d: Date) {
  return Number(d.toLocaleString("en-US", { timeZone: FUSO, hour: "2-digit", hour12: false })) % 24;
}

export function dentroDaJanela(d: Date, inicio: number, fim: number) {
  const h = horaLocal(d);
  if (inicio === fim) return true;
  return inicio < fim ? h >= inicio && h < fim : h >= inicio || h < fim;
}

// ── Validação do que vem do painel ────────────────────────────────────────────

export interface DisparoEntrada {
  nome: string;
  selecao: Selecao;
  variacoes: string[];
  anexo: Anexo | null;
  ritmo: Ritmo;
  janela_inicio: number;
  janela_fim: number;
  agendado_para: Date;
}

const limpar = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

export function lerSelecao(body: Record<string, unknown> | null | undefined): Selecao {
  const b = body ?? {};
  const modo = MODOS.includes(b.modo as Modo) ? (b.modo as Modo) : "manual";
  const f = (b.filtros && typeof b.filtros === "object" ? b.filtros : {}) as Partial<Record<keyof WaFiltros, unknown>>;
  const lista = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 200) : []);
  const data = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : null);
  const dias = Number(b.dias);
  return {
    modo,
    filtros: {
      pipeline_ids: lista(f.pipeline_ids), stage_ids: lista(f.stage_ids), perfis: lista(f.perfis), tags: lista(f.tags),
      origens: lista(f.origens), campanhas: lista(f.campanhas), responsaveis: lista(f.responsaveis),
    },
    de: data(b.de), ate: data(b.ate),
    dias: Number.isInteger(dias) && dias > 0 && dias <= 365 ? dias : null,
    lead_ids: Array.isArray(b.lead_ids) ? Array.from(new Set(b.lead_ids.map(String))).slice(0, MAX_DESTINATARIOS) : [],
    pular_recentes: b.pular_recentes !== false,
  };
}

export function validarSelecao(s: Selecao) {
  if (s.modo === "etiquetas" && !s.filtros.tags.length) throw new ErroCorretor("Escolha pelo menos uma etiqueta.");
  if (s.modo === "etapas" && !s.filtros.stage_ids.length && !s.filtros.pipeline_ids.length) throw new ErroCorretor("Escolha pelo menos uma etapa.");
  if (s.modo === "origem" && !s.filtros.origens.length && !s.filtros.campanhas.length) throw new ErroCorretor("Escolha uma origem ou campanha.");
  if (s.modo === "periodo" && (!s.de || !s.ate)) throw new ErroCorretor("Escolha as duas datas do período.");
  if (s.modo === "periodo" && s.de && s.ate && s.de > s.ate) throw new ErroCorretor("A data inicial vem antes da final.");
  if (s.modo === "parados" && !s.dias) throw new ErroCorretor("Diga há quantos dias o lead está parado.");
  if (s.modo === "manual" && !s.lead_ids.length) throw new ErroCorretor("Marque pelo menos um lead.");
}

export function validarDisparo(body: Record<string, unknown> | null): DisparoEntrada {
  if (!body) throw new ErroCorretor("Dados inválidos.");
  const nome = limpar(body.nome, 120);
  if (!nome) throw new ErroCorretor("Dê um nome ao disparo (ex.: Convite para o plantão).");
  const selecao = lerSelecao(body.selecao as Record<string, unknown>);
  validarSelecao(selecao);

  const variacoes = (Array.isArray(body.variacoes) ? body.variacoes : []).map((v) => limpar(v, MAX_CORPO)).filter(Boolean).slice(0, MAX_VARIACOES);
  const anexoBruto = body.anexo && typeof body.anexo === "object" ? (body.anexo as Record<string, unknown>) : null;
  const anexo: Anexo | null = anexoBruto?.url && /^https?:\/\//.test(String(anexoBruto.url))
    ? { tipo: anexoBruto.tipo === "documento" || anexoBruto.tipo === "video" ? anexoBruto.tipo : "imagem", url: String(anexoBruto.url).slice(0, 1000), nome: limpar(anexoBruto.nome, 200) || "arquivo" }
    : null;
  if (!variacoes.length && !anexo) throw new ErroCorretor("Escreva a mensagem (ou anexe um arquivo).");
  for (const v of variacoes) {
    if (/\{(?!nome\}|primeiro_nome\})[a-z_]+\}/i.test(v)) throw new ErroCorretor("Só valem as variáveis {nome} e {primeiro_nome}.");
  }

  const ritmo: Ritmo = String(body.ritmo ?? "") in RITMOS ? (body.ritmo as Ritmo) : "normal";
  const janela_inicio = Number(body.janela_inicio ?? 8);
  const janela_fim = Number(body.janela_fim ?? 20);
  if (![janela_inicio, janela_fim].every((h) => Number.isInteger(h) && h >= 0 && h <= 24)) throw new ErroCorretor("Horário da janela inválido.");
  const agendado = body.agendado_para ? new Date(String(body.agendado_para)) : new Date();
  if (Number.isNaN(agendado.getTime())) throw new ErroCorretor("Data de agendamento inválida.");
  return { nome, selecao, variacoes, anexo, ritmo, janela_inicio, janela_fim, agendado_para: agendado };
}

export function descreverSelecao(s: Selecao, nomes: { tags?: Map<string, string>; etapas?: Map<string, string> } = {}): string {
  switch (s.modo) {
    case "etiquetas": return `Etiquetas: ${s.filtros.tags.map((t) => nomes.tags?.get(t) ?? t).join(", ")}`;
    case "etapas": return `Etapas: ${s.filtros.stage_ids.map((e) => nomes.etapas?.get(e) ?? e).join(", ") || "todas do pipeline"}`;
    case "origem": return `Origem: ${[...s.filtros.origens, ...s.filtros.campanhas].join(", ")}`;
    case "periodo": return `Cadastrados de ${formatarData(s.de)} a ${formatarData(s.ate)}`;
    case "parados": return `Parados há mais de ${s.dias} dias`;
    default: return `${s.lead_ids.length} leads escolhidos a dedo`;
  }
}

function formatarData(iso: string | null) {
  if (!iso) return "?";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}
