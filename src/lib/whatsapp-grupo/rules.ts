// Regras puras da aba Grupo da Central do WhatsApp (sem banco, testáveis).
// O grupo recebe postagens agendadas pelo AstraCalls; aqui ficam a validação,
// o relógio de Fortaleza, a sala aberta e as boas-vindas em lote.

export const FUSO_GRUPO = "America/Fortaleza";
export const MAX_TEXTO_GRUPO = 4000;
export const MAX_PERGUNTA = 255;
export const MAX_OPCAO = 100;
export const MAX_TENTATIVAS = 3;
/** Blocos por sequência e pausa entre eles (parece alguém digitando, não uma rajada). */
export const MAX_BLOCOS = 15;
export const INTERVALO_SEQUENCIA_MS = 3000;
/** A partir daqui o WhatsApp costuma cortar a mensagem com "Ler mais" (varia com a tela). */
export const LIMITE_LER_MAIS = 500;
/** Texto com parágrafos e mais que isto já ganha o atalho de dividir em blocos. */
export const SUGERIR_DIVISAO = 280;

export const TIPOS_POST = ["texto", "imagem", "enquete", "evento"] as const;
export type TipoPost = (typeof TIPOS_POST)[number];
export const STATUS_POST = ["rascunho", "agendada", "enviando", "enviada", "falhou", "cancelada"] as const;
export type StatusPost = (typeof STATUS_POST)[number];

export interface GrupoConfig {
  grupo_jid: string | null;
  grupo_nome: string | null;
  ativo: boolean;
  sala_ativa: boolean;
  sala_dia: number;
  sala_inicio_min: number;
  sala_fim_min: number;
  sala_msg_abrir: string;
  sala_msg_fechar: string;
  sala_aberta_em: string | null;
  boas_vindas_ativa: boolean;
  boas_vindas_hora: number;
  boas_vindas_texto: string;
  boas_vindas_ultima: string | null;
  ultimo_erro: string | null;
  ultimo_erro_em: string | null;
}

export const SALA_MSG_ABRIR_PADRAO = "*A sala está aberta até as {fim}.* 🟢\n\nPode mandar sua dúvida sobre anúncio, atendimento ou visita. Eu respondo por aqui.";
export const SALA_MSG_FECHAR_PADRAO = "Sala fechada por hoje. Obrigado por quem participou! Semana que vem tem de novo.";
export const BOAS_VINDAS_PADRAO =
  "Boas-vindas a quem chegou: {mencoes} 👋\n\nAqui eu compartilho, todo dia útil, o que funciona em anúncio e atendimento no mercado imobiliário.\n\nQuando a sala abrir, se apresenta em uma mensagem: nome, cidade, se é corretor, imobiliária ou construtora, e o seu maior desafio de vendas hoje.\n\nAs regras e os materiais estão na mensagem fixada.";

export const GRUPO_CONFIG_PADRAO: GrupoConfig = {
  grupo_jid: null,
  grupo_nome: null,
  ativo: false,
  sala_ativa: false,
  sala_dia: 4,
  sala_inicio_min: 19 * 60,
  sala_fim_min: 20 * 60,
  sala_msg_abrir: SALA_MSG_ABRIR_PADRAO,
  sala_msg_fechar: SALA_MSG_FECHAR_PADRAO,
  sala_aberta_em: null,
  boas_vindas_ativa: false,
  boas_vindas_hora: 10,
  boas_vindas_texto: BOAS_VINDAS_PADRAO,
  boas_vindas_ultima: null,
  ultimo_erro: null,
  ultimo_erro_em: null,
};

export interface GrupoPost {
  id: string;
  tipo: TipoPost;
  titulo: string;
  texto: string;
  imagem_url: string | null;
  enquete_opcoes: string[] | null;
  enquete_multipla: boolean;
  evento_nome: string | null;
  evento_inicio: string | null;
  evento_fim: string | null;
  evento_link: string | null;
  evento_local: string | null;
  agendada_para: string;
  status: StatusPost;
  tentativas: number;
  erro: string | null;
  mensagem_id: string | null;
  enviada_em: string | null;
  origem: "manual" | "claude";
  created_at: string;
  sequencia_id: string | null;
  sequencia_ordem: number;
  evento_link_agenda: boolean;
}

export const POST_COLUNAS =
  "id, tipo, titulo, texto, imagem_url, enquete_opcoes, enquete_multipla, evento_nome, evento_inicio, evento_fim, evento_link, evento_local, evento_link_agenda, agendada_para, status, tentativas, erro, mensagem_id, enviada_em, origem, created_at, sequencia_id, sequencia_ordem";
export const CONFIG_COLUNAS =
  "grupo_jid, grupo_nome, ativo, sala_ativa, sala_dia, sala_inicio_min, sala_fim_min, sala_msg_abrir, sala_msg_fechar, sala_aberta_em, boas_vindas_ativa, boas_vindas_hora, boas_vindas_texto, boas_vindas_ultima, ultimo_erro, ultimo_erro_em";

export class ErroGrupo extends Error {}

export function linhaParaGrupoConfig(row: Record<string, unknown> | null | undefined): GrupoConfig {
  if (!row) return { ...GRUPO_CONFIG_PADRAO };
  const n = (v: unknown, padrao: number) => (Number.isFinite(Number(v)) ? Number(v) : padrao);
  const t = (v: unknown, padrao: string) => (typeof v === "string" && v.trim() ? v : padrao);
  return {
    grupo_jid: (row.grupo_jid as string | null) || null,
    grupo_nome: (row.grupo_nome as string | null) || null,
    ativo: row.ativo === true,
    sala_ativa: row.sala_ativa === true,
    sala_dia: n(row.sala_dia, GRUPO_CONFIG_PADRAO.sala_dia),
    sala_inicio_min: n(row.sala_inicio_min, GRUPO_CONFIG_PADRAO.sala_inicio_min),
    sala_fim_min: n(row.sala_fim_min, GRUPO_CONFIG_PADRAO.sala_fim_min),
    sala_msg_abrir: t(row.sala_msg_abrir, SALA_MSG_ABRIR_PADRAO),
    sala_msg_fechar: t(row.sala_msg_fechar, SALA_MSG_FECHAR_PADRAO),
    sala_aberta_em: (row.sala_aberta_em as string | null) || null,
    boas_vindas_ativa: row.boas_vindas_ativa === true,
    boas_vindas_hora: n(row.boas_vindas_hora, GRUPO_CONFIG_PADRAO.boas_vindas_hora),
    boas_vindas_texto: t(row.boas_vindas_texto, BOAS_VINDAS_PADRAO),
    boas_vindas_ultima: (row.boas_vindas_ultima as string | null) || null,
    ultimo_erro: (row.ultimo_erro as string | null) || null,
    ultimo_erro_em: (row.ultimo_erro_em as string | null) || null,
  };
}

export function linhaParaPost(row: Record<string, unknown>): GrupoPost {
  const opcoes = Array.isArray(row.enquete_opcoes) ? (row.enquete_opcoes as unknown[]).map(String) : null;
  return {
    ...(row as unknown as GrupoPost),
    enquete_opcoes: opcoes,
    enquete_multipla: row.enquete_multipla === true,
    sequencia_id: (row.sequencia_id as string | null) ?? null,
    sequencia_ordem: Number(row.sequencia_ordem ?? 0),
    evento_link_agenda: row.evento_link_agenda !== false,
  };
}

/** Dia da semana (0 = domingo), minutos desde 0h e data (AAAA-MM-DD) em Fortaleza. */
export function relogioLocal(agora: Date): { dia: number; minutos: number; data: string } {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: FUSO_GRUPO, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(agora)
      .map((p) => [p.type, p.value]),
  );
  const dias = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    dia: dias.indexOf(partes.weekday),
    minutos: Number(partes.hour) * 60 + Number(partes.minute),
    data: `${partes.year}-${partes.month}-${partes.day}`,
  };
}

export function horaTexto(minutos: number): string {
  const h = Math.floor(minutos / 60) % 24;
  const m = minutos % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

/** A sala deve estar aberta agora? (dia e horário de Fortaleza) */
export function salaDeveEstarAberta(config: Pick<GrupoConfig, "sala_ativa" | "sala_dia" | "sala_inicio_min" | "sala_fim_min">, agora: Date): boolean {
  if (!config.sala_ativa) return false;
  const { dia, minutos } = relogioLocal(agora);
  return dia === config.sala_dia && minutos >= config.sala_inicio_min && minutos < config.sala_fim_min;
}

export function mensagemDaSala(modelo: string, config: Pick<GrupoConfig, "sala_inicio_min" | "sala_fim_min">): string {
  return modelo.replaceAll("{inicio}", horaTexto(config.sala_inicio_min)).replaceAll("{fim}", horaTexto(config.sala_fim_min)).trim();
}

export interface Participante { chave: string; mencao: string | null; admin: boolean }

/** Normaliza o que o AstraCalls devolve. A chave é estável (LID, JID ou telefone). */
export function normalizarParticipantes(lista: unknown[]): Participante[] {
  const vistos = new Set<string>();
  const out: Participante[] = [];
  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    const p = item as Record<string, unknown>;
    const lid = typeof p.lid === "string" ? p.lid : "";
    const jid = typeof p.jid === "string" ? p.jid : "";
    const phone = typeof p.phone === "string" ? p.phone.replace(/\D/g, "") : "";
    const chave = lid || jid || phone;
    if (!chave || vistos.has(chave)) continue;
    vistos.add(chave);
    // Para mencionar: o telefone; sem telefone, os dígitos do LID (como o AstraCalls pede).
    const digitos = phone || lid.split("@")[0].replace(/\D/g, "");
    const admin = p.admin === true || p.admin === "admin" || p.admin === "superadmin" || p.isAdmin === true || p.isSuperAdmin === true;
    out.push({ chave, mencao: digitos.length >= 8 ? digitos : null, admin });
  }
  return out;
}

/** Quem entrou desde a última olhada. Sem lista anterior, ninguém é "novo" (primeira leitura só guarda a base). */
export function novosParticipantes(vistosAntes: string[] | null, atuais: Participante[]): Participante[] {
  if (!vistosAntes) return [];
  const antes = new Set(vistosAntes);
  return atuais.filter((p) => !p.admin && !antes.has(p.chave));
}

/** Troca {mencoes} pelos @ de quem entrou. Sem a variável, as menções vão na primeira linha. */
export function textoBoasVindas(modelo: string, novos: Participante[]): string | null {
  const mencoes = novos.map((p) => p.mencao).filter((m): m is string => Boolean(m)).map((m) => `@${m}`);
  if (!novos.length) return null;
  const lista = mencoes.length ? mencoes.join(" ") : "quem chegou";
  const texto = modelo.includes("{mencoes}") ? modelo.replaceAll("{mencoes}", lista) : `${lista}\n\n${modelo}`;
  return texto.trim().slice(0, MAX_TEXTO_GRUPO);
}

/** Uma boa-vindas por dia, a partir da hora escolhida (Fortaleza). */
export function horaDasBoasVindas(config: Pick<GrupoConfig, "boas_vindas_ativa" | "boas_vindas_hora" | "boas_vindas_ultima">, agora: Date): boolean {
  if (!config.boas_vindas_ativa) return false;
  const { minutos, data } = relogioLocal(agora);
  return minutos >= config.boas_vindas_hora * 60 && config.boas_vindas_ultima !== data;
}

const URL_OK = /^https:\/\/\S+$/i;

function texto(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/\r\n/g, "\n").slice(0, max) : "";
}
function data(v: unknown, campo: string, obrigatoria: boolean): string | null {
  if (v === undefined || v === null || v === "") {
    if (obrigatoria) throw new ErroGrupo(`Informe ${campo}.`);
    return null;
  }
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) throw new ErroGrupo(`${campo} não é uma data válida.`);
  return d.toISOString();
}

export interface PostEntrada {
  tipo: TipoPost;
  titulo: string;
  texto: string;
  imagem_url: string | null;
  enquete_opcoes: string[] | null;
  enquete_multipla: boolean;
  evento_nome: string | null;
  evento_inicio: string | null;
  evento_fim: string | null;
  evento_link: string | null;
  evento_local: string | null;
  evento_link_agenda: boolean;
  agendada_para: string;
  status: "rascunho" | "agendada";
}

/** Valida o que vem do painel ou do conector e devolve as colunas a gravar. */
export function validarPost(body: Record<string, unknown>): PostEntrada {
  const tipo = String(body.tipo ?? "texto") as TipoPost;
  if (!TIPOS_POST.includes(tipo)) throw new ErroGrupo('"tipo" precisa ser texto, imagem, enquete ou evento.');
  const titulo = texto(body.titulo, 80).trim();
  const corpo = texto(body.texto, MAX_TEXTO_GRUPO);
  const agendada = data(body.agendada_para, "a data e a hora da postagem", true) as string;
  const status = body.status === "rascunho" ? "rascunho" : "agendada";
  const base: PostEntrada = {
    tipo, titulo, texto: corpo, imagem_url: null, enquete_opcoes: null, enquete_multipla: false,
    evento_nome: null, evento_inicio: null, evento_fim: null, evento_link: null, evento_local: null, evento_link_agenda: false,
    agendada_para: agendada, status,
  };
  if (tipo === "texto") {
    if (!corpo.trim()) throw new ErroGrupo("Escreva o texto da postagem.");
    return base;
  }
  if (tipo === "imagem") {
    const url = texto(body.imagem_url, 2000).trim();
    if (!URL_OK.test(url)) throw new ErroGrupo("Anexe a imagem (endereço https).");
    return { ...base, imagem_url: url };
  }
  if (tipo === "enquete") {
    const pergunta = corpo.trim();
    if (!pergunta) throw new ErroGrupo("Escreva a pergunta da enquete.");
    if (pergunta.length > MAX_PERGUNTA) throw new ErroGrupo(`A pergunta da enquete passa de ${MAX_PERGUNTA} caracteres.`);
    const bruto = Array.isArray(body.enquete_opcoes) ? body.enquete_opcoes : [];
    const opcoes = bruto.map((o) => String(o ?? "").trim()).filter(Boolean);
    if (opcoes.length < 2 || opcoes.length > 12) throw new ErroGrupo("A enquete precisa de 2 a 12 opções.");
    if (opcoes.some((o) => o.length > MAX_OPCAO)) throw new ErroGrupo(`Cada opção pode ter até ${MAX_OPCAO} caracteres.`);
    if (new Set(opcoes.map((o) => o.toLowerCase())).size !== opcoes.length) throw new ErroGrupo("A enquete tem opções repetidas.");
    return { ...base, texto: pergunta, enquete_opcoes: opcoes, enquete_multipla: body.enquete_multipla === true };
  }
  const nome = texto(body.evento_nome, 120).trim();
  if (!nome) throw new ErroGrupo("Dê um nome ao evento.");
  const inicio = data(body.evento_inicio, "o início do evento", true) as string;
  const fim = data(body.evento_fim, "o fim do evento", false);
  if (fim && new Date(fim) <= new Date(inicio)) throw new ErroGrupo("O fim do evento precisa ser depois do início.");
  const link = texto(body.evento_link, 500).trim();
  if (link && !URL_OK.test(link)) throw new ErroGrupo("O link do evento precisa começar com https://");
  return {
    ...base, evento_nome: nome, evento_inicio: inicio, evento_fim: fim, evento_link: link || null,
    evento_local: texto(body.evento_local, 200).trim() || null, evento_link_agenda: body.evento_link_agenda !== false,
  };
}

/** Depois de uma falha: volta para a fila em 5 min, até MAX_TENTATIVAS. */
export function depoisDaFalha(tentativas: number, agora: Date): { status: StatusPost; agendada_para?: string } {
  if (tentativas >= MAX_TENTATIVAS) return { status: "falhou" };
  return { status: "agendada", agendada_para: new Date(agora.getTime() + 5 * 60_000).toISOString() };
}

/**
 * Sequência: blocos que saem juntos, em ordem, na mesma data. Recebe
 * { agendada_para, status, titulo, blocos: [{ tipo, texto, ... }] }.
 */
export function validarSequencia(body: Record<string, unknown>): PostEntrada[] {
  const blocos = Array.isArray(body.blocos) ? (body.blocos as Record<string, unknown>[]) : [];
  if (blocos.length < 1) throw new ErroGrupo("Adicione ao menos um bloco.");
  if (blocos.length > MAX_BLOCOS) throw new ErroGrupo(`Uma sequência tem no máximo ${MAX_BLOCOS} blocos.`);
  const comum = { agendada_para: body.agendada_para, status: body.status, titulo: body.titulo };
  return blocos.map((b, i) => {
    try {
      return validarPost({ ...b, ...comum });
    } catch (e) {
      if (e instanceof ErroGrupo && blocos.length > 1) throw new ErroGrupo(`Bloco ${i + 1}: ${e.message}`);
      throw e;
    }
  });
}

/** Quebra um texto longo em blocos pelos parágrafos (linhas em branco). */
export function dividirEmBlocos(texto: string): string[] {
  const partes = texto.replace(/\r\n/g, "\n").split(/\n[ \t]*\n+/).map((t) => t.trim()).filter(Boolean);
  // Título solto (uma linha curta) vai junto com o parágrafo seguinte.
  const blocos: string[] = [];
  for (let i = 0; i < partes.length; i++) {
    const titulo = !partes[i].includes("\n") && partes[i].length <= 80 && i < partes.length - 1;
    if (titulo) {
      blocos.push(`${partes[i]}\n\n${partes[i + 1]}`);
      i++;
    } else {
      blocos.push(partes[i]);
    }
  }
  return blocos;
}

const carimboUtc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Link "adicionar à agenda" do Google Agenda (abre no celular e no computador). */
export function linkGoogleAgenda(post: Pick<GrupoPost, "evento_nome" | "evento_inicio" | "evento_fim" | "texto" | "evento_link" | "evento_local">): string | null {
  if (!post.evento_inicio || !post.evento_nome) return null;
  const fim = post.evento_fim ?? new Date(new Date(post.evento_inicio).getTime() + 3600_000).toISOString();
  const detalhes = [post.texto, post.evento_link].filter(Boolean).join("\n\n");
  const q = new URLSearchParams({ action: "TEMPLATE", text: post.evento_nome, dates: `${carimboUtc(post.evento_inicio)}/${carimboUtc(fim)}` });
  if (detalhes) q.set("details", detalhes);
  const local = post.evento_local || post.evento_link;
  if (local) q.set("location", local);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** Texto que sai logo depois do evento nativo, com data e o link da agenda. */
export function textoConviteAgenda(post: Pick<GrupoPost, "evento_nome" | "evento_inicio" | "evento_fim" | "texto" | "evento_link" | "evento_local">): string | null {
  const link = linkGoogleAgenda(post);
  if (!link || !post.evento_inicio) return null;
  const d = new Date(post.evento_inicio);
  const dia = d.toLocaleDateString("pt-BR", { timeZone: FUSO_GRUPO, weekday: "long", day: "2-digit", month: "2-digit" });
  const hora = d.toLocaleTimeString("pt-BR", { timeZone: FUSO_GRUPO, hour: "2-digit", minute: "2-digit" });
  const quando = `${dia.charAt(0).toUpperCase()}${dia.slice(1)}, às ${hora}`;
  const linhas = [`📅 *${post.evento_nome}*`, quando, "", `Adicionar à agenda: ${link}`];
  if (post.evento_link) linhas.push(`Link para entrar: ${post.evento_link}`);
  return linhas.join("\n");
}
