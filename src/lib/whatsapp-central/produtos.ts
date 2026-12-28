// Central do WhatsApp — produtos que a IA vende além do serviço mensal. Regras
// puras: o cadastro, o texto que entra nas instruções e em qual linha a conversa está.
import { normalizarAgendaConfig, type WaAgendaConfig, type WaHorarios } from "./agenda";

/** Mensagem que sai sozinha antes da chamada. modelo_id: o modelo aprovado pela Meta, para quando a janela de 24h está fechada. */
export interface WaLembrete { minutos_antes: number; corpo: string; modelo_id: string | null }

export const LEMBRETE_OPCOES: [number, string][] = [[2880, "2 dias antes"], [1440, "1 dia antes"], [120, "2 horas antes"], [60, "1 hora antes"], [30, "30 minutos antes"], [15, "15 minutos antes"], [5, "5 minutos antes"]];
export const MAX_LEMBRETES = 5;
export const quandoDoLembrete = (minutos: number) => LEMBRETE_OPCOES.find(([m]) => m === minutos)?.[1] ?? `${minutos} minutos antes`;

/** Onde está o pagamento do produto que o contato aceitou (só para produto com pagamento antes de marcar). */
export type WaIaPagamento = "aguardando_comprovante" | "em_validacao" | "nao_localizado" | "confirmado";
export const PAGAMENTOS: WaIaPagamento[] = ["aguardando_comprovante", "em_validacao", "nao_localizado", "confirmado"];
export const lerPagamento = (v: unknown): WaIaPagamento | null => (PAGAMENTOS.includes(v as WaIaPagamento) ? (v as WaIaPagamento) : null);

export interface WaIaProduto {
  id: string;
  nome: string;
  o_que_e: string;
  entrega: string;
  preco: string;
  para_quem: string;
  conducao: string;
  nao_dizer: string;
  mensagem_pagamento: string;
  oferecer_a_nao_qualificado: boolean;
  ativo: boolean;
  agenda_ativa: boolean;
  agenda_id: string | null;
  reuniao_minutos: number;
  antecedencia_horas: number;
  horarios: WaHorarios;
  stage_agendado_id: string | null;
  /** O lead paga e manda o comprovante; uma pessoa confirma; só então a IA marca o horário. */
  pagamento_antes: boolean;
  lembretes: WaLembrete[];
  /** Valor do negócio, em reais, gravado no lead do CRM quando a venda fecha. 0 = não gravar. */
  valor: number;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown, max: number) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
const uuid = (v: unknown) => (typeof v === "string" && UUID_RE.test(v) ? v : null);

/** Lembretes válidos, do mais distante para o mais próximo da chamada, um por momento. */
export function normalizarLembretes(v: unknown): WaLembrete[] {
  const vistos = new Set<number>();
  const lista: WaLembrete[] = [];
  for (const item of Array.isArray(v) ? v : []) {
    const o = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const minutos = Math.round(Number(o.minutos_antes));
    const corpo = texto(o.corpo, 900);
    if (!Number.isFinite(minutos) || minutos < 1 || minutos > 10080 || !corpo || vistos.has(minutos)) continue;
    vistos.add(minutos);
    lista.push({ minutos_antes: minutos, corpo, modelo_id: uuid(o.modelo_id) });
  }
  return lista.sort((a, b) => b.minutos_antes - a.minutos_antes).slice(0, MAX_LEMBRETES);
}

/** Texto entre colchetes em maiúsculas, como [CHAVE PIX]: um espaço que ainda falta preencher. */
const MARCADOR_RE = /\[[A-ZÀ-Ú][A-ZÀ-Ú ]{3,}\]/;

/** A mensagem de pagamento pode ser enviada ao lead: tem texto e nenhum espaço por preencher. */
export function pagamentoPronto(p: Pick<WaIaProduto, "mensagem_pagamento">): boolean {
  return Boolean(p.mensagem_pagamento) && !MARCADOR_RE.test(p.mensagem_pagamento);
}

/** O que veio da tela ou do banco, dentro dos limites. O id é o do banco, nunca o do corpo do pedido. */
export function normalizarProduto(v: unknown, id = ""): WaIaProduto {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const agenda = normalizarAgendaConfig({ reuniao_minutos: o.reuniao_minutos, antecedencia_horas: o.antecedencia_horas, horarios: o.horarios });
  return {
    id: id || String(o.id ?? ""),
    nome: texto(o.nome, 80),
    o_que_e: texto(o.o_que_e, 1500),
    entrega: texto(o.entrega, 1500),
    preco: texto(o.preco, 300),
    para_quem: texto(o.para_quem, 600),
    conducao: texto(o.conducao, 3000),
    nao_dizer: texto(o.nao_dizer, 1000),
    mensagem_pagamento: texto(o.mensagem_pagamento, 1500),
    oferecer_a_nao_qualificado: o.oferecer_a_nao_qualificado === true,
    ativo: o.ativo !== false,
    agenda_ativa: o.agenda_ativa === true,
    agenda_id: uuid(o.agenda_id),
    reuniao_minutos: agenda.reuniao_minutos,
    antecedencia_horas: agenda.antecedencia_horas,
    horarios: agenda.horarios,
    stage_agendado_id: uuid(o.stage_agendado_id),
    pagamento_antes: o.pagamento_antes === true,
    lembretes: normalizarLembretes(o.lembretes),
    valor: Math.min(10_000_000, Math.max(0, Math.round((Number(o.valor) || 0) * 100) / 100)),
  };
}

/** O que funciona pela metade no cadastro: o produto é vendido, mas uma parte fica com a equipe. */
export function avisosDoProduto(p: WaIaProduto): string[] {
  return [
    p.pagamento_antes && !pagamentoPronto(p) ? "A mensagem de pagamento está vazia ou com um espaço entre colchetes por preencher: quem aceitar é passado para a equipe, sem receber os dados de pagamento." : "",
    !p.pagamento_antes && p.mensagem_pagamento && !pagamentoPronto(p) ? "A mensagem de pagamento tem um espaço entre colchetes por preencher e não será enviada." : "",
    p.lembretes.length && !p.agenda_ativa ? "Os lembretes só saem para chamadas que a IA marca: ligue a agenda do produto." : "",
    p.lembretes.some((l) => !l.modelo_id) ? "Há lembrete sem modelo aprovado pela Meta: ele só chega se o lead tiver escrito nas 24 horas anteriores." : "",
  ].filter(Boolean);
}

/** As regras de horário do produto no formato que o cálculo de horários livres usa. */
export function agendaDoProduto(p: WaIaProduto): WaAgendaConfig {
  return { ativa: p.agenda_ativa, reuniao_minutos: p.reuniao_minutos, antecedencia_horas: p.antecedencia_horas, horarios: p.horarios, titulo: p.nome, endereco_presencial: "", stage_reuniao_id: p.stage_agendado_id };
}

/** O que falta para o produto poder ser vendido pela IA. */
export function pendenciasDoProduto(p: WaIaProduto): string[] {
  return [
    p.nome ? "" : "Dê um nome ao produto",
    p.o_que_e ? "" : "Explique o que é",
    p.entrega ? "" : "Diga o que a pessoa recebe",
    p.preco ? "" : "Informe o preço e as formas de pagamento",
  ].filter(Boolean);
}

/** A parte fixa das instruções: o que é cada produto. Igual em todas as conversas. */
export function catalogoDeProdutos(produtos: WaIaProduto[]): string {
  const ativos = produtos.filter((p) => p.ativo && pendenciasDoProduto(p).length === 0);
  if (!ativos.length) return "";
  return [
    "# Produtos além do serviço mensal",
    "Cada produto abaixo tem a própria linha de conversa. Só afirme sobre um produto o que está escrito aqui. A seção \"Situação deste lead\" diz qual linha vale nesta conversa.",
    ...ativos.map((p) => [
      `## ${p.nome}`,
      `O que é: ${p.o_que_e}`,
      `O que a pessoa recebe: ${p.entrega}`,
      `Preço e pagamento: ${p.preco}`,
      p.para_quem ? `Para quem: ${p.para_quem}` : "",
      p.conducao ? `Como conduzir: ${p.conducao}` : "",
      p.nao_dizer ? `Nunca diga nesta linha: ${p.nao_dizer}` : "",
    ].filter(Boolean).join("\n")),
  ].join("\n\n");
}

/** A parte que muda por conversa: qual linha vale agora e quando trocar. */
export function instrucoesDaLinha(atual: WaIaProduto | null, produtos: WaIaProduto[], estado: "ativa" | "nutricao", pagamento: WaIaPagamento | null = null): string {
  const ativos = produtos.filter((p) => p.ativo && pendenciasDoProduto(p).length === 0);
  if (!ativos.length) return "";
  if (atual) {
    return [
      `# Linha desta conversa: ${atual.nome}`,
      `O objetivo aqui é o lead agendar ${atual.nome}. As regras da seção "Qualificação" (verba mínima de anúncios e faixa do serviço mensal) NÃO valem nesta linha: não pergunte verba de anúncios nem fale do serviço mensal.`,
      "É uma decisão rápida e barata, então a conversa é curta: no máximo duas perguntas para entender o momento dele. Depois gere valor: diga qual dificuldade que ele contou a chamada resolve e o que muda pra ele ao sair com o plano. Só então diga o preço, sem rodeio, e convide.",
      'Quando ele aceitar, marque aceita_produto como "sim" e use a decisão "qualificado". Se disser que não quer, aceita_produto "nao" e decisão "nao_qualificado". Enquanto não decidiu, "continuar".',
      ...instrucoesDePagamento(atual, pagamento),
      `Se o lead trouxer, por conta própria, uma necessidade que é do serviço mensal (quer que a Genesy cuide do tráfego e do comercial todo mês), mude o campo linha para "servico" e siga a seção "Qualificação". Não puxe esse assunto você.`,
      `Campo linha: "${atual.nome}".`,
    ].join("\n");
  }
  const alternativas = ativos.filter((p) => p.oferecer_a_nao_qualificado);
  if (!alternativas.length) return 'Campo linha: "servico".';
  const nomes = alternativas.map((p) => p.nome).join(" ou ");
  return [
    "# Linha desta conversa: serviço mensal",
    estado === "nutricao"
      ? `Este lead não chegou aos critérios do serviço mensal. Se ainda não ofereceu, ofereça ${nomes} como um caminho que cabe no momento dele; ao oferecer, mude o campo linha para o nome do produto.`
      : `Se ficar claro que o lead não chega aos critérios do serviço mensal (não tem a verba mínima de anúncios ou a faixa do serviço não cabe), não encerre: ofereça ${nomes} como um caminho que cabe no momento dele. Na oferta, ligue o produto às dificuldades que ele contou e mostre o que muda pra ele antes de dizer o preço. Ao oferecer, mude o campo linha para o nome do produto e use a decisão "continuar".`,
    'Campo linha: "servico", até você oferecer um produto.',
  ].join("\n");
}

/** O que a IA faz com pagamento e horário, conforme o cadastro e onde o pagamento deste lead está. */
function instrucoesDePagamento(p: WaIaProduto, pagamento: WaIaPagamento | null): string[] {
  const horario = p.agenda_ativa ? 'siga a seção "Reunião": ofereça horários da lista e preencha "reuniao" quando ele escolher' : "diga que a equipe vai combinar o horário por aqui";
  if (!p.pagamento_antes || !pagamentoPronto(p)) {
    return [p.agenda_ativa ? `Para agendar, ${horario}. Os dados de pagamento a plataforma envia logo depois de marcar: não invente chave Pix nem link.` : "Quando ele aceitar, diga que a equipe vai combinar o horário e o pagamento por aqui."];
  }
  const base = "Nesta linha o pagamento vem antes do horário: o lead paga, manda o comprovante aqui na conversa, a equipe confere e só então o horário é marcado. Nunca escreva chave Pix nem link de pagamento: a plataforma envia os dados sozinha.";
  const semHorario = 'Não ofereça nem marque horário ainda: mantenha a decisão "qualificado" e deixe "reuniao" vazio.';
  switch (pagamento) {
    case "aguardando_comprovante":
      return [base, `Situação do pagamento: o lead aceitou e já recebeu os dados de pagamento nesta conversa. Falta ele pagar. Tire as dúvidas dele. Quando ele disser que pagou (com ou sem comprovante), marque informou_pagamento como true e peça um momento para verificar o pagamento: não diga que foi confirmado. Se pedir os dados outra vez, marque reenviar_pagamento como true. ${semHorario}`];
    case "em_validacao":
      return [base, `Situação do pagamento: o lead avisou que pagou (ou mandou o comprovante) e a equipe está verificando se o valor entrou. Se você ainda não pediu, peça um momento para verificar. Se ele cobrar, diga que já está sendo verificado e que em seguida você passa os horários. Não diga que o pagamento foi confirmado. ${semHorario}`];
    case "nao_localizado":
      return [base, `Situação do pagamento: a equipe verificou e não localizou o pagamento. Se você ainda não avisou, avise com educação e peça para ele conferir se o pagamento saiu e mandar o comprovante (foto ou PDF). Quando ele mandar ou disser que pagou de novo, marque informou_pagamento como true e peça um momento. Se pedir os dados outra vez, marque reenviar_pagamento como true. ${semHorario}`];
    case "confirmado":
      return [base, `Situação do pagamento: confirmado pela equipe. Se você ainda não avisou o lead, avise agora, agradeça e ${horario}. Mantenha a decisão "qualificado".`];
    default:
      return [base, `Quando ele aceitar, diga em uma frase que vai mandar os dados de pagamento e que, assim que ele pagar e avisar aqui (de preferência com o comprovante), você agenda. Não fale de horário nessa mensagem e deixe "reuniao" vazio.`];
  }
}

/** O lead mandou uma foto ou um documento (é assim que chega um comprovante). */
const ANEXO_RE = /^\[(imagem|documento)\]/;

/** Entre as falas do lead depois da última fala nossa, há uma foto ou um documento? */
export function mandouAnexo(falas: { de: "lead" | "nos"; texto: string }[]): boolean {
  const ultimaNossa = falas.map((f) => f.de).lastIndexOf("nos");
  return falas.slice(ultimaNossa + 1).some((f) => f.de === "lead" && ANEXO_RE.test(f.texto));
}

/** Com o lead em silêncio, a IA só fala quando uma pessoa acabou de conferir o pagamento. */
export const falaSemOLead = (pagamento: WaIaPagamento | null) => pagamento === "confirmado" || pagamento === "nao_localizado";

/**
 * O que a resposta da IA faz com o pagamento, num produto que cobra antes de marcar:
 * quem aceita recebe os dados de pagamento (texto fixo do cadastro, nunca escrito pelo
 * modelo) e fica aguardando o comprovante; o horário só entra depois da confirmação.
 */
export function aplicarPagamento(
  resposta: { decisao: string; mensagens: string[]; reenviarPagamento?: boolean; informouPagamento?: boolean },
  produtoDaLinha: WaIaProduto | null,
  /** Onde o pagamento estava, se a conversa já estava nesta mesma linha. */
  anterior: WaIaPagamento | null,
): { pagamento: WaIaPagamento | null; aceitouAgora: boolean; aguardando: boolean; mensagens: string[] } {
  if (!produtoDaLinha?.pagamento_antes || !pagamentoPronto(produtoDaLinha)) return { pagamento: null, aceitouAgora: false, aguardando: false, mensagens: resposta.mensagens };
  if (resposta.decisao === "nao_qualificado") return { pagamento: null, aceitouAgora: false, aguardando: false, mensagens: resposta.mensagens };
  const aceitouAgora = resposta.decisao === "qualificado" && !anterior;
  // O lead disse que pagou: uma pessoa verifica se o valor entrou.
  const avisou = Boolean(resposta.informouPagamento) && (anterior === "aguardando_comprovante" || anterior === "nao_localizado");
  const pagamento: WaIaPagamento | null = aceitouAgora ? "aguardando_comprovante" : avisou ? "em_validacao" : anterior;
  const reenviar = Boolean(resposta.reenviarPagamento) && (pagamento === "aguardando_comprovante" || pagamento === "nao_localizado");
  return {
    pagamento,
    aceitouAgora,
    aguardando: resposta.decisao === "qualificado" && pagamento !== "confirmado",
    mensagens: aceitouAgora || reenviar ? [...resposta.mensagens.slice(0, 2), produtoDaLinha.mensagem_pagamento] : resposta.mensagens,
  };
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

/**
 * A linha que o modelo devolveu ("servico" ou o nome de um produto) vira o id do
 * produto. Null é o serviço mensal. O que não bater com nada mantém a linha atual.
 */
export function linhaDaResposta(v: unknown, produtos: WaIaProduto[], atualId: string | null): string | null {
  const s = semAcento(String(v ?? ""));
  if (!s) return atualId;
  if (s === "servico" || s === "servico mensal") return null;
  const achado = produtos.find((p) => p.ativo && semAcento(p.nome) === s);
  return achado ? achado.id : atualId;
}
