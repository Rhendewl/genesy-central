// Central do WhatsApp — regras puras (sem banco, sem rede), usadas pelo servidor,
// pelo painel e pelos testes.

import type { WaConfig, WaDisparoAcoes, WaFiltros, WaGatilhoConfig, WaGatilhoTipo, WaMensagemOrigem, WaMidiaTipo, WaModeloStatus, WaPasso } from "./types";
import { WA_FILTROS_VAZIOS } from "./types";

/** A API oficial só aceita texto livre até 24h depois da última mensagem do lead. */
export const JANELA_MS = 24 * 60 * 60 * 1000;
/** Fortaleza não tem horário de verão: UTC-3 o ano todo. */
const FUSO_MS = -3 * 60 * 60 * 1000;
export const MAX_PASSOS = 8;
export const MAX_CORPO = 1024;
export const MAX_TENTATIVAS = 5;

export function janelaAberta(lastInboundAt: string | Date | null | undefined, agora: Date): boolean {
  if (!lastInboundAt) return false;
  const t = new Date(lastInboundAt).getTime();
  return Number.isFinite(t) && agora.getTime() - t < JANELA_MS;
}

/** Quanto falta para a janela fechar, em ms (0 se já fechou). */
export function janelaRestanteMs(lastInboundAt: string | Date | null | undefined, agora: Date): number {
  if (!lastInboundAt) return 0;
  const t = new Date(lastInboundAt).getTime();
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, t + JANELA_MS - agora.getTime());
}

function local(data: Date) {
  const l = new Date(data.getTime() + FUSO_MS);
  return { ano: l.getUTCFullYear(), mes: l.getUTCMonth(), dia: l.getUTCDate(), hora: l.getUTCHours(), minuto: l.getUTCMinutes(), semana: l.getUTCDay() };
}

function deLocal(ano: number, mes: number, dia: number, hora: number): Date {
  return new Date(Date.UTC(ano, mes, dia, hora, 0, 0) - FUSO_MS);
}

type Horario = Pick<WaConfig, "hora_inicio" | "hora_fim" | "envia_domingo">;

export function dentroDoHorario(config: Horario, agora: Date): boolean {
  const l = local(agora);
  if (!config.envia_domingo && l.semana === 0) return false;
  return l.hora >= config.hora_inicio && l.hora < config.hora_fim;
}

/** A própria data se já está no horário; senão, a próxima abertura. */
export function proximoHorario(config: Horario, agora: Date): Date {
  if (dentroDoHorario(config, agora)) return agora;
  const l = local(agora);
  let candidato = deLocal(l.ano, l.mes, l.dia, config.hora_inicio);
  if (candidato.getTime() <= agora.getTime()) candidato = deLocal(l.ano, l.mes, l.dia + 1, config.hora_inicio);
  for (let i = 0; i < 7 && !dentroDoHorario(config, candidato); i++) {
    const c = local(candidato);
    candidato = deLocal(c.ano, c.mes, c.dia + 1, config.hora_inicio);
  }
  return candidato;
}

export function inicioDoDiaLocal(agora: Date): Date {
  const l = local(agora);
  return deLocal(l.ano, l.mes, l.dia, 0);
}

export function primeiroNome(nome: string | null | undefined): string {
  const primeiro = String(nome ?? "").trim().split(/\s+/)[0] ?? "";
  if (!primeiro || /\d|@/.test(primeiro)) return "";
  return primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
}

export const VARIAVEIS = ["{nome}", "{primeiro_nome}", "{perfil}"] as const;

/** Troca as variáveis; a que não tem valor some junto com a vírgula e o espaço antes dela. */
export function renderizar(corpo: string, dados: { nome?: string | null; perfil?: string | null; horario?: string | null; link?: string | null }): string {
  const valores: Record<string, string> = {
    nome: primeiroNome(dados.nome) || "",
    primeiro_nome: primeiroNome(dados.nome) || "",
    perfil: String(dados.perfil ?? "").trim(),
    horario: String(dados.horario ?? "").trim(),
    link: String(dados.link ?? "").trim(),
  };
  return corpo
    .replace(/(,?\s?)\{(nome|primeiro_nome|perfil|horario|link)\}/g, (_tudo, antes: string, chave: string) => (valores[chave] ? `${antes}${valores[chave]}` : ""))
    .replace(/^[,\s]+/, "")
    .replace(/ +([,.!?])/g, "$1")
    .trim();
}

const COMANDOS_PARAR = new Set(["parar", "pare", "sair", "stop", "cancelar", "cancele", "descadastrar", "nao quero mais", "nao quero receber", "remover"]);

export function normalizarTexto(texto: string | null | undefined): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function pediuParaParar(texto: string | null | undefined): boolean {
  return COMANDOS_PARAR.has(normalizarTexto(texto));
}

export function contemPalavra(texto: string | null | undefined, palavras: string[] | undefined): boolean {
  const lista = (palavras ?? []).map(normalizarTexto).filter(Boolean);
  if (!lista.length) return true;
  const alvo = normalizarTexto(texto);
  return lista.some((p) => alvo.includes(p));
}

export function midiaTipoDoNome(nome: string | null | undefined): WaMidiaTipo | null {
  const ext = String(nome ?? "").toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (!ext) return null;
  if (["jpg", "jpeg", "png", "webp"].includes(ext)) return "imagem";
  if (["mp4", "3gp"].includes(ext)) return "video";
  if (["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt"].includes(ext)) return "documento";
  return null;
}

/** Limites de mídia da API oficial, em bytes. */
export const LIMITE_MIDIA: Record<WaMidiaTipo, number> = { imagem: 5 * 1024 * 1024, video: 16 * 1024 * 1024, documento: 100 * 1024 * 1024 };

/** Gatilhos que só disparam quando o lead acabou de escrever: a janela de 24h está aberta. */
export function gatilhoAbreJanela(tipo: WaGatilhoTipo): boolean {
  return tipo === "mensagem_recebida" || tipo === "fora_horario";
}

export type Decisao =
  | { acao: "enviar"; comoModelo: boolean }
  | { acao: "adiar"; para: Date; motivo: string }
  | { acao: "aguardar_aprovacao" }
  | { acao: "pular"; motivo: string }
  | { acao: "falhar"; motivo: string };

export interface ContextoEnvio {
  agora: Date;
  config: WaConfig;
  origem: WaMensagemOrigem;
  respeitarHorario: boolean;
  contato: { opt_out_at: string | null; last_inbound_at: string | null; assumido_por: string | null };
  /** Mensagens de disparo e automação já enviadas a este contato hoje. */
  enviadasHoje: number;
  /** null: a mensagem não tem modelo ligado. */
  modeloStatus: WaModeloStatus | null;
}

/**
 * O que fazer com uma mensagem da fila. A ordem importa: quem pediu para parar
 * nunca recebe; depois limite e horário; por último a regra da janela de 24h.
 */
export function decidirEnvio(ctx: ContextoEnvio): Decisao {
  if (ctx.contato.opt_out_at) return { acao: "pular", motivo: "Pediu para parar de receber" };
  // A resposta da IA é conversa: não entra no limite diário nem no horário de disparo.
  const automatica = ctx.origem === "disparo" || ctx.origem === "automacao";
  if ((ctx.origem === "automacao" || ctx.origem === "ia") && ctx.contato.assumido_por) return { acao: "pular", motivo: "Atendimento assumido por uma pessoa" };
  if (ctx.origem === "ia" && !janelaAberta(ctx.contato.last_inbound_at, ctx.agora)) return { acao: "pular", motivo: "A janela de 24h fechou antes da resposta" };
  if (automatica && ctx.enviadasHoje >= ctx.config.limite_contato_dia) {
    const amanha = proximoHorario(ctx.config, new Date(inicioDoDiaLocal(ctx.agora).getTime() + 24 * 60 * 60 * 1000));
    return { acao: "adiar", para: amanha, motivo: "Limite diário por contato" };
  }
  if (automatica && ctx.respeitarHorario && !dentroDoHorario(ctx.config, ctx.agora)) {
    return { acao: "adiar", para: proximoHorario(ctx.config, ctx.agora), motivo: "Fora do horário de envio" };
  }
  if (janelaAberta(ctx.contato.last_inbound_at, ctx.agora)) return { acao: "enviar", comoModelo: false };
  if (ctx.modeloStatus === "aprovado") return { acao: "enviar", comoModelo: true };
  if (ctx.modeloStatus === "recusado") return { acao: "falhar", motivo: "Modelo recusado pela Meta" };
  if (ctx.modeloStatus === "em_analise" || ctx.modeloStatus === "rascunho") return { acao: "aguardar_aprovacao" };
  return { acao: "falhar", motivo: "Fora da janela de 24h e sem modelo aprovado" };
}

export function atrasoDeNovaTentativaMs(tentativas: number): number {
  return Math.min(16, 2 ** Math.max(0, tentativas - 1)) * 60 * 1000;
}

const lista = (v: unknown, max = 200): string[] =>
  Array.isArray(v) ? Array.from(new Set(v.filter((i): i is string => typeof i === "string" && i.trim().length > 0).map((i) => i.trim()))).slice(0, max) : [];

export function normalizarFiltros(v: unknown): WaFiltros {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const filtros = { ...WA_FILTROS_VAZIOS };
  for (const chave of Object.keys(WA_FILTROS_VAZIOS) as (keyof WaFiltros)[]) filtros[chave] = lista(o[chave]);
  return filtros;
}

/**
 * Celular brasileiro cadastrado sem o nono dígito (55 + DDD + 8 números começando
 * de 6 a 9) ganha o 9. Só para número vindo do CRM: o que a Meta informa já vem certo.
 */
export function comNonoDigito(phone: string): string {
  return /^55\d{2}[6-9]\d{7}$/.test(phone) ? `${phone.slice(0, 4)}9${phone.slice(4)}` : phone;
}

/** Código da Meta para "não foi possível entregar": número sem WhatsApp, aparelho fora do ar há muito tempo ou bloqueio. */
export const META_NAO_ENTREGUE = 131026;
export const falhaDeEntrega = (codigo: number | null | undefined, motivo: string | null | undefined): boolean =>
  codigo === META_NAO_ENTREGUE || /undeliverable/i.test(motivo ?? "");

export type FalhaTipo = "sem_whatsapp" | "limite_marketing" | "experimento_meta" | "pulada" | "outra";
export interface FalhaExplicada {
  tipo: FalhaTipo;
  titulo: string;
  explicacao: string;
  o_que_fazer: string;
  /** Vale tentar de novo? "amanha": sim, em outro dia. "nao": repetir não muda o resultado. */
  reenviar: "amanha" | "agora" | "nao";
}

/** Traduz o erro da Meta (ou o motivo de ter pulado) em causa provável e próximo passo. */
export function explicarFalha(status: string, codigo: number | null | undefined, motivo: string | null | undefined): FalhaExplicada {
  const texto = motivo ?? "";
  if (status === "pulada" || status === "cancelada") {
    return { tipo: "pulada", titulo: "Não enviada pela plataforma", explicacao: texto || "A mensagem foi pulada pelas regras de envio.", o_que_fazer: "Nada a fazer: a regra protegeu o contato (pediu para parar, atendimento assumido ou limite do dia).", reenviar: "nao" };
  }
  if (falhaDeEntrega(codigo, texto)) {
    return { tipo: "sem_whatsapp", titulo: "Número não recebeu", explicacao: "A Meta não conseguiu entregar. O mais comum é o número não ter WhatsApp ou ter sido digitado errado; às vezes é aparelho desligado há dias.", o_que_fazer: "Tente de novo amanhã. Se falhar em outro dia, o lead vai sozinho para a etapa \"Número errado\".", reenviar: "amanha" };
  }
  if (codigo === 131049 || /healthy ecosystem/i.test(texto)) {
    return { tipo: "limite_marketing", titulo: "Limite de marketing da Meta", explicacao: "Esta pessoa já recebeu mensagens de marketing demais de outras empresas e a Meta segurou a sua. O número é válido.", o_que_fazer: "Tente de novo amanhã ou depois. Não adianta repetir no mesmo dia.", reenviar: "amanha" };
  }
  if (codigo === 130472 || /part of an experiment/i.test(texto)) {
    return { tipo: "experimento_meta", titulo: "Bloqueada por um teste da Meta", explicacao: "A Meta deixa uma pequena parte dos números sem receber marketing de empresas, como teste dela. O número é válido.", o_que_fazer: "Repetir o disparo não resolve. Só dá para falar com este lead se ele escrever primeiro, ou por ligação.", reenviar: "nao" };
  }
  return { tipo: "outra", titulo: "Falha no envio", explicacao: texto || "A Meta recusou a mensagem sem dizer o motivo.", o_que_fazer: "Vale tentar de novo. Se repetir, me mande o motivo que aparece aqui.", reenviar: "agora" };
}

/** Em quantos dias diferentes (horário de Fortaleza) houve falha de entrega. */
export function diasComFalha(datas: (string | Date)[]): number {
  return new Set(datas.map((d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" }))).size;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ações do disparo no CRM. O que vier inválido vira "sem ação". */
export function normalizarAcoesDoDisparo(v: unknown): WaDisparoAcoes {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const etapa = typeof o.mover_para_stage_id === "string" && UUID_RE.test(o.mover_para_stage_id) ? o.mover_para_stage_id : null;
  const l = (o.lembrete && typeof o.lembrete === "object" ? o.lembrete : null) as Record<string, unknown> | null;
  const titulo = String(l?.titulo ?? "").trim().slice(0, 160);
  const quando = new Date(String(l?.quando ?? ""));
  const lembrete = l && titulo && Number.isFinite(quando.getTime()) ? { titulo, quando: quando.toISOString() } : null;
  const etiqueta = typeof o.etiqueta === "string" && o.etiqueta.trim() ? o.etiqueta.trim().slice(0, 60) : null;
  return { mover_para_stage_id: etapa, lembrete, etiqueta };
}

export const disparoTemAcoes = (a: WaDisparoAcoes): boolean => Boolean(a.mover_para_stage_id || a.lembrete || a.etiqueta);

export function filtrosVazios(f: WaFiltros): boolean {
  return (Object.keys(f) as (keyof WaFiltros)[]).every((k) => f[k].length === 0);
}

export function normalizarGatilhoConfig(tipo: WaGatilhoTipo, v: unknown): WaGatilhoConfig {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  switch (tipo) {
    case "lead_novo":
      return { pipeline_ids: lista(o.pipeline_ids), origens: lista(o.origens), perfis: lista(o.perfis) };
    case "entrou_etapa":
      return { stage_ids: lista(o.stage_ids) };
    case "tag_adicionada":
      return { tag_ids: lista(o.tag_ids) };
    case "mensagem_recebida":
      return { palavras: lista(o.palavras, 50).map((p) => p.slice(0, 80)) };
    case "sem_resposta": {
      const dias = Math.round(Number(o.dias));
      return { dias: Number.isFinite(dias) ? Math.min(60, Math.max(1, dias)) : 7, stage_ids: lista(o.stage_ids) };
    }
    case "fora_horario":
      return {};
  }
}

const MIDIAS: WaMidiaTipo[] = ["imagem", "video", "documento"];

export function normalizarMidia(o: Record<string, unknown>) {
  const url = typeof o.midia_url === "string" && /^https:\/\//.test(o.midia_url) ? o.midia_url.slice(0, 1000) : null;
  const tipo = MIDIAS.includes(o.midia_tipo as WaMidiaTipo) ? (o.midia_tipo as WaMidiaTipo) : null;
  if (!url || !tipo) return { midia_tipo: null, midia_url: null, midia_nome: null };
  return { midia_tipo: tipo, midia_url: url, midia_nome: typeof o.midia_nome === "string" ? o.midia_nome.slice(0, 200) : null };
}

export function normalizarPassos(v: unknown): WaPasso[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, MAX_PASSOS).map((item, i) => {
    const o = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const atraso = Math.round(Number(o.atraso_minutos));
    return {
      id: typeof o.id === "string" && o.id ? o.id.slice(0, 40) : `p${i + 1}`,
      corpo: String(o.corpo ?? "").slice(0, MAX_CORPO),
      atraso_minutos: Number.isFinite(atraso) ? Math.min(60 * 24 * 30, Math.max(0, atraso)) : 0,
      respeitar_horario: o.respeitar_horario !== false,
      modelo_id: typeof o.modelo_id === "string" && o.modelo_id ? o.modelo_id : null,
      ...normalizarMidia(o),
    };
  });
}

/** Pendências que impedem ativar uma automação (rascunho pode ser salvo com elas). */
export function pendenciasDaAutomacao(a: { nome: string; gatilho_tipo: WaGatilhoTipo; gatilho_config: WaGatilhoConfig; passos: WaPasso[] }): string[] {
  const p: string[] = [];
  if (!a.nome.trim()) p.push("Dê um nome à automação");
  if (!a.passos.length) p.push("Adicione ao menos uma mensagem");
  a.passos.forEach((passo, i) => {
    if (!passo.corpo.trim() && !passo.midia_url) p.push(`A mensagem ${i + 1} está vazia`);
  });
  if (a.gatilho_tipo === "entrou_etapa" && !a.gatilho_config.stage_ids?.length) p.push("Escolha a etapa do gatilho");
  if (a.gatilho_tipo === "tag_adicionada" && !a.gatilho_config.tag_ids?.length) p.push("Escolha a etiqueta do gatilho");
  if (a.gatilho_tipo === "lead_novo" && !a.gatilho_config.pipeline_ids?.length && !a.gatilho_config.origens?.length) {
    p.push("Escolha a origem ou o pipeline do lead novo");
  }
  return p;
}

export function atrasoLegivel(minutos: number): string {
  if (minutos <= 0) return "na hora";
  if (minutos < 60) return `${minutos} min depois`;
  if (minutos < 60 * 24) {
    const h = Math.round(minutos / 60);
    return `${h} h depois`;
  }
  const d = Math.round(minutos / (60 * 24));
  return d === 1 ? "no dia seguinte" : `${d} dias depois`;
}

/** Automações que já vêm prontas para ajustar e ativar. */
export const AUTOMACOES_PRONTAS: { chave: string; nome: string; descricao: string; gatilho_tipo: WaGatilhoTipo; gatilho_config: WaGatilhoConfig; passos: Omit<WaPasso, "id" | "modelo_id" | "midia_tipo" | "midia_url" | "midia_nome">[] }[] = [
  {
    chave: "isca_digital",
    nome: "Material da isca digital",
    descricao: "Lead novo recebe, numa mensagem só, o material e uma pergunta para abrir a conversa. Sem lembrete.",
    gatilho_tipo: "lead_novo",
    gatilho_config: { origens: [], pipeline_ids: [], perfis: [] },
    passos: [
      { corpo: "Oi, {nome}! Você pediu o nosso material, então tá aqui pra você já abrir. Me conta uma coisa: há quanto tempo você atua no mercado imobiliário e como o Instagram entra hoje na sua captação de clientes?", atraso_minutos: 0, respeitar_horario: false },
    ],
  },
  {
    chave: "saudacao_formulario",
    nome: "Saudação de formulário",
    descricao: "Lead de formulário recebe uma saudação em 1 min e uma pergunta de qualificação.",
    gatilho_tipo: "lead_novo",
    gatilho_config: { origens: [], pipeline_ids: [], perfis: [] },
    passos: [
      { corpo: "Oi, {nome}! Recebi o seu cadastro agora há pouco. Posso te fazer uma pergunta rápida pra entender o que você procura?", atraso_minutos: 1, respeitar_horario: true },
    ],
  },
  {
    chave: "visita_agendada",
    nome: "Confirmação de visita ou reunião",
    descricao: "Ao entrar na etapa de agendamento, confirma na hora e lembra na véspera.",
    gatilho_tipo: "entrou_etapa",
    gatilho_config: { stage_ids: [] },
    passos: [
      { corpo: "Oi, {nome}! Sua visita está agendada. Qualquer imprevisto, me avise por aqui.", atraso_minutos: 0, respeitar_horario: true },
      { corpo: "Oi, {nome}! Passando para lembrar do nosso horário. Está confirmado?", atraso_minutos: 60 * 24, respeitar_horario: true },
    ],
  },
  {
    chave: "documentacao",
    nome: "Documentação pendente",
    descricao: "Ao entrar na etapa, envia a lista de documentos e lembra em 2 dias.",
    gatilho_tipo: "entrou_etapa",
    gatilho_config: { stage_ids: [] },
    passos: [
      { corpo: "Oi, {nome}! Para seguirmos preciso destes documentos: [LISTA DE DOCUMENTOS]. Pode me enviar por aqui.", atraso_minutos: 0, respeitar_horario: true },
      { corpo: "Oi, {nome}! Conseguiu separar os documentos? Se precisar de ajuda com algum, me fala.", atraso_minutos: 60 * 24 * 2, respeitar_horario: true },
    ],
  },
  {
    chave: "retomada",
    nome: "Reativação a cada 10 dias",
    descricao: "Quem recebeu mensagem e não respondeu é chamado de novo 10 dias depois e, se seguir em silêncio, mais uma vez após outros 10. Para assim que a pessoa responde.",
    gatilho_tipo: "sem_resposta",
    gatilho_config: { dias: 10, stage_ids: [] },
    passos: [
      { corpo: "Oi, {nome}! Passando para saber se você conseguiu ver o material que te mandei. Ficou alguma dúvida?", atraso_minutos: 0, respeitar_horario: true },
      { corpo: "Oi, {nome}! Ainda faz sentido conversarmos sobre a sua captação de clientes? Se preferir, é só me dizer o melhor horário.", atraso_minutos: 60 * 24 * 10, respeitar_horario: true },
    ],
  },
  {
    chave: "ausencia",
    nome: "Saudação fora do horário",
    descricao: "Quem escreve fora do horário recebe um aviso de quando será atendido.",
    gatilho_tipo: "fora_horario",
    gatilho_config: {},
    passos: [{ corpo: "Oi, {nome}! Recebi sua mensagem. Nosso atendimento volta no próximo horário comercial e eu te respondo por aqui.", atraso_minutos: 0, respeitar_horario: false }],
  },
];
