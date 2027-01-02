// Landing pages: tipos, modelos prontos e limpeza do conteúdo. Este arquivo é
// usado no servidor e no navegador (editor e página pública); não importar nada
// que só exista no servidor.

export type LpModelo = "lancamento" | "alto_padrao" | "oferta";

/** Como a pessoa fala com o corretor: preenchendo o formulário ou pelo botão do WhatsApp. */
export type LpChamada = "formulario" | "whatsapp";

export interface LpDestaque {
  valor: string;
  rotulo: string;
}

export interface LpBeneficio {
  /** Chave de LP_ICONES (desenho ao lado do diferencial). */
  icone: string;
  titulo: string;
  texto: string;
}

export interface LpImagem {
  url: string;
  legenda: string;
}

export interface LpPergunta {
  id: string;
  pergunta: string;
  opcoes: string[];
}

/**
 * Tudo que aparece na página, na ordem dos blocos: primeira tela, o
 * empreendimento, diferenciais, áreas comuns, formulário, localização e
 * rodapé. Bloco com conteúdo vazio não é mostrado.
 */
export interface LpConteudo {
  // Aparência
  /** Cor de destaque (selos, ícones, detalhes). */
  cor: string;
  /** Cor dos botões de ação. Vazio = cor de destaque. */
  cor_botao: string;
  /** Cor do botão do formulário. Vazio = cor dos botões de ação. */
  cor_form: string;
  logo_url: string | null;
  cliente_nome: string;
  // 1. Primeira tela
  fundo_url: string | null;
  selo: string;
  titulo: string;
  subtitulo: string;
  destaques: LpDestaque[];
  /** Preço em destaque: até 2 valores (ex.: entrada e parcela). */
  precos: LpDestaque[];
  preco_nota: string;
  // 2. O empreendimento
  empreendimento_titulo: string;
  empreendimento_texto: string;
  empreendimento_imagens: LpImagem[];
  // 3. Diferenciais
  beneficios_titulo: string;
  beneficios: LpBeneficio[];
  // 4. Áreas comuns
  galeria_titulo: string;
  galeria_texto: string;
  galeria: LpImagem[];
  // 5. Formulário ou botão do WhatsApp (aparece na primeira tela e de novo neste bloco)
  /** Um ou outro, nunca os dois. Trocar guarda os textos do que saiu. */
  chamada: LpChamada;
  /** Para onde o botão do WhatsApp leva (chamada "whatsapp"). */
  whatsapp_link: string;
  whatsapp_botao: string;
  form_titulo: string;
  form_botao: string;
  form_nota: string;
  pedir_email: boolean;
  perguntas: LpPergunta[];
  final_titulo: string;
  final_texto: string;
  obrigado_titulo: string;
  obrigado_texto: string;
  whatsapp_numero: string;
  whatsapp_mensagem: string;
  // 6. Localização
  local_titulo: string;
  local_texto: string;
  local_pontos: string[];
  local_imagem_url: string | null;
  local_mapa_url: string;
  // 7. Rodapé
  rodape: string;
  politica_url: string;
  // Compartilhamento
  seo_titulo: string;
  seo_descricao: string;
}

export interface LpPagina {
  id: string;
  pasta_id: string;
  slug: string;
  nome: string;
  modelo: LpModelo;
  conteudo: LpConteudo;
  meta_pixel_id: string | null;
  /** O token nunca sai do servidor; o painel só sabe se existe. */
  tem_capi_token: boolean;
  meta_test_event_code: string | null;
  webhook_url: string | null;
  webhook_segredo: string | null;
  crm_pipeline_id: string | null;
  crm_stage_id: string | null;
  publicado: boolean;
  created_at: string;
  updated_at: string;
}

/** O que a página pública recebe (sem webhook, token nem CRM). */
export interface LpPaginaPublica {
  slug: string;
  modelo: LpModelo;
  conteudo: LpConteudo;
  meta_pixel_id: string | null;
}

/** Marca do cliente guardada na pasta; entra em toda página nova da pasta. */
export interface LpMarca {
  logo_url: string | null;
  cliente_nome: string;
  /** Vazio = a página usa as cores do modelo. */
  cor: string;
  cor_botao: string;
  cor_form: string;
  rodape: string;
  politica_url: string;
  whatsapp_numero: string;
}

export interface LpPasta {
  id: string;
  nome: string;
  agency_client_id: string | null;
  created_at: string;
  marca: LpMarca;
  meta_pixel_id: string | null;
  /** O token nunca sai do servidor; o painel só sabe se existe. */
  tem_capi_token: boolean;
  webhook_url: string | null;
}

export interface LpResposta {
  pergunta: string;
  resposta: string;
}

export interface LpOrigem {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  fbclid?: string;
  referrer?: string;
  url?: string;
}

export type LpWebhookStatus = "sem_webhook" | "pendente" | "enviado" | "falhou";

export interface LpLead {
  id: string;
  pagina_id: string;
  nome: string;
  whatsapp: string;
  email: string | null;
  respostas: LpResposta[];
  origem: LpOrigem;
  webhook_status: LpWebhookStatus;
  webhook_tentativas: number;
  webhook_codigo: number | null;
  webhook_erro: string | null;
  webhook_enviado_em: string | null;
  pixel_servidor: string | null;
  created_at: string;
}

export const LP_LIMITES = { destaques: 4, precos: 2, beneficios: 6, empreendimento: 8, galeria: 12, perguntas: 3, opcoes: 8, pontos: 6 } as const;

/** Ícones dos diferenciais (chave gravada no conteúdo → rótulo no painel). */
export const LP_ICONES: Record<string, string> = {
  praia: "Praia",
  vista: "Vista",
  lazer: "Lazer",
  piscina: "Piscina",
  academia: "Academia",
  gourmet: "Gourmet",
  natureza: "Área verde",
  seguranca: "Segurança",
  local: "Localização",
  vaga: "Garagem",
  pet: "Pet place",
  kids: "Espaço kids",
  planta: "Planta",
  suite: "Suíte",
  acabamento: "Acabamento",
  investimento: "Valorização",
  financiamento: "Financiamento",
  prazo: "Prazo",
  comercio: "Comércio",
  escola: "Escolas",
  selo: "Garantia",
  estrela: "Destaque",
};
export const LP_ICONE_PADRAO = "estrela";

// ── Modelos prontos ──────────────────────────────────────────────────────────
// Os textos abaixo são exemplos do formato que converte melhor: um título com o
// produto e o benefício mais forte, uma linha de apoio com a condição, números
// no lugar de adjetivos e um botão que diz o que a pessoa recebe. Troque pelos
// dados reais do empreendimento antes de publicar.

export interface LpModeloInfo {
  id: LpModelo;
  nome: string;
  indicado: string;
  resumo: string;
  conteudo: LpConteudo;
}

export const WHATSAPP_BOTAO_PADRAO = "Falar no WhatsApp";

const BASE: LpConteudo = {
  cor: "#0e7c66",
  cor_botao: "",
  cor_form: "",
  logo_url: null,
  cliente_nome: "",
  fundo_url: null,
  selo: "",
  titulo: "",
  subtitulo: "",
  destaques: [],
  precos: [],
  preco_nota: "",
  empreendimento_titulo: "",
  empreendimento_texto: "",
  empreendimento_imagens: [],
  beneficios_titulo: "",
  beneficios: [],
  galeria_titulo: "",
  galeria_texto: "",
  galeria: [],
  chamada: "formulario",
  whatsapp_link: "",
  whatsapp_botao: WHATSAPP_BOTAO_PADRAO,
  form_titulo: "",
  form_botao: "",
  form_nota: "",
  pedir_email: false,
  perguntas: [],
  final_titulo: "",
  final_texto: "",
  obrigado_titulo: "Recebemos seu contato",
  obrigado_texto: "Um corretor vai chamar você no WhatsApp em instantes.",
  whatsapp_numero: "",
  whatsapp_mensagem: "",
  local_titulo: "",
  local_texto: "",
  local_pontos: [],
  local_imagem_url: null,
  local_mapa_url: "",
  rodape: "Imagens meramente ilustrativas.",
  politica_url: "",
  seo_titulo: "",
  seo_descricao: "",
};

export const LP_MODELOS: LpModeloInfo[] = [
  {
    id: "lancamento",
    nome: "Lançamento",
    indicado: "Empreendimento na planta ou em obras, com tráfego pago para público frio",
    resumo: "Foto em tela cheia, tipografia leve e fundo escuro nas fotos. O visual de construtora.",
    conteudo: {
      ...BASE,
      cor: "#b08d57",
      cor_botao: "#b08d57",
      selo: "Lançamento",
      titulo: "2 e 3 quartos a 5 minutos da praia",
      subtitulo: "Entrada parcelada em até 36 vezes. Receba a tabela e as plantas no seu WhatsApp.",
      destaques: [
        { valor: "58 a 84 m²", rotulo: "Plantas" },
        { valor: "2 e 3", rotulo: "Quartos" },
        { valor: "36x", rotulo: "Entrada parcelada" },
        { valor: "2028", rotulo: "Entrega" },
      ],
      precos: [
        { rotulo: "Entrada a partir de", valor: "R$ 29.900" },
        { rotulo: "Parcelas de", valor: "R$ 899" },
      ],
      preco_nota: "Consulte as condições.",
      empreendimento_titulo: "Um endereço para viver perto do mar",
      empreendimento_texto: "Torre única, fachada contemporânea e plantas pensadas para aproveitar a luz natural e a ventilação o dia inteiro.",
      beneficios_titulo: "Por que morar aqui",
      beneficios: [
        { icone: "praia", titulo: "A 5 minutos da praia", texto: "Vá a pé, sem tirar o carro da garagem." },
        { icone: "vista", titulo: "Vista definitiva", texto: "Nenhum terreno à frente para tirar o seu horizonte." },
        { icone: "lazer", titulo: "Lazer completo", texto: "Piscina, academia e espaço gourmet entregues equipados." },
        { icone: "financiamento", titulo: "Entrada facilitada", texto: "Parcelada durante a obra, direto com a construtora." },
      ],
      galeria_titulo: "Áreas comuns",
      galeria_texto: "Tudo entregue equipado e decorado.",
      local_titulo: "Perto do que importa",
      local_texto: "",
      local_pontos: ["5 min da praia", "8 min do shopping", "Escolas e mercados a pé"],
      form_titulo: "Receba a tabela de preços",
      form_botao: "Quero receber a tabela",
      form_nota: "Um corretor responde em minutos.",
      perguntas: [{ id: "objetivo", pergunta: "Você busca para morar ou investir?", opcoes: ["Morar", "Investir"] }],
      final_titulo: "Receba a tabela e as plantas agora",
      final_texto: "Preencha e um corretor envia tudo no seu WhatsApp.",
      obrigado_titulo: "Tabela a caminho",
      obrigado_texto: "Um corretor vai enviar a tabela e as plantas no seu WhatsApp em instantes.",
    },
  },
  {
    id: "alto_padrao",
    nome: "Alto padrão",
    indicado: "Imóvel pronto ou de luxo, quando o que vende é a imagem e o atendimento reservado",
    resumo: "Editorial claro, com serifa clássica, muito respiro e fotos em destaque.",
    conteudo: {
      ...BASE,
      cor: "#8a6a3b",
      cor_botao: "#1c1b19",
      selo: "Unidade única",
      titulo: "Cobertura duplex com vista definitiva para o mar",
      subtitulo: "4 suítes, 320 m² e piscina privativa. Visitas com hora marcada.",
      destaques: [
        { valor: "320 m²", rotulo: "Área privativa" },
        { valor: "4", rotulo: "Suítes" },
        { valor: "4", rotulo: "Vagas" },
      ],
      precos: [
        { rotulo: "Valor", valor: "R$ 4.900.000" },
        { rotulo: "Entrada", valor: "R$ 980.000" },
      ],
      empreendimento_titulo: "Um projeto para poucos",
      empreendimento_texto: "Assinado por um escritório premiado, com uma unidade por andar e acabamentos escolhidos peça a peça.",
      beneficios_titulo: "O que torna esta cobertura única",
      beneficios: [
        { icone: "vista", titulo: "Vista que não muda", texto: "Frente para o mar, sem terreno vago à frente." },
        { icone: "piscina", titulo: "Piscina privativa", texto: "No terraço, com deck e espaço gourmet." },
        { icone: "acabamento", titulo: "Pronta para morar", texto: "Entregue com marcenaria e automação." },
        { icone: "seguranca", titulo: "Privacidade total", texto: "Elevador privativo e portaria 24 horas." },
      ],
      galeria_titulo: "Áreas comuns",
      galeria_texto: "",
      local_titulo: "O endereço",
      local_texto: "Na quadra da praia, ao lado dos melhores restaurantes da cidade.",
      local_pontos: [],
      form_titulo: "Agende sua visita",
      form_botao: "Agendar visita",
      form_nota: "Atendimento reservado, com hora marcada.",
      perguntas: [{ id: "prazo", pergunta: "Quando você pretende comprar?", opcoes: ["Nos próximos 3 meses", "Ainda este ano", "Estou pesquisando"] }],
      final_titulo: "Conheça pessoalmente",
      final_texto: "Um consultor apresenta a cobertura no horário que você escolher.",
      obrigado_titulo: "Visita solicitada",
      obrigado_texto: "Nosso consultor vai confirmar o melhor horário com você pelo WhatsApp.",
    },
  },
  {
    id: "oferta",
    nome: "Oferta direta",
    indicado: "Condição comercial forte: Minha Casa Minha Vida, feirão, tabela especial ou lista VIP",
    resumo: "A cor da marca em bloco, título forte e a condição em destaque.",
    conteudo: {
      ...BASE,
      cor: "#e4572e",
      cor_botao: "#111111",
      cor_form: "#e4572e",
      selo: "Minha Casa Minha Vida",
      titulo: "Seu apartamento com parcelas a partir de R$ 599",
      subtitulo: "Use o FGTS na entrada. Preencha e veja se você se encaixa.",
      destaques: [
        { valor: "2", rotulo: "Quartos" },
        { valor: "45 m²", rotulo: "Com varanda" },
        { valor: "1", rotulo: "Vaga" },
      ],
      precos: [
        { rotulo: "Parcelas a partir de", valor: "R$ 599" },
        { rotulo: "Entrada", valor: "Com FGTS" },
      ],
      preco_nota: "Sujeito a aprovação de crédito.",
      empreendimento_titulo: "Condomínio fechado, pronto para a sua família",
      empreendimento_texto: "Apartamentos de 2 quartos com varanda, em condomínio com portaria e lazer.",
      beneficios_titulo: "Por que vale a pena",
      beneficios: [
        { icone: "financiamento", titulo: "Parcelas que cabem no bolso", texto: "A partir de R$ 599, menos que um aluguel." },
        { icone: "investimento", titulo: "Subsídio do governo", texto: "Desconto conforme a renda da família." },
        { icone: "lazer", titulo: "Lazer no condomínio", texto: "Piscina, playground e churrasqueira." },
        { icone: "seguranca", titulo: "Portaria 24 horas", texto: "Mais segurança para quem você ama." },
      ],
      galeria_titulo: "Conheça o condomínio",
      galeria_texto: "",
      local_titulo: "Onde fica",
      local_texto: "",
      local_pontos: [],
      form_titulo: "Veja se você se encaixa",
      form_botao: "Ver minha condição",
      form_nota: "Simulação gratuita, sem compromisso.",
      perguntas: [
        { id: "renda", pergunta: "Renda mensal da família", opcoes: ["Até R$ 2.850", "R$ 2.850 a R$ 4.700", "R$ 4.700 a R$ 8.600", "Acima de R$ 8.600"] },
        { id: "entrada", pergunta: "Tem FGTS ou valor para a entrada?", opcoes: ["Sim", "Não", "Não sei"] },
      ],
      final_titulo: "Faça sua simulação gratuita",
      final_texto: "Um especialista calcula a parcela e o subsídio para a sua renda.",
      obrigado_titulo: "Recebemos seus dados",
      obrigado_texto: "Um especialista vai enviar sua simulação pelo WhatsApp em instantes.",
    },
  },
];

export function modeloInfo(modelo: LpModelo): LpModeloInfo {
  return LP_MODELOS.find((m) => m.id === modelo) ?? LP_MODELOS[0];
}

export function ehModelo(valor: unknown): valor is LpModelo {
  return valor === "lancamento" || valor === "alto_padrao" || valor === "oferta";
}

// ── Limpeza do conteúdo (vale para o que vem do painel e do banco) ───────────

function texto(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function textoLongo(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "";
}

/** Só endereços https (imagens e links). */
export function urlSegura(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim().slice(0, 1000) : "";
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : null;
}

/** Link do botão do WhatsApp. Aceita colado sem https:// (wa.me/55…). */
export function linkSeguro(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  return urlSegura(/^(wa\.me|(api|chat|web)\.whatsapp\.com)\//i.test(s) ? `https://${s}` : s);
}

export function corSegura(v: unknown, padrao: string): string {
  const s = typeof v === "string" ? v.trim() : "";
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : padrao;
}

function lista<T>(v: unknown, max: number, mapear: (item: unknown) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  const out: T[] = [];
  for (const item of v) {
    const m = mapear(item);
    if (m !== null) out.push(m);
    if (out.length >= max) break;
  }
  return out;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function slugTexto(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Conteúdo limpo e completo. `modoEdicao` mantém linhas ainda vazias (a pessoa
 * acabou de clicar em "adicionar" no painel); sem ele, itens vazios saem.
 */
export function normalizarConteudo(raw: unknown, modelo: LpModelo, modoEdicao = false): LpConteudo {
  const c = obj(raw);
  const padrao = modeloInfo(modelo).conteudo;
  const manter = (preenchido: boolean) => preenchido || modoEdicao;
  const corOpcional = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : "");
  const imagens = (v: unknown, max: number) =>
    lista(v, max, (i) => {
      const d = obj(i);
      const url = urlSegura(d.url);
      return url ? { url, legenda: texto(d.legenda, 80) } : null;
    });
  return {
    cor: corSegura(c.cor, padrao.cor),
    // Vazio (ou página criada antes das três cores): o botão usa a cor de destaque.
    cor_botao: "cor_botao" in c ? corOpcional(c.cor_botao) : "",
    cor_form: "cor_form" in c ? corOpcional(c.cor_form) : "",
    logo_url: urlSegura(c.logo_url),
    cliente_nome: texto(c.cliente_nome, 80),
    fundo_url: urlSegura(c.fundo_url),
    selo: texto(c.selo, 40),
    titulo: texto(c.titulo, 120),
    subtitulo: texto(c.subtitulo, 220),
    destaques: lista(c.destaques, LP_LIMITES.destaques, (i) => {
      const d = obj(i);
      const item = { valor: texto(d.valor, 24), rotulo: texto(d.rotulo, 40) };
      return manter(Boolean(item.valor)) ? item : null;
    }),
    precos: lista(c.precos, LP_LIMITES.precos, (i) => {
      const d = obj(i);
      const item = { valor: texto(d.valor, 24), rotulo: texto(d.rotulo, 40) };
      return manter(Boolean(item.valor)) ? item : null;
    }),
    preco_nota: texto(c.preco_nota, 120),
    empreendimento_titulo: texto(c.empreendimento_titulo, 100),
    empreendimento_texto: textoLongo(c.empreendimento_texto, 400),
    empreendimento_imagens: imagens(c.empreendimento_imagens, LP_LIMITES.empreendimento),
    beneficios_titulo: texto(c.beneficios_titulo, 80),
    beneficios: lista(c.beneficios, LP_LIMITES.beneficios, (i) => {
      const d = obj(i);
      const icone = typeof d.icone === "string" && d.icone in LP_ICONES ? d.icone : LP_ICONE_PADRAO;
      const item = { icone, titulo: texto(d.titulo, 60), texto: texto(d.texto, 140) };
      return manter(Boolean(item.titulo)) ? item : null;
    }),
    galeria_titulo: texto(c.galeria_titulo, 80),
    galeria_texto: texto(c.galeria_texto, 200),
    galeria: imagens(c.galeria, LP_LIMITES.galeria),
    chamada: c.chamada === "whatsapp" ? "whatsapp" : "formulario",
    // No editor o link fica como foi digitado, para não sumir no meio da digitação.
    whatsapp_link: modoEdicao ? texto(c.whatsapp_link, 1000) : (linkSeguro(c.whatsapp_link) ?? ""),
    whatsapp_botao: texto(c.whatsapp_botao, 40) || (modoEdicao ? "" : WHATSAPP_BOTAO_PADRAO),
    form_titulo: texto(c.form_titulo, 80),
    form_botao: texto(c.form_botao, 40) || "Quero saber mais",
    form_nota: texto(c.form_nota, 120),
    pedir_email: c.pedir_email === true,
    perguntas: lista(c.perguntas, LP_LIMITES.perguntas, (i) => {
      const d = obj(i);
      const pergunta = texto(d.pergunta, 120);
      const opcoes = lista(d.opcoes, LP_LIMITES.opcoes, (o) => {
        const s = texto(o, 60);
        return manter(Boolean(s)) && typeof o === "string" ? s : null;
      });
      if (!modoEdicao && (!pergunta || opcoes.length < 2)) return null;
      const id = slugTexto(texto(d.id, 40)) || slugTexto(pergunta).slice(0, 30) || `p${Math.random().toString(36).slice(2, 8)}`;
      return { id, pergunta, opcoes };
    }),
    final_titulo: texto(c.final_titulo, 120),
    final_texto: texto(c.final_texto, 200),
    obrigado_titulo: texto(c.obrigado_titulo, 80) || "Recebemos seu contato",
    obrigado_texto: texto(c.obrigado_texto, 240),
    whatsapp_numero: texto(c.whatsapp_numero, 20).replace(/\D/g, "").slice(0, 13),
    whatsapp_mensagem: texto(c.whatsapp_mensagem, 240),
    local_titulo: texto(c.local_titulo, 80),
    local_texto: textoLongo(c.local_texto, 320),
    local_pontos: lista(c.local_pontos, LP_LIMITES.pontos, (i) => {
      const s = texto(i, 60);
      return manter(Boolean(s)) && typeof i === "string" ? s : null;
    }),
    local_imagem_url: urlSegura(c.local_imagem_url),
    local_mapa_url: urlSegura(c.local_mapa_url) ?? "",
    rodape: textoLongo(c.rodape, 600),
    politica_url: urlSegura(c.politica_url) ?? "",
    seo_titulo: texto(c.seo_titulo, 70),
    seo_descricao: texto(c.seo_descricao, 160),
  };
}

export function normalizarMarca(raw: unknown): LpMarca {
  const m = obj(raw);
  const cor = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : "");
  return {
    logo_url: urlSegura(m.logo_url),
    cliente_nome: texto(m.cliente_nome, 80),
    cor: cor(m.cor),
    cor_botao: cor(m.cor_botao),
    cor_form: cor(m.cor_form),
    rodape: textoLongo(m.rodape, 600),
    politica_url: urlSegura(m.politica_url) ?? "",
    whatsapp_numero: texto(m.whatsapp_numero, 20).replace(/\D/g, "").slice(0, 13),
  };
}

/** Quantos itens do padrão do cliente estão preenchidos (para o painel avisar). */
export function itensDoPadrao(p: Pick<LpPasta, "marca" | "meta_pixel_id" | "webhook_url">): number {
  return [p.marca.logo_url, p.marca.cor, p.marca.rodape, p.marca.whatsapp_numero, p.meta_pixel_id, p.webhook_url].filter(Boolean).length;
}

/**
 * Conteúdo de uma página nova: o do modelo, com a marca do cliente por cima
 * (logomarca, nome, cores, rodapé, política e WhatsApp), quando a pasta tiver.
 * `semExemplos` zera os textos de exemplo do modelo (página criada pelo bot,
 * que traz a própria copy): sobram só as cores e o rodapé padrão.
 */
export function conteudoInicial(modelo: LpModelo, marca: LpMarca, nomePasta: string, semExemplos = false): LpConteudo {
  const doModelo = modeloInfo(modelo).conteudo;
  const base: LpConteudo = semExemplos ? { ...normalizarConteudo({}, modelo), cor: doModelo.cor, cor_botao: doModelo.cor_botao, cor_form: doModelo.cor_form, obrigado_titulo: "", obrigado_texto: "", form_botao: "", rodape: doModelo.rodape } : doModelo;
  return {
    ...base,
    logo_url: marca.logo_url,
    cliente_nome: marca.cliente_nome || nomePasta,
    ...(marca.cor ? { cor: marca.cor, cor_botao: marca.cor_botao, cor_form: marca.cor_form } : {}),
    rodape: marca.rodape || base.rodape,
    politica_url: marca.politica_url,
    whatsapp_numero: marca.whatsapp_numero,
  };
}

/** As três cores já resolvidas (botão herda o destaque; formulário herda o botão). */
export function coresDaPagina(c: Pick<LpConteudo, "cor" | "cor_botao" | "cor_form">) {
  const botao = c.cor_botao || c.cor;
  return { destaque: c.cor, botao, form: c.cor_form || botao };
}

// ── Telefone e cores ─────────────────────────────────────────────────────────

/** Máscara (85) 99999-9999 enquanto a pessoa digita. Tira o +55 colado. */
export function mascaraWhatsapp(valor: string): string {
  let d = valor.replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  d = d.replace(/^0+/, "").slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Telefone brasileiro só com dígitos e DDI 55. */
export function telefoneComDdi(valor: string): string {
  let d = valor.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d;
}

export function telefoneValido(valor: string): boolean {
  const d = telefoneComDdi(valor);
  return d.length === 12 || d.length === 13;
}

function luminancia(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const canal = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
}

/** Texto preto ou branco, o que tiver mais contraste sobre a cor. */
export function textoSobre(hex: string): "#ffffff" | "#111111" {
  const l = luminancia(corSegura(hex, "#000000"));
  const comBranco = 1.05 / (l + 0.05);
  const comPreto = (l + 0.05) / 0.0567;
  return comBranco >= comPreto ? "#ffffff" : "#111111";
}

/** Link do WhatsApp para depois do cadastro (vazio se a página não tiver número). */
export function linkWhatsapp(numero: string, mensagem: string): string | null {
  const d = telefoneComDdi(numero);
  if (d.length < 12) return null;
  return `https://wa.me/${d}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ""}`;
}

/** Endereço do botão do WhatsApp da página; null quando falta o link. */
export function linkDaChamada(c: Pick<LpConteudo, "whatsapp_link" | "whatsapp_numero" | "whatsapp_mensagem">): string | null {
  return linkSeguro(c.whatsapp_link) ?? linkWhatsapp(c.whatsapp_numero, c.whatsapp_mensagem);
}

/** Página com botão do WhatsApp e sem link não pode ir ao ar: o botão não levaria a lugar nenhum. */
export function faltaParaPublicar(c: LpConteudo): string | null {
  return c.chamada === "whatsapp" && !linkDaChamada(c) ? "Coloque o link do WhatsApp no bloco 5 antes de publicar." : null;
}
