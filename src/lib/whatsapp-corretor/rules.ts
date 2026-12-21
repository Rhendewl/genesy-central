// Resposta rápida pelo WhatsApp do corretor: regras puras (sem banco nem rede).
//
// Cada corretor conecta o próprio WhatsApp (uma conta no AstraCalls) e, quando um
// lead novo cai para ele no CRM, sai na hora uma mensagem em 2 blocos curtos:
// 1) saudação + motivo do contato; 2) pontos principais do imóvel.
// Regra do Lancaster: a mensagem NUNCA cita o nome do empreendimento.

import { firstName } from "@/lib/whatsapp-nurture/rules";

export class ErroCorretor extends Error {}

export type Situacao = "lancamento" | "pronto";

/** Respostas do formulário do modelo. Valores em reais; metragem em m². */
export interface DadosModelo {
  /** Nome do empreendimento: só para o corretor achar o modelo. Nunca vai na mensagem. */
  empreendimento: string;
  /** Como o corretor se apresenta. Ex.: "o Diogo, corretor de imóveis". */
  apresentacao: string;
  /** Ex.: "studio", "apartamento de 2 quartos", "casa". */
  tipo: string;
  cidade: string;
  /** Do jeito que o corretor fala. Ex.: "no Altiplano", "em Tambaú". Opcional. */
  bairro: string;
  situacao: Situacao;
  metragem: number | null;
  entrada: number | null;
  parcela: number | null;
  valor: number | null;
  /** Ex.: "ficar a 5 minutos da praia". */
  diferencial: string;
}

export interface Modelo {
  id: string;
  profile_id: string;
  nome: string;
  padrao: boolean;
  formularios: string[];
  dados: Partial<DadosModelo>;
  bloco1: string;
  bloco2: string;
  ativo: boolean;
  updated_at?: string;
}

export const MODELO_COLUNAS = "id, profile_id, nome, padrao, formularios, dados, bloco1, bloco2, ativo, created_at, updated_at";

export const MAX_BLOCO = 450;
/** Lead mais velho que isto não recebe a resposta rápida (o "agora há pouco" deixaria de ser verdade). */
export const JANELA_LEAD_MIN = 20;
/** Mensagem que não saiu em 1 hora (número desconectado, por exemplo) é deixada de lado. */
export const VALIDADE_FILA_MIN = 60;
/** Teto por número: mais que isso numa hora espera (protege o número do corretor). */
export const MAX_POR_HORA = 20;
export const MAX_TENTATIVAS = 3;
/** Mesmo telefone que já recebeu do mesmo corretor nesse prazo não recebe de novo. */
export const REPETIDO_DIAS = 7;

export const TAGS = ["{primeiro_nome}", "{nome}"] as const;

// ── Valores ────────────────────────────────────────────────────────────────────

function decimal(n: number, casas: number) {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas });
}

/** 15000 → "R$ 15 mil"; 1290 → "R$ 1.290"; 1250000 → "R$ 1,25 milhão". */
export function reais(valor: number): string {
  const v = Math.round(Math.abs(valor));
  if (v >= 1_000_000) {
    const m = Math.round(v / 10_000) / 100;
    return `R$ ${decimal(m, 2)} ${m >= 2 ? "milhões" : "milhão"}`;
  }
  if (v >= 10_000) return `R$ ${decimal(Math.round(v / 100) / 10, 1)} mil`;
  return `R$ ${decimal(v, 0)}`;
}

/** Aceita "15.000", "15 mil", "R$ 1.290,50", "1,2 milhão", 15000. */
export function lerReais(entrada: unknown): number | null {
  if (typeof entrada === "number") return Number.isFinite(entrada) && entrada > 0 ? entrada : null;
  let t = String(entrada ?? "").toLowerCase().replace(/r\$|\s/g, "");
  if (!t) return null;
  let mult = 1;
  if (/(milh[aã]o|milh[oõ]es|mi)$/.test(t)) { mult = 1_000_000; t = t.replace(/(milh[aã]o|milh[oõ]es|mi)$/, ""); }
  else if (/(mil|k)$/.test(t)) { mult = 1000; t = t.replace(/(mil|k)$/, ""); }
  // 1.290,50 → 1290.50 ; 1,25 → 1.25 ; 15.000 → 15000
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? Math.round(n * mult * 100) / 100 : null;
}

export function lerMetragem(entrada: unknown): number | null {
  const t = String(entrada ?? "").replace(/m²|m2|m/gi, "").trim().replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) && n > 0 && n < 100_000 ? Math.round(n * 100) / 100 : null;
}

// ── Montagem dos 2 blocos ──────────────────────────────────────────────────────

const FEMININOS = /^(casa|cobertura|sala|loja|kitnet|quitinete|chácara|chacara|granja|fazenda|área|area)\b/i;

function limpar(s: string | null | undefined) {
  return String(s ?? "").replace(/\s+/g, " ").trim();
}

/** "o Diogo, corretor de imóveis" a partir do nome do perfil. */
export function apresentacaoPadrao(nomeCompleto: string | null | undefined): string {
  const primeiro = firstName(nomeCompleto);
  return primeiro ? `o ${primeiro}, corretor de imóveis` : "corretor de imóveis";
}

function lista(partes: string[]) {
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

function inicioMaiusculo(s: string) {
  return s ? s.charAt(0).toLocaleUpperCase("pt-BR") + s.slice(1) : s;
}

/** Bloco 1 (saudação + motivo) e bloco 2 (pontos do imóvel) a partir do formulário. */
export function gerarBlocos(d: Partial<DadosModelo>): { bloco1: string; bloco2: string } {
  const apresentacao = limpar(d.apresentacao) || "corretor de imóveis";
  const tipo = limpar(d.tipo).toLocaleLowerCase("pt-BR") || "imóvel";
  const cidade = limpar(d.cidade);
  const bairro = limpar(d.bairro);
  const onde = [cidade ? `aqui em ${cidade}` : "", bairro].filter(Boolean).join(", ");
  const bloco1 =
    `Oi, {primeiro_nome}! Tudo bem? Aqui é ${apresentacao} 😊\n\n` +
    `Vi que você pediu informações agora há pouco sobre aquele ${tipo}${onde ? ` ${onde}` : ""}.`;

  const pronto = d.situacao === "pronto";
  const metragem = d.metragem ? `a partir de ${decimal(d.metragem, 2)} m²` : "";
  const frases: string[] = [];
  if (pronto) {
    frases.push(`Já está ${FEMININOS.test(tipo) ? "pronta" : "pronto"} para morar.`);
    if (metragem && d.valor) frases.push(`Tem ${metragem} e sai por ${reais(d.valor)}.`);
    else if (metragem) frases.push(`Tem ${metragem}.`);
    else if (d.valor) frases.push(`Sai por ${reais(d.valor)}.`);
  } else {
    const pontos = [metragem];
    if (d.entrada) pontos.push(`entrada de ${reais(d.entrada)}`);
    if (d.parcela) pontos.push(`parcelas de ${reais(d.parcela)}`);
    const validos = pontos.filter(Boolean);
    if (validos.length) frases.push(`Tem ${lista(validos)}.`);
  }
  const diferencial = limpar(d.diferencial).replace(/[.!]+$/, "");
  if (diferencial) frases.push(`O destaque é ${diferencial.charAt(0).toLocaleLowerCase("pt-BR") + diferencial.slice(1)}.`);
  const convite = pronto ? "Posso te mandar as fotos? Se gostar, a gente já marca uma visita." : "Posso te mandar as fotos e a planta?";
  const bloco2 = `${inicioMaiusculo(frases.join(" "))}\n\n${convite}`.trim();
  return { bloco1, bloco2 };
}

/** Modelo padrão: lead de formulário sem modelo próprio. */
export function blocosPadrao(apresentacao: string): { bloco1: string; bloco2: string } {
  return {
    bloco1: `Oi, {primeiro_nome}! Tudo bem? Aqui é ${limpar(apresentacao) || "corretor de imóveis"} 😊\n\nVi que você pediu informações sobre imóveis agora há pouco.`,
    bloco2: "Me conta: você procura para morar ou para investir? Assim já te mando as opções certas.",
  };
}

// ── Nome do lead ───────────────────────────────────────────────────────────────

const NOMES_INVALIDOS = /^(lead|cliente|teste|sem nome|null|undefined)$/i;

export function primeiroNomeDoLead(nome: string | null | undefined): string {
  const p = firstName(nome);
  return p && p.length >= 2 && !NOMES_INVALIDOS.test(p) ? p : "";
}

/** Troca {primeiro_nome} e {nome}. Sem nome válido, "Oi, {primeiro_nome}!" vira "Oi!". */
export function aplicarNome(texto: string, nome: string | null | undefined): string {
  const primeiro = primeiroNomeDoLead(nome);
  const completo = primeiro ? limpar(nome).split(" ").map((p) => firstName(p) || p).join(" ") : "";
  let t = texto;
  if (!primeiro) t = t.replace(/,\s*\{primeiro_nome\}/g, "").replace(/,\s*\{nome\}/g, "");
  return t.replaceAll("{primeiro_nome}", primeiro).replaceAll("{nome}", completo).replace(/[ \t]+([!?.,])/g, "$1").trim();
}

// ── Validação do modelo salvo pelo painel ─────────────────────────────────────

function normalizar(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** O texto cita o nome do empreendimento? (Regra: nunca citar.) */
export function citaEmpreendimento(texto: string, empreendimento: string | null | undefined): boolean {
  const nome = normalizar(limpar(empreendimento));
  if (nome.length < 3) return false;
  return normalizar(texto).includes(nome);
}

export interface ModeloSalvo {
  nome: string;
  padrao: boolean;
  formularios: string[];
  dados: Partial<DadosModelo>;
  bloco1: string;
  bloco2: string;
  ativo: boolean;
}

function texto(v: unknown, max: number) {
  return String(v ?? "").slice(0, max);
}

export function lerDados(body: Record<string, unknown> | null | undefined): Partial<DadosModelo> {
  const b = body ?? {};
  return {
    empreendimento: limpar(texto(b.empreendimento, 120)),
    apresentacao: limpar(texto(b.apresentacao, 80)),
    tipo: limpar(texto(b.tipo, 60)),
    cidade: limpar(texto(b.cidade, 60)),
    bairro: limpar(texto(b.bairro, 60)),
    situacao: b.situacao === "pronto" ? "pronto" : "lancamento",
    metragem: lerMetragem(b.metragem),
    entrada: lerReais(b.entrada),
    parcela: lerReais(b.parcela),
    valor: lerReais(b.valor),
    diferencial: limpar(texto(b.diferencial, 120)),
  };
}

export function validarModelo(body: Record<string, unknown> | null): ModeloSalvo {
  if (!body) throw new ErroCorretor("Dados inválidos.");
  const padrao = body.padrao === true;
  const dados = lerDados((body.dados ?? {}) as Record<string, unknown>);
  const nome = limpar(texto(body.nome, 120)) || dados.empreendimento || (padrao ? "Modelo padrão" : "");
  if (!nome) throw new ErroCorretor("Dê um nome ao modelo (o nome do empreendimento serve; ele não vai na mensagem).");
  const bloco1 = texto(body.bloco1, 2000).trim();
  const bloco2 = texto(body.bloco2, 2000).trim();
  if (!bloco1 || !bloco2) throw new ErroCorretor("Preencha os dois blocos da mensagem.");
  if (bloco1.length > MAX_BLOCO || bloco2.length > MAX_BLOCO) {
    throw new ErroCorretor(`Cada bloco pode ter até ${MAX_BLOCO} caracteres. A ideia é mensagem curta.`);
  }
  const empreendimento = dados.empreendimento || (padrao ? "" : nome);
  if (citaEmpreendimento(`${bloco1}\n${bloco2}`, empreendimento)) {
    throw new ErroCorretor(`A mensagem cita "${empreendimento}". Tire o nome do empreendimento e descreva o imóvel (tipo, lugar e condição).`);
  }
  const chaves = Array.isArray(body.formularios) ? body.formularios : [];
  const formularios = Array.from(new Set(chaves.map((c) => String(c ?? "").slice(0, 300)).filter((c) => /^(id|nome):.+/.test(c)))).slice(0, 50);
  if (!padrao && !formularios.length) throw new ErroCorretor("Escolha pelo menos um formulário para este modelo.");
  return { nome, padrao, formularios: padrao ? [] : formularios, dados, bloco1, bloco2, ativo: body.ativo !== false };
}

// ── Qual modelo vale para o lead ──────────────────────────────────────────────

export interface LeadDoCorretor {
  id: string;
  name: string | null;
  contact: string | null;
  form_id: string | null;
  form_name: string | null;
}

/** Chaves do formulário de origem do lead: pelo id (Meta/Genesy) e pelo nome. */
export function chavesDoLead(lead: Pick<LeadDoCorretor, "form_id" | "form_name">): string[] {
  const chaves: string[] = [];
  if (limpar(lead.form_id)) chaves.push(`id:${limpar(lead.form_id)}`);
  if (limpar(lead.form_name)) chaves.push(`nome:${normalizar(limpar(lead.form_name))}`);
  return chaves;
}

/** Chave usada no painel ao marcar um formulário (o id quando existe). */
export function chaveDoFormulario(form: { form_id: string | null; form_name: string | null }): string | null {
  if (limpar(form.form_id)) return `id:${limpar(form.form_id)}`;
  if (limpar(form.form_name)) return `nome:${normalizar(limpar(form.form_name))}`;
  return null;
}

/** Modelo do formulário do lead; sem modelo próprio, o padrão; nenhum ativo, null. */
export function escolherModelo(modelos: Modelo[], lead: Pick<LeadDoCorretor, "form_id" | "form_name">): Modelo | null {
  const chaves = new Set(chavesDoLead(lead));
  const ativos = modelos.filter((m) => m.ativo);
  const proprios = ativos
    .filter((m) => !m.padrao && m.formularios.some((f) => chaves.has(f.startsWith("nome:") ? `nome:${normalizar(f.slice(5))}` : f)))
    .sort((a, b) => String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? "")));
  return proprios[0] ?? ativos.find((m) => m.padrao) ?? null;
}

export function linhaParaModelo(row: Record<string, unknown>): Modelo {
  return {
    id: String(row.id),
    profile_id: String(row.profile_id),
    nome: String(row.nome ?? ""),
    padrao: row.padrao === true,
    formularios: Array.isArray(row.formularios) ? (row.formularios as unknown[]).map(String) : [],
    dados: (row.dados && typeof row.dados === "object" ? row.dados : {}) as Partial<DadosModelo>,
    bloco1: String(row.bloco1 ?? ""),
    bloco2: String(row.bloco2 ?? ""),
    ativo: row.ativo !== false,
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}
