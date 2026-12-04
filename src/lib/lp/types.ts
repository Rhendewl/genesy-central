// Landing pages: tipos, modelos prontos e limpeza do conteúdo. Este arquivo é
// usado no servidor e no navegador (editor e página pública); não importar nada
// que só exista no servidor.

export type LpModelo = "lancamento" | "alto_padrao" | "oferta";

export interface LpDestaque {
  valor: string;
  rotulo: string;
}

export interface LpBeneficio {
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

/** Tudo que aparece na página. Seção com conteúdo vazio não é mostrada. */
export interface LpConteudo {
  cor: string;
  logo_url: string | null;
  fundo_url: string | null;
  selo: string;
  titulo: string;
  subtitulo: string;
  destaques: LpDestaque[];
  beneficios_titulo: string;
  beneficios: LpBeneficio[];
  galeria_titulo: string;
  galeria: LpImagem[];
  local_titulo: string;
  local_texto: string;
  local_pontos: string[];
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
  rodape: string;
  politica_url: string;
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

export interface LpPasta {
  id: string;
  nome: string;
  agency_client_id: string | null;
  created_at: string;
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

export const LP_LIMITES = { destaques: 4, beneficios: 6, galeria: 12, perguntas: 3, opcoes: 6, pontos: 6 } as const;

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

const BASE: LpConteudo = {
  cor: "#0e7c66",
  logo_url: null,
  fundo_url: null,
  selo: "",
  titulo: "",
  subtitulo: "",
  destaques: [],
  beneficios_titulo: "",
  beneficios: [],
  galeria_titulo: "",
  galeria: [],
  local_titulo: "",
  local_texto: "",
  local_pontos: [],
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
  rodape: "",
  politica_url: "",
  seo_titulo: "",
  seo_descricao: "",
};

export const LP_MODELOS: LpModeloInfo[] = [
  {
    id: "lancamento",
    nome: "Lançamento",
    indicado: "Empreendimento na planta ou em obras, com tráfego pago para público frio",
    resumo: "Foto em tela cheia, formulário já na primeira tela, números do imóvel, carrossel e localização.",
    conteudo: {
      ...BASE,
      cor: "#0e7c66",
      selo: "Lançamento",
      titulo: "2 e 3 quartos a 5 minutos da praia",
      subtitulo: "Entrada parcelada em até 36 vezes. Receba a tabela e as plantas no seu WhatsApp.",
      destaques: [
        { valor: "58 a 84 m²", rotulo: "Plantas" },
        { valor: "2 e 3", rotulo: "Quartos" },
        { valor: "36x", rotulo: "Entrada parcelada" },
        { valor: "2028", rotulo: "Entrega" },
      ],
      beneficios_titulo: "O que você leva",
      beneficios: [
        { titulo: "Lazer entregue equipado", texto: "Piscina, academia e espaço gourmet prontos para usar." },
        { titulo: "Varanda em todas as plantas", texto: "Com ponto para churrasqueira." },
        { titulo: "Vaga coberta", texto: "Uma por unidade, com opção de segunda vaga." },
        { titulo: "Construtora com obras entregues", texto: "Conheça os empreendimentos já concluídos." },
      ],
      galeria_titulo: "Veja por dentro",
      local_titulo: "Perto do que importa",
      local_texto: "",
      local_pontos: ["5 min da praia", "8 min do shopping", "Escolas e mercados a pé"],
      form_titulo: "Receba a tabela de preços",
      form_botao: "Quero a tabela no WhatsApp",
      form_nota: "Um corretor responde em minutos.",
      perguntas: [{ id: "objetivo", pergunta: "Você busca para morar ou investir?", opcoes: ["Morar", "Investir"] }],
      final_titulo: "Peça a tabela antes da próxima virada de preço",
      final_texto: "Leva menos de um minuto.",
      obrigado_titulo: "Tabela a caminho",
      obrigado_texto: "Um corretor vai enviar a tabela e as plantas no seu WhatsApp em instantes.",
    },
  },
  {
    id: "alto_padrao",
    nome: "Alto padrão",
    indicado: "Imóvel pronto ou de luxo, quando o que vende é a imagem e o atendimento reservado",
    resumo: "Visual editorial claro, fotos grandes, ficha do imóvel e pedido de visita com hora marcada.",
    conteudo: {
      ...BASE,
      cor: "#8a6a3b",
      selo: "Unidade única",
      titulo: "Cobertura duplex com vista definitiva para o mar",
      subtitulo: "4 suítes, 320 m² e piscina privativa. Visitas com hora marcada.",
      destaques: [
        { valor: "320 m²", rotulo: "Área privativa" },
        { valor: "4", rotulo: "Suítes" },
        { valor: "4", rotulo: "Vagas" },
      ],
      beneficios_titulo: "",
      beneficios: [
        { titulo: "Vista que não muda", texto: "Frente para o mar, sem terreno vago à frente." },
        { titulo: "Piscina privativa", texto: "No terraço, com deck e espaço gourmet." },
        { titulo: "Pronta para morar", texto: "Entregue com marcenaria e automação." },
      ],
      galeria_titulo: "A cobertura",
      local_titulo: "O endereço",
      local_texto: "Na quadra da praia, ao lado dos melhores restaurantes da cidade.",
      local_pontos: [],
      form_titulo: "Agende sua visita",
      form_botao: "Agendar visita",
      form_nota: "Atendimento reservado, com hora marcada.",
      perguntas: [{ id: "prazo", pergunta: "Quando você pretende comprar?", opcoes: ["Nos próximos 3 meses", "Ainda este ano", "Estou pesquisando"] }],
      final_titulo: "",
      final_texto: "",
      obrigado_titulo: "Visita solicitada",
      obrigado_texto: "Nosso consultor vai confirmar o melhor horário com você pelo WhatsApp.",
    },
  },
  {
    id: "oferta",
    nome: "Oferta direta",
    indicado: "Condição comercial forte: Minha Casa Minha Vida, feirão, tabela especial ou lista VIP",
    resumo: "Uma tela só no celular: a condição em destaque e perguntas rápidas que qualificam antes do contato.",
    conteudo: {
      ...BASE,
      cor: "#e4572e",
      selo: "Minha Casa Minha Vida",
      titulo: "Seu apartamento com parcelas a partir de R$ 599",
      subtitulo: "Use o FGTS na entrada. Responda 2 perguntas e veja se você se encaixa.",
      destaques: [
        { valor: "R$ 599", rotulo: "Parcelas a partir de" },
        { valor: "FGTS", rotulo: "Aceito na entrada" },
        { valor: "2 quartos", rotulo: "Com varanda" },
      ],
      beneficios_titulo: "",
      beneficios: [
        { titulo: "Sem burocracia", texto: "Cuidamos da aprovação do financiamento com você." },
        { titulo: "Subsídio do governo", texto: "Desconto conforme a sua renda." },
        { titulo: "Condomínio com lazer", texto: "Piscina, playground e portaria 24 horas." },
      ],
      galeria_titulo: "Conheça o condomínio",
      local_titulo: "",
      local_texto: "",
      local_pontos: [],
      form_titulo: "Veja se você se encaixa",
      form_botao: "Ver minha condição",
      form_nota: "Simulação gratuita, sem compromisso.",
      perguntas: [
        { id: "renda", pergunta: "Qual é a renda mensal da sua família?", opcoes: ["Até R$ 2.850", "R$ 2.850 a R$ 4.700", "R$ 4.700 a R$ 8.600", "Acima de R$ 8.600"] },
        { id: "entrada", pergunta: "Você tem FGTS ou valor para a entrada?", opcoes: ["Sim", "Não", "Não sei"] },
      ],
      final_titulo: "",
      final_texto: "",
      obrigado_titulo: "Recebemos suas respostas",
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
  return {
    cor: corSegura(c.cor, padrao.cor),
    logo_url: urlSegura(c.logo_url),
    fundo_url: urlSegura(c.fundo_url),
    selo: texto(c.selo, 40),
    titulo: texto(c.titulo, 120),
    subtitulo: texto(c.subtitulo, 220),
    destaques: lista(c.destaques, LP_LIMITES.destaques, (i) => {
      const d = obj(i);
      const item = { valor: texto(d.valor, 24), rotulo: texto(d.rotulo, 40) };
      return manter(Boolean(item.valor)) ? item : null;
    }),
    beneficios_titulo: texto(c.beneficios_titulo, 80),
    beneficios: lista(c.beneficios, LP_LIMITES.beneficios, (i) => {
      const d = obj(i);
      const item = { titulo: texto(d.titulo, 60), texto: texto(d.texto, 140) };
      return manter(Boolean(item.titulo)) ? item : null;
    }),
    galeria_titulo: texto(c.galeria_titulo, 80),
    galeria: lista(c.galeria, LP_LIMITES.galeria, (i) => {
      const d = obj(i);
      const url = urlSegura(d.url);
      return url ? { url, legenda: texto(d.legenda, 80) } : null;
    }),
    local_titulo: texto(c.local_titulo, 80),
    local_texto: textoLongo(c.local_texto, 320),
    local_pontos: lista(c.local_pontos, LP_LIMITES.pontos, (i) => {
      const s = texto(i, 60);
      return manter(Boolean(s)) && typeof i === "string" ? s : null;
    }),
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
    rodape: textoLongo(c.rodape, 600),
    politica_url: urlSegura(c.politica_url) ?? "",
    seo_titulo: texto(c.seo_titulo, 70),
    seo_descricao: texto(c.seo_descricao, 160),
  };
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
