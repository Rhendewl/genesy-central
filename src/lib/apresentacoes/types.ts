/** Dados do cliente preenchidos na ficha antes da reunião. */
export interface ApDados {
  cliente: string;
  decisor: string;
  tipo: string;
  /** URL pública do logo do cliente (bucket apresentacoes-midia). */
  logo: string | null;
  /** Valor do serviço por mês, em reais. */
  mensal: number;
  /** Desconto do pagamento integral, em %. */
  desconto: number;
  /** Meses cobertos pelo pagamento integral. */
  meses: number;
  /** Máximo de parcelas sem juros do integral. */
  parcelas: number;
  /** Participação na comissão das vendas de leads gerados pela Genesy, em % (0 = sem). */
  comissao: number;
  /** Data de início sugerida (AAAA-MM-DD) ou vazio para a próxima segunda. */
  inicio: string;
  /** Proposta válida até (AAAA-MM-DD) ou vazio. */
  validade: string;
  /** Perfil do Instagram do cliente, sem @. */
  instagram: string;
  /** Foto do perfil do Instagram (copiada para o bucket). */
  avatar: string | null;
  /** Inclui o serviço de social media (slide, incluso e PDF). */
  social: boolean;
  /** Modelo de onde a apresentação nasceu. */
  modeloId: string | null;
  /** A condição foi ajustada na reunião pelo simulador. */
  ofertaAjustada: boolean;
  /** Condição como estava antes do primeiro ajuste no simulador. */
  ofertaOriginal: ApOferta | null;
  /** Alinhamento comercial: cliente da agência e coleta da Análise Comercial usados. */
  clienteId: string | null;
  coletaId: string | null;
}

/** Campos da oferta (os mesmos da ficha). */
export type ApOferta = Pick<ApDados, "mensal" | "desconto" | "meses" | "parcelas" | "comissao" | "validade">;

export type Faixa<T extends string> = T | null;

/** Respostas do diagnóstico, preenchidas ao vivo na reunião. */
export interface ApDiag {
  /** Investe em tráfego pago hoje? Com "nao", as perguntas de anúncio ficam de fora. */
  trafego: Faixa<"sim" | "nao">;
  investimento: number | null;
  /** Sem tráfego pago hoje: verba que pretendem colocar em anúncios por mês. */
  investimentoPrevisto: number | null;
  leads: number | null;
  /** De cada 10 leads, quantos têm perfil de compra (0 a 10). */
  qualificados: number | null;
  criativosNovos: Faixa<"0-2" | "3-5" | "6+">;
  criativosPreco: Faixa<"sempre" | "as-vezes" | "nao">;
  criativosPublico: Faixa<"sim" | "nao">;
  landing: Faixa<"sim" | "nao">;
  landingMede: Faixa<"sim" | "nao">;
  resposta: Faixa<"5m" | "1h" | "24h" | "1d">;
  tentativas: Faixa<"1" | "2-3" | "4-6" | "7+">;
  registro: Faixa<"crm" | "planilha" | "nada">;
  /** De cada 100 leads, quantos visitam. */
  visitas: number | null;
  vendas: number | null;
  ticket: number | null;
  // ── Alinhamento comercial: respostas dos corretores (contagens) ──
  /** Corretores que responderam. */
  alCorretores: number | null;
  /** Nota média que o time dá à qualidade dos leads (0 a 10). */
  alQualidade: number | null;
  /** Tempo do primeiro contato: quantos responderam até 5 min, até 30 min, até 2 h, mais de 2 h. */
  alR5: number | null;
  alR30: number | null;
  alR2h: number | null;
  alRmais: number | null;
  /** Primeiro contato: quantos começam por mensagem e quantos por ligação. */
  alMsg: number | null;
  alLig: number | null;
}

/** Premissas internas do cálculo de vendas na mesa (em %). Só o dono vê. */
export interface ApPremissas {
  qualificacaoReferencia: number;
  resposta1h: number;
  resposta24h: number;
  resposta1d: number;
  tentativa1: number;
  tentativa23: number;
  registroPlanilha: number;
  registroNada: number;
  semLanding: number;
  semPreco: number;
  precoAsVezes: number;
  criativosParados: number;
  semPublico: number;
  /** Teto do multiplicador de vendas, em % (200 = até 2x). */
  teto: number;
  /** Sem vendas informadas: % dos leads que visitam, quando não informado. */
  visitaReferencia: number;
  /** Sem vendas informadas: % das visitas que viram venda. */
  fechamentoReferencia: number;
  /** Custo por lead esperado com anúncio da Genesy (R$), para estimar leads novos. */
  cplReferencia: number;
  /** Meses até a operação ficar ajustada (os ganhos valem a partir daí). */
  mesesAjuste: number;
  /** Média da Genesy: vendas por ano vindas do tráfego com a operação ajustada (faixa). */
  vendasAnoMin: number;
  vendasAnoMax: number;
  /** Comissão de mercado por venda (%), para imobiliária e corretor. */
  comissaoMercado: number;
}

export interface ApEdicaoTexto {
  /** Texto (pode conter {cliente}, {decisor}…). */
  t?: string;
  /** Alinhamento. */
  a?: "left" | "center" | "right";
  /** Escala da fonte (1 = original). */
  s?: number;
  /** Deslocamento em px do palco 1600x900. */
  x?: number;
  y?: number;
}

export interface ApFoto {
  src: string;
  /** Lado: esquerda, direita ou fundo inteiro. */
  lado: "l" | "r" | "f";
  /** Intensidade do esmaecimento (5 a 90). */
  fade: number;
  /** Enquadramento horizontal (0 a 100). */
  pos: number;
}

export interface ApEdicoes {
  textos: Record<string, ApEdicaoTexto>;
  fotos: Record<string, ApFoto>;
  ocultos: string[];
  /** Slides em que os cards aparecem um de cada vez. */
  revelar: string[];
  /** Imagens enviadas para os espaços dos slides (criativos, landing, social). */
  midias: Record<string, string[]>;
  /**
   * Imagens definidas na própria apresentação ("midia:<espaço>", "foto:<slide>").
   * As outras seguem o modelo de origem. Ausente = apresentação antiga.
   */
  proprias?: string[];
  /** Tipo de apresentação. Ausente = proposta de venda. Fica nas edições para o modelo levar o tipo junto. */
  deck?: "alinhamento" | "institucional" | "mova";
}

/** Tipo de apresentação: proposta de venda (padrão) ou alinhamento comercial com o time do cliente. */
export type ApDeck = "proposta" | "alinhamento" | "institucional" | "mova";

export interface Apresentacao {
  /** Token do link público (vazio = não compartilhada). */
  linkToken?: string | null;
  id: string;
  cliente: string;
  dados: ApDados;
  diag: ApDiag;
  edicoes: ApEdicoes;
  created_at: string;
  updated_at: string;
}

export interface ApModelo {
  id: string;
  nome: string;
  social: boolean;
  deck: ApDeck;
  edicoes: ApEdicoes;
  updated_at: string;
}

export type Pilar = "trafego" | "criativos" | "landing" | "comercial";

export interface ApProblema {
  pilar: Pilar;
  /** 3 = crítico, 2 = atenção. */
  gravidade: 2 | 3;
  titulo: string;
  custo: string;
  servico: string;
}

export interface ApPilarResultado {
  nota: number | null;
  resumo: string;
}

export interface ApResultado {
  custoPorLead: number | null;
  custoPorLeadQualificado: number | null;
  verbaSemPerfil: number | null;
  pilares: Record<Pilar, ApPilarResultado>;
  nota: number | null;
  problemas: ApProblema[];
  vgvAtual: number | null;
  vgvPotencial: number | null;
  perdaMes: number | null;
  vendasExtras: number | null;
  /** Vendas por mês hoje e com a operação ajustada (podem ser frações: 0,5 = 1 a cada 2 meses). */
  vendasHoje: number | null;
  vendasPossiveis: number | null;
  /** Faixa de vendas por mês com a operação ajustada (média da Genesy ou funil, o maior). */
  vendasPossiveisMin: number | null;
  vendasPossiveisMax: number | null;
  vgvPotencialMin: number | null;
  vgvPotencialMax: number | null;
  /** Verba de anúncio por mês que não vira venda (sem perfil, ou toda a verba quando não há venda). */
  verbaDesperdicada: number | null;
  /** Leads novos por mês com o anúncio (quando hoje não há tráfego e há verba prevista). */
  leadsNovos: number | null;
  /** Taxas usadas: % dos leads que visitam e % das visitas que viram venda. */
  taxas: { visitaHoje: number; visitaAjustada: number; fechamentoHoje: number; fechamentoAjustado: number } | null;
  mesesAjuste: number;
  multiplicador: number;
}

export interface ApInvestimento {
  mensal: number;
  meses: number;
  totalMensal: number;
  integral: number;
  economia: number;
  desconto: number;
  parcelas: number;
  parcela: number;
}
