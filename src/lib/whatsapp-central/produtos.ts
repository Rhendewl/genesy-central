// Central do WhatsApp — produtos que a IA vende além do serviço mensal. Regras
// puras: o cadastro, o texto que entra nas instruções e em qual linha a conversa está.
import { normalizarAgendaConfig, type WaAgendaConfig, type WaHorarios } from "./agenda";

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
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown, max: number) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
const uuid = (v: unknown) => (typeof v === "string" && UUID_RE.test(v) ? v : null);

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
    mensagem_pagamento: texto(o.mensagem_pagamento, 800),
    oferecer_a_nao_qualificado: o.oferecer_a_nao_qualificado === true,
    ativo: o.ativo !== false,
    agenda_ativa: o.agenda_ativa === true,
    agenda_id: uuid(o.agenda_id),
    reuniao_minutos: agenda.reuniao_minutos,
    antecedencia_horas: agenda.antecedencia_horas,
    horarios: agenda.horarios,
    stage_agendado_id: uuid(o.stage_agendado_id),
  };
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
export function instrucoesDaLinha(atual: WaIaProduto | null, produtos: WaIaProduto[], estado: "ativa" | "nutricao"): string {
  const ativos = produtos.filter((p) => p.ativo && pendenciasDoProduto(p).length === 0);
  if (!ativos.length) return "";
  if (atual) {
    return [
      `# Linha desta conversa: ${atual.nome}`,
      `O objetivo aqui é o lead agendar ${atual.nome}. As regras da seção "Qualificação" (verba mínima de anúncios e faixa do serviço mensal) NÃO valem nesta linha: não pergunte verba de anúncios nem fale do serviço mensal.`,
      "É uma decisão rápida e barata, então a conversa é curta: no máximo duas perguntas para entender o momento dele, depois mostre o que ele leva da chamada ligado ao que ele contou, diga o preço sem rodeio e convide para agendar.",
      'Quando ele aceitar, marque aceita_produto como "sim" e use a decisão "qualificado". Se disser que não quer, aceita_produto "nao" e decisão "nao_qualificado". Enquanto não decidiu, "continuar".',
      atual.agenda_ativa ? "Para agendar, siga a seção \"Reunião\": ofereça horários da lista e preencha \"reuniao\" quando ele escolher. Os dados de pagamento a plataforma envia logo depois de marcar: não invente chave Pix nem link." : "Quando ele aceitar, diga que a equipe vai combinar o horário e o pagamento por aqui.",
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
      : `Se ficar claro que o lead não chega aos critérios do serviço mensal (não tem a verba mínima de anúncios ou a faixa do serviço não cabe), não encerre: ofereça ${nomes} como um caminho que cabe no momento dele. Ao oferecer, mude o campo linha para o nome do produto e use a decisão "continuar".`,
    'Campo linha: "servico", até você oferecer um produto.',
  ].join("\n");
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
