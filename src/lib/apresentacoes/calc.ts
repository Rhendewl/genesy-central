import type {
  ApDados,
  ApDeck,
  ApOferta,
  ApDiag,
  ApEdicoes,
  ApInvestimento,
  ApPremissas,
  ApProblema,
  ApResultado,
  Pilar,
} from "./types";

export const SERVICOS: Record<Pilar, string> = {
  trafego: "Gestão de tráfego pago",
  criativos: "Criativos de alta conversão",
  landing: "Landing pages de lançamentos",
  comercial: "Alinhamento e análise comercial",
};

export const PILAR_NOME: Record<Pilar, string> = {
  trafego: "Tráfego",
  criativos: "Criativos",
  landing: "Landing pages",
  comercial: "Comercial",
};

export const DADOS_VAZIOS: ApDados = {
  cliente: "",
  decisor: "",
  tipo: "Imobiliária",
  logo: null,
  mensal: 0,
  desconto: 0,
  comissao: 0,
  meses: 4,
  parcelas: 5,
  inicio: "",
  validade: "",
  instagram: "",
  avatar: null,
  social: false,
  modeloId: null,
  ofertaAjustada: false,
  ofertaOriginal: null,
  clienteId: null,
  coletaId: null,
};

export const DIAG_VAZIO: ApDiag = {
  trafego: null,
  investimento: null,
  investimentoPrevisto: null,
  leads: null,
  qualificados: null,
  criativosNovos: null,
  criativosPreco: null,
  criativosPublico: null,
  landing: null,
  landingMede: null,
  resposta: null,
  tentativas: null,
  registro: null,
  visitas: null,
  vendas: null,
  ticket: null,
  alCorretores: null,
  alQualidade: null,
  alR5: null,
  alR30: null,
  alR2h: null,
  alRmais: null,
  alMsg: null,
  alLig: null,
};

export const PREMISSAS_PADRAO: ApPremissas = {
  qualificacaoReferencia: 60,
  resposta1h: 10,
  resposta24h: 25,
  resposta1d: 35,
  tentativa1: 25,
  tentativa23: 12,
  registroPlanilha: 5,
  registroNada: 10,
  semLanding: 10,
  semPreco: 8,
  precoAsVezes: 4,
  criativosParados: 5,
  semPublico: 5,
  teto: 200,
  visitaReferencia: 5,
  fechamentoReferencia: 8,
  cplReferencia: 40,
  mesesAjuste: 3,
  vendasAnoMin: 8,
  vendasAnoMax: 12,
  comissaoMercado: 5,
};

export const PREMISSAS_ROTULOS: Record<keyof ApPremissas, string> = {
  qualificacaoReferencia: "Qualificação de referência (% dos leads)",
  resposta1h: "Ganho ao responder em minutos, quando hoje leva até 1 h (%)",
  resposta24h: "Ganho quando hoje leva até 24 h (%)",
  resposta1d: "Ganho quando hoje leva mais de 1 dia (%)",
  tentativa1: "Ganho com cadência, quando hoje é 1 tentativa (%)",
  tentativa23: "Ganho com cadência, quando hoje são 2 a 3 (%)",
  registroPlanilha: "Ganho com CRM, quando hoje é planilha (%)",
  registroNada: "Ganho com CRM, quando hoje não registra (%)",
  semLanding: "Ganho com landing page própria (%)",
  semPreco: "Ganho com preço no anúncio, quando nunca mostra (%)",
  precoAsVezes: "Ganho com preço no anúncio, quando mostra às vezes (%)",
  criativosParados: "Ganho com criativos novos todo mês (%)",
  semPublico: "Ganho com anúncio por público (%)",
  teto: "Teto do multiplicador de vendas (%)",
  visitaReferencia: "Leads que visitam numa operação ajustada (% mínimo)",
  fechamentoReferencia: "Visitas que viram venda numa operação ajustada (% mínimo)",
  cplReferencia: "Custo por lead esperado com anúncio da Genesy (R$)",
  mesesAjuste: "Meses até a operação ficar ajustada",
  vendasAnoMin: "Vendas por ano vindas do tráfego, operação ajustada (mínimo)",
  vendasAnoMax: "Vendas por ano vindas do tráfego, operação ajustada (máximo)",
  comissaoMercado: "Comissão por venda para imobiliária e corretor (%)",
};

export const REVELAR_PADRAO = ["virada", "servicos", "problemas", "inclui"];

export const EDICOES_MODELO_PADRAO: ApEdicoes = { textos: {}, fotos: {}, ocultos: ["prova"], revelar: REVELAR_PADRAO, midias: {} };

/**
 * Alinhamento comercial: o slide de preencher as respostas dos corretores fica
 * oculto na apresentação (aparece no modo edição) e os cards do combinado e dos
 * próximos passos entram um a um.
 */
export const EDICOES_ALINHAMENTO_PADRAO: ApEdicoes = {
  textos: {},
  fotos: {},
  ocultos: ["al-respostas"],
  revelar: ["al-pauta", "al-ligar", "al-combinado", "al-medir"],
  midias: {},
  deck: "alinhamento",
};

/**
 * Institucional: apresenta a Genesy (números, clientes, metodologia,
 * resultados), sem diagnóstico nem proposta. Os pilares do Sistema Genesy e os
 * diferenciais entram um a um.
 */
export const EDICOES_INSTITUCIONAL_PADRAO: ApEdicoes = {
  textos: {},
  fotos: {},
  ocultos: [],
  revelar: ["in-diferenca", "in-sistema"],
  midias: {},
  deck: "institucional",
};

/**
 * Mova (Lavie Construções): apresentação comercial de um empreendimento para o
 * comprador, com a identidade do Mova. Os perfis e os próximos passos entram um a um.
 */
export const EDICOES_MOVA_PADRAO: ApEdicoes = {
  textos: {},
  fotos: {},
  ocultos: [],
  revelar: ["mv-perfis", "mv-fim"],
  midias: {},
  deck: "mova",
};

const DECKS_EXTRAS: ApDeck[] = ["alinhamento", "institucional", "mova"];

/** Tipo da apresentação ou do modelo (guardado nas edições). */
export function deckDe(edicoes: Pick<ApEdicoes, "deck"> | null | undefined): ApDeck {
  return edicoes?.deck && DECKS_EXTRAS.includes(edicoes.deck) ? edicoes.deck : "proposta";
}

/** Espaços de imagem dos slides e quantas imagens cada um aceita. */
export const MIDIA_MAX: Record<string, number> = { capa: 7, criativos: 3, landing: 2, social: 9 };

// ── Normalização (dados vindos do banco ou da API) ──────────────────────────

function num(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

function str(value: unknown, max = 200): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function pick<T extends string>(value: unknown, options: readonly T[]): T | null {
  return typeof value === "string" && (options as readonly string[]).includes(value) ? (value as T) : null;
}

function data(value: unknown): string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

export function urlSegura(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (/^https:\/\/[^\s"'<>()]+$/i.test(v)) return v.slice(0, 1000);
  if (/^\/[^\s"'<>()]*$/.test(v) && !v.startsWith("//")) return v.slice(0, 1000);
  return null;
}

export function normalizarDados(raw: unknown): ApDados {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    cliente: str(r.cliente, 120).trim(),
    decisor: str(r.decisor, 80).trim(),
    tipo: str(r.tipo, 40) || DADOS_VAZIOS.tipo,
    logo: urlSegura(r.logo),
    mensal: num(r.mensal, 0, 10_000_000) ?? 0,
    desconto: num(r.desconto, 0, 90) ?? 0,
    meses: Math.round(num(r.meses, 1, 36) ?? 4),
    parcelas: Math.round(num(r.parcelas, 1, 24) ?? 5),
    comissao: num(r.comissao, 0, 100) ?? 0,
    inicio: data(r.inicio),
    validade: data(r.validade),
    instagram: typeof r.instagram === "string" && /^[a-z0-9._]{1,30}$/i.test(r.instagram.replace(/^@/, "")) ? r.instagram.replace(/^@/, "").toLowerCase() : "",
    avatar: urlSegura(r.avatar),
    social: r.social === true,
    modeloId: typeof r.modeloId === "string" && /^[0-9a-f-]{36}$/i.test(r.modeloId) ? r.modeloId : null,
    ofertaAjustada: r.ofertaAjustada === true,
    ofertaOriginal: normalizarOferta(r.ofertaOriginal),
    clienteId: typeof r.clienteId === "string" && /^[0-9a-f-]{36}$/i.test(r.clienteId) ? r.clienteId : null,
    coletaId: typeof r.coletaId === "string" && /^[0-9a-f-]{36}$/i.test(r.coletaId) ? r.coletaId : null,
  };
}

export function normalizarOferta(raw: unknown): ApOferta | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  return {
    mensal: num(r.mensal, 0, 10_000_000) ?? 0,
    desconto: num(r.desconto, 0, 90) ?? 0,
    meses: Math.round(num(r.meses, 1, 36) ?? 4),
    parcelas: Math.round(num(r.parcelas, 1, 24) ?? 5),
    comissao: num(r.comissao, 0, 100) ?? 0,
    validade: data(r.validade),
  };
}

export function normalizarDiag(raw: unknown): ApDiag {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const q = num(r.qualificados, 0, 10);
  const inv = num(r.investimento, 0, 100_000_000);
  // Diagnósticos de antes da pergunta: com verba informada, há tráfego.
  const trafego = pick(r.trafego, ["sim", "nao"] as const) ?? (inv && inv > 0 ? "sim" : null);
  return {
    trafego,
    investimento: inv,
    investimentoPrevisto: num(r.investimentoPrevisto, 0, 100_000_000),
    leads: num(r.leads, 0, 10_000_000),
    qualificados: q === null ? null : Math.round(q),
    criativosNovos: pick(r.criativosNovos, ["0-2", "3-5", "6+"] as const),
    criativosPreco: pick(r.criativosPreco, ["sempre", "as-vezes", "nao"] as const),
    criativosPublico: pick(r.criativosPublico, ["sim", "nao"] as const),
    landing: pick(r.landing, ["sim", "nao"] as const),
    landingMede: pick(r.landingMede, ["sim", "nao"] as const),
    resposta: pick(r.resposta, ["5m", "1h", "24h", "1d"] as const),
    tentativas: pick(r.tentativas, ["1", "2-3", "4-6", "7+"] as const),
    registro: pick(r.registro, ["crm", "planilha", "nada"] as const),
    visitas: num(r.visitas, 0, 100),
    vendas: num(r.vendas, 0, 100_000),
    ticket: num(r.ticket, 0, 1_000_000_000),
    alCorretores: inteiro(r.alCorretores, 999),
    alQualidade: (() => {
      const v = num(r.alQualidade, 0, 10);
      return v === null ? null : Math.round(v * 10) / 10;
    })(),
    alR5: inteiro(r.alR5, 999),
    alR30: inteiro(r.alR30, 999),
    alR2h: inteiro(r.alR2h, 999),
    alRmais: inteiro(r.alRmais, 999),
    alMsg: inteiro(r.alMsg, 999),
    alLig: inteiro(r.alLig, 999),
  };
}

function inteiro(value: unknown, max: number): number | null {
  const v = num(value, 0, max);
  return v === null ? null : Math.round(v);
}

export function normalizarPremissas(raw: unknown): ApPremissas {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = { ...PREMISSAS_PADRAO };
  (Object.keys(PREMISSAS_PADRAO) as (keyof ApPremissas)[]).forEach((key) => {
    const v = num(r[key], 0, key === "teto" ? 1000 : key === "cplReferencia" ? 5000 : key === "mesesAjuste" ? 12 : key === "comissaoMercado" ? 100 : 300);
    if (v !== null) out[key] = v;
  });
  if (out.teto < 100) out.teto = 100;
  return out;
}

export function normalizarEdicoes(raw: unknown, padrao: ApEdicoes = EDICOES_MODELO_PADRAO): ApEdicoes {
  const r = (raw && typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  if (!r) return structuredClone(padrao);
  const textos: ApEdicoes["textos"] = {};
  const rawTextos = (r.textos && typeof r.textos === "object" ? r.textos : {}) as Record<string, Record<string, unknown>>;
  for (const [key, value] of Object.entries(rawTextos).slice(0, 500)) {
    if (!/^[a-z0-9.-]{1,40}$/i.test(key) || !value || typeof value !== "object") continue;
    const item: ApEdicoes["textos"][string] = {};
    if (typeof value.t === "string") item.t = value.t.slice(0, 600);
    const a = pick(value.a, ["left", "center", "right"] as const);
    if (a) item.a = a;
    const s = num(value.s, 0.4, 3);
    if (s !== null) item.s = Math.round(s * 100) / 100;
    const x = num(value.x, -1600, 1600);
    const y = num(value.y, -900, 900);
    if (x !== null) item.x = Math.round(x);
    if (y !== null) item.y = Math.round(y);
    if (Object.keys(item).length) textos[key] = item;
  }
  const fotos: ApEdicoes["fotos"] = {};
  const rawFotos = (r.fotos && typeof r.fotos === "object" ? r.fotos : {}) as Record<string, Record<string, unknown>>;
  for (const [key, value] of Object.entries(rawFotos).slice(0, 60)) {
    if (!/^[a-z0-9-]{1,30}$/i.test(key) || !value || typeof value !== "object") continue;
    const src = urlSegura(value.src);
    if (!src) continue;
    fotos[key] = {
      src,
      lado: pick(value.lado, ["l", "r", "f"] as const) ?? "r",
      fade: num(value.fade, 5, 90) ?? 45,
      pos: num(value.pos, 0, 100) ?? 50,
    };
  }
  const ocultos = Array.isArray(r.ocultos)
    ? r.ocultos.filter((v): v is string => typeof v === "string" && /^[a-z0-9-]{1,30}$/.test(v)).slice(0, 60)
    : [...padrao.ocultos];
  const revelar = Array.isArray(r.revelar)
    ? r.revelar.filter((v): v is string => typeof v === "string" && /^[a-z0-9-]{1,30}$/.test(v)).slice(0, 60)
    : [...padrao.revelar];
  const midias: ApEdicoes["midias"] = {};
  const rawMidias = (r.midias && typeof r.midias === "object" ? r.midias : {}) as Record<string, unknown>;
  for (const [slot, max] of Object.entries(MIDIA_MAX)) {
    const lista = rawMidias[slot];
    if (!Array.isArray(lista)) continue;
    const urls = lista.map(urlSegura).filter((u): u is string => !!u).slice(0, max);
    if (urls.length) midias[slot] = urls;
  }
  const out: ApEdicoes = { textos, fotos, ocultos, revelar, midias };
  if (r.deck === "alinhamento" || r.deck === "institucional" || r.deck === "mova") out.deck = r.deck;
  if (Array.isArray(r.proprias)) {
    out.proprias = r.proprias.filter((v): v is string => typeof v === "string" && /^(midia|foto):[a-z0-9-]{1,30}$/i.test(v)).slice(0, 80);
  }
  return out;
}

/**
 * Imagens herdadas do modelo: cada espaço de imagem (capa, criativos, landing,
 * posts) e cada foto de slide que a apresentação não definiu por conta própria
 * segue o que está no modelo agora. Assim, imagem enviada no modelo aparece em
 * todas as apresentações criadas a partir dele.
 *
 * Apresentações antigas (sem `proprias`): conta como própria a imagem que
 * existe e é diferente da do modelo.
 */
export function herdarImagens(ap: ApEdicoes, modelo: ApEdicoes): ApEdicoes {
  const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const proprias = new Set(ap.proprias ?? []);
  if (!ap.proprias) {
    for (const [slot, v] of Object.entries(ap.midias)) if (!igual(v, modelo.midias[slot])) proprias.add(`midia:${slot}`);
    for (const [id, f] of Object.entries(ap.fotos)) if (!igual(f, modelo.fotos[id])) proprias.add(`foto:${id}`);
  }
  const midias = { ...ap.midias };
  for (const slot of Object.keys(MIDIA_MAX)) {
    if (proprias.has(`midia:${slot}`)) continue;
    if (modelo.midias[slot]?.length) midias[slot] = [...modelo.midias[slot]];
    else delete midias[slot];
  }
  const fotos = { ...ap.fotos };
  for (const id of Array.from(new Set([...Object.keys(ap.fotos), ...Object.keys(modelo.fotos)]))) {
    if (proprias.has(`foto:${id}`)) continue;
    if (modelo.fotos[id]) fotos[id] = { ...modelo.fotos[id] };
    else delete fotos[id];
  }
  return { ...ap, midias, fotos, proprias: Array.from(proprias) };
}

// ── Investimento ────────────────────────────────────────────────────────────

export function calcularInvestimento(d: Pick<ApDados, "mensal" | "desconto" | "meses" | "parcelas">): ApInvestimento {
  const meses = Math.max(1, Math.round(d.meses || 4));
  const parcelas = Math.max(1, Math.round(d.parcelas || 1));
  const desconto = Math.min(90, Math.max(0, d.desconto || 0));
  const totalMensal = Math.max(0, d.mensal || 0) * meses;
  const integral = Math.round(totalMensal * (1 - desconto / 100) * 100) / 100;
  const economia = Math.round((totalMensal - integral) * 100) / 100;
  return {
    mensal: Math.max(0, d.mensal || 0),
    meses,
    totalMensal,
    integral,
    economia,
    desconto,
    parcelas,
    parcela: Math.round((integral / parcelas) * 100) / 100,
  };
}

// ── Diagnóstico ─────────────────────────────────────────────────────────────

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function statusDaNota(nota: number | null): "crit" | "warn" | "ok" | "none" {
  if (nota === null) return "none";
  if (nota >= 75) return "ok";
  if (nota >= 50) return "warn";
  return "crit";
}

export const STATUS_ROTULO = { crit: "Crítico", warn: "Atenção", ok: "Saudável", none: "Sem dados" } as const;

const RESPOSTA_TEXTO = { "5m": "até 5 minutos", "1h": "até 1 hora", "24h": "até 24 horas", "1d": "mais de 1 dia" } as const;

/**
 * Respostas que valem no cálculo: sem tráfego pago, as de anúncio não contam;
 * sem página própria, a medição da página não conta (ficam guardadas caso a
 * resposta mude na reunião).
 */
export function diagEfetivo(d: ApDiag): ApDiag {
  const e = { ...d };
  if (e.trafego === "nao") {
    e.investimento = null;
    e.qualificados = null;
    e.criativosNovos = null;
    e.criativosPreco = null;
    e.criativosPublico = null;
  }
  if (e.landing !== "sim") e.landingMede = null;
  if (e.trafego !== "nao") e.investimentoPrevisto = null;
  return e;
}

/**
 * Vendas por mês em linguagem de reunião: "2,5 vendas por mês", "1 venda por mês",
 * "cerca de 2 vendas por trimestre", "1 venda a cada 3 meses".
 */
export function ritmoVendas(porMes: number | null): string {
  if (porMes === null || !Number.isFinite(porMes) || porMes <= 0.001) return "nenhuma venda";
  if (porMes >= 1.05) return `${fmtNum(porMes, porMes < 10 ? 1 : 0)} vendas por mês`;
  if (porMes >= 0.95) return "1 venda por mês";
  const ano = Math.round(porMes * 12);
  return ano < 1 ? "menos de 1 venda por ano" : ano === 1 ? "1 venda por ano" : `${ano} vendas por ano`;
}

/** Faixa de vendas: "8 a 12 vendas por ano", "2 a 3 vendas por mês" (mesma unidade nas duas pontas). */
export function faixaVendas(min: number | null, max: number | null): string {
  if (min === null || max === null) return ritmoVendas(min ?? max);
  if (Math.abs(max - min) < 0.01) return ritmoVendas(min);
  if (min >= 0.95) {
    const fa = fmtNum(min, min < 10 ? 1 : 0);
    const fb = fmtNum(max, max < 10 ? 1 : 0);
    return fa === fb ? ritmoVendas(max) : `${fa} a ${fb} vendas por mês`;
  }
  const a = Math.max(1, Math.round(min * 12));
  const b = Math.round(max * 12);
  return a === b ? ritmoVendas(min) : `${a} a ${b} vendas por ano`;
}

/** Valor curto para títulos: "R$ 667 mil", "R$ 1,2 milhão". */
export function brlCurto(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) {
    const m = v / 1_000_000;
    return `R$ ${fmtNum(m, m < 10 ? 1 : 0)} ${Math.abs(m) < 2 ? "milhão" : "milhões"}`;
  }
  if (a >= 10_000) return `R$ ${fmtNum(Math.round(v / 1000), 0)} mil`;
  return brl(v);
}

/**
 * Quanto uma venda deixa para o cliente e quantas mensalidades da Genesy paga.
 * Imobiliária e corretor: a comissão; incorporadora e construtora: o VGV.
 */
export function retornoVenda(dados: Pick<ApDados, "tipo" | "mensal">, ticket: number | null, p: ApPremissas = PREMISSAS_PADRAO) {
  if (!ticket || ticket <= 0) return null;
  const porComissao = !/incorporadora|construtora/i.test(dados.tipo);
  const valor = porComissao ? (ticket * p.comissaoMercado) / 100 : ticket;
  const meses = dados.mensal > 0 ? valor / dados.mensal : null;
  return { porComissao, valor, meses };
}

export function diagnosticar(bruto: ApDiag, p: ApPremissas = PREMISSAS_PADRAO): ApResultado {
  const d = diagEfetivo(bruto);
  const inv = d.investimento && d.investimento > 0 ? d.investimento : null;
  const leads = d.leads && d.leads > 0 ? d.leads : null;
  const q = d.qualificados;

  const custoPorLead = inv && leads ? inv / leads : null;
  const custoPorLeadQualificado = inv && leads && q ? inv / (leads * (q / 10)) : null;
  const verbaSemPerfil = inv && q !== null ? inv * (1 - q / 10) : null;

  const problemas: ApProblema[] = [];
  const add = (pilar: Pilar, gravidade: 2 | 3, titulo: string, custo: string, servico = SERVICOS[pilar]) =>
    problemas.push({ pilar, gravidade, titulo, custo, servico });

  // Tráfego
  let notaTrafego: number | null = null;
  if (d.trafego === "nao") {
    notaTrafego = 15;
    add("trafego", 3, "Nenhum investimento em tráfego pago", "Os leads dependem de indicação e portais: sem controle de volume, de perfil nem de custo.");
  }
  if (q !== null) {
    notaTrafego = clamp(q * 12.5);
    if (q <= 6) {
      const sem = 100 - q * 10;
      add(
        "trafego",
        q <= 4 ? 3 : 2,
        `${sem}% dos leads não têm perfil para comprar`,
        verbaSemPerfil ? `${brl(verbaSemPerfil)} por mês vão para quem não compra.` : "Boa parte da verba paga conversa com quem não pode comprar.",
      );
    }
  }
  if (d.vendas === 0 && inv) {
    notaTrafego = notaTrafego === null ? 30 : Math.min(notaTrafego, 30);
    add("trafego", 3, "Nenhuma venda com origem nos anúncios no último mês", `${brl(inv)} por mês investidos sem venda medida.`, "Tráfego + análise comercial");
  }

  // Criativos
  let notaCriativos: number | null = null;
  if (d.criativosNovos || d.criativosPreco || d.criativosPublico) {
    let n = 100;
    if (d.criativosNovos === "0-2") {
      n -= 35;
      add("criativos", 2, "Os mesmos anúncios rodam por semanas", "O público cansa, o custo por lead sobe e a qualidade cai.");
    } else if (d.criativosNovos === "3-5") n -= 10;
    if (d.criativosPreco === "nao") {
      n -= 35;
      add("criativos", 3, "Os anúncios não mostram preço nem condição", "Chega curioso, e o corretor passa o dia filtrando quem não pode comprar.");
    } else if (d.criativosPreco === "as-vezes") {
      n -= 15;
      add("criativos", 2, "Só parte dos anúncios mostra preço ou condição", "Parte dos leads chega sem saber se o imóvel cabe no bolso.");
    }
    if (d.criativosPublico === "nao") {
      n -= 25;
      add("criativos", 2, "Uma mensagem só para morador, investidor e quem mora fora", "Quem não se reconhece no anúncio não clica, e quem clica chega sem contexto.");
    }
    notaCriativos = clamp(n);
  }

  // Landing pages
  let notaLanding: number | null = null;
  if (d.landing) {
    let n = 100;
    if (d.landing === "nao") {
      n -= 50;
      add("landing", 3, "Lançamentos sem página própria", "O lead decide com metade da informação e chega frio ao atendimento.");
    }
    if (d.landingMede === "nao") {
      n -= 30;
      add("landing", 2, "Ninguém sabe quantos visitantes viram lead", "Sem esse número, não dá para saber se o problema está no anúncio ou na página.");
    }
    notaLanding = clamp(n);
  }

  // Comercial
  let notaComercial: number | null = null;
  if (d.resposta || d.tentativas || d.registro || d.visitas !== null) {
    let n = 100;
    if (d.resposta === "1d" || d.resposta === "24h") {
      n -= d.resposta === "1d" ? 45 : 30;
      add("comercial", 3, `O lead espera ${RESPOSTA_TEXTO[d.resposta]} pelo primeiro contato`, "Nesse tempo ele já conversou com outro corretor.");
    } else if (d.resposta === "1h") {
      n -= 10;
      add("comercial", 2, "O lead espera até 1 hora pelo primeiro contato", "O interesse é maior nos primeiros minutos depois do cadastro.");
    }
    if (d.tentativas === "1") {
      n -= 30;
      add("comercial", 3, "O time desiste do lead depois de uma tentativa", "Quem não atendeu a primeira ligação vira lead perdido.");
    } else if (d.tentativas === "2-3") {
      n -= 20;
      add("comercial", 2, "O time desiste do lead depois de 2 ou 3 tentativas", "Sem cadência, quem estava ocupado na hora da ligação nunca mais é procurado.");
    } else if (d.tentativas === "4-6") n -= 5;
    if (d.registro === "nada") {
      n -= 30;
      add("comercial", 3, "Os leads não ficam registrados em lugar nenhum", "Ninguém sabe qual campanha gera venda nem qual corretor converte.");
    } else if (d.registro === "planilha") {
      n -= 15;
      add("comercial", 2, "Leads espalhados em planilha e WhatsApp", "Follow-up e análise dependem da memória de cada corretor.");
    }
    if (d.visitas !== null && d.visitas < 5) {
      n -= d.visitas < 2 ? 20 : 10;
      const custoVisita = inv && leads && d.visitas > 0 ? inv / (leads * (d.visitas / 100)) : null;
      add(
        "comercial",
        d.visitas < 2 ? 3 : 2,
        `Só ${fmtNum(d.visitas)} de cada 100 leads chegam à visita`,
        custoVisita ? `Cada visita custa ${brl(custoVisita)} em anúncio.` : "Quase nenhum lead chega ao plantão ou ao decorado.",
      );
    }
    notaComercial = clamp(n);
  }

  const pesos: [number | null, number][] = [
    [notaTrafego, 25],
    [notaCriativos, 20],
    [notaLanding, 20],
    [notaComercial, 35],
  ];
  const validos = pesos.filter(([n]) => n !== null) as [number, number][];
  const nota = validos.length ? clamp(validos.reduce((s, [n, w]) => s + n * w, 0) / validos.reduce((s, [, w]) => s + w, 0)) : null;

  // Multiplicador de vendas (premissas internas)
  let mult = 1;
  if (q !== null && q * 10 < p.qualificacaoReferencia) mult *= Math.min(p.qualificacaoReferencia / Math.max(q * 10, 5), 2);
  if (d.resposta === "1h") mult *= 1 + p.resposta1h / 100;
  if (d.resposta === "24h") mult *= 1 + p.resposta24h / 100;
  if (d.resposta === "1d") mult *= 1 + p.resposta1d / 100;
  if (d.tentativas === "1") mult *= 1 + p.tentativa1 / 100;
  if (d.tentativas === "2-3") mult *= 1 + p.tentativa23 / 100;
  if (d.registro === "planilha") mult *= 1 + p.registroPlanilha / 100;
  if (d.registro === "nada") mult *= 1 + p.registroNada / 100;
  if (d.landing === "nao") mult *= 1 + p.semLanding / 100;
  if (d.criativosPreco === "nao") mult *= 1 + p.semPreco / 100;
  if (d.criativosPreco === "as-vezes") mult *= 1 + p.precoAsVezes / 100;
  if (d.criativosNovos === "0-2") mult *= 1 + p.criativosParados / 100;
  if (d.criativosPublico === "nao") mult *= 1 + p.semPublico / 100;
  mult = Math.min(mult, Math.max(1, p.teto / 100));

  // Funil de vendas: leads × % que visita × % das visitas que vira venda.
  // Hoje: as taxas do cliente (visitas informadas; fechamento tirado das vendas
  // informadas, ou o de referência). Com a operação ajustada: a % de visitas sobe
  // pelo multiplicador e nunca fica abaixo da referência (é o que o comercial
  // ajustado entrega); o fechamento fica no maior entre o do cliente e o de
  // referência; e, sem tráfego hoje, entram os leads que a verba prevista traz.
  const ticket = d.ticket !== null && d.ticket > 0 ? d.ticket : null;
  const leadsNovos =
    d.trafego === "nao" && d.investimentoPrevisto && d.investimentoPrevisto > 0 && p.cplReferencia > 0 ? d.investimentoPrevisto / p.cplReferencia : null;
  let vendasHoje: number | null = null;
  let vendasPossiveis: number | null = null;
  let taxas: ApResultado["taxas"] = null;
  let funil = 0;
  if (leads || leadsNovos) {
    const l = leads ?? 0;
    const visitaHoje = (d.visitas ?? p.visitaReferencia) / 100;
    const fechRef = p.fechamentoReferencia / 100;
    const visitasMes = l * visitaHoje;
    const fechamentoHoje = d.vendas !== null && d.vendas > 0 && visitasMes > 0 ? Math.min(1, d.vendas / visitasMes) : fechRef;
    vendasHoje = d.vendas !== null ? d.vendas : visitasMes * fechamentoHoje;
    const visitaAjustada = Math.min(0.3, Math.max(visitaHoje * mult, p.visitaReferencia / 100));
    const fechamentoAjustado = Math.max(fechamentoHoje, fechRef);
    funil = (l + (leadsNovos ?? 0)) * visitaAjustada * fechamentoAjustado;
    // Nunca abaixo do que já vende hoje com os ganhos de processo aplicados.
    vendasPossiveis = Math.max(funil, vendasHoje * mult, vendasHoje);
    taxas = { visitaHoje: visitaHoje * 100, visitaAjustada: visitaAjustada * 100, fechamentoHoje: fechamentoHoje * 100, fechamentoAjustado: fechamentoAjustado * 100 };
  } else if (d.vendas !== null && d.vendas > 0) {
    vendasHoje = d.vendas;
    vendasPossiveis = d.vendas * mult;
  }
  // Média da Genesy com a operação ajustada (vendas vindas do tráfego): é o piso do
  // cenário ajustado. Sem tráfego hoje, essas vendas somam às que já existem.
  const anoMin = Math.max(0, Math.min(p.vendasAnoMin, p.vendasAnoMax));
  const anoMax = Math.max(p.vendasAnoMin, p.vendasAnoMax);
  let vendasPossiveisMin: number | null = null;
  let vendasPossiveisMax: number | null = null;
  if (vendasHoje !== null || leads || d.trafego) {
    const hoje = vendasHoje ?? 0;
    const piso = (ano: number) => (d.trafego === "nao" ? hoje + ano / 12 : ano / 12);
    const proprio = Math.max(funil, hoje * mult, hoje);
    vendasPossiveisMin = Math.max(proprio, piso(anoMin));
    vendasPossiveisMax = Math.max(proprio, piso(anoMax));
    vendasPossiveis = (vendasPossiveisMin + vendasPossiveisMax) / 2;
    if (vendasHoje === null) vendasHoje = 0;
  }
  const vgvAtual = vendasHoje !== null && ticket ? vendasHoje * ticket : null;
  const vgvPotencial = vendasPossiveis !== null && ticket ? vendasPossiveis * ticket : null;
  const vgvPotencialMin = vendasPossiveisMin !== null && ticket ? vendasPossiveisMin * ticket : null;
  const vgvPotencialMax = vendasPossiveisMax !== null && ticket ? vendasPossiveisMax * ticket : null;
  const perdaMes = vgvAtual !== null && vgvPotencial !== null ? vgvPotencial - vgvAtual : null;
  const vendasExtras = vendasHoje !== null && vendasPossiveis !== null ? vendasPossiveis - vendasHoje : null;
  // Verba que não vira venda: sem venda nenhuma, a verba toda; senão, a parte que vai para leads sem perfil.
  const verbaDesperdicada = inv ? (d.vendas === 0 ? inv : verbaSemPerfil) : null;

  problemas.sort((a, b) => b.gravidade - a.gravidade);

  const contar = (pilar: Pilar) => problemas.filter((x) => x.pilar === pilar).length;
  const resumoPontos = (pilar: Pilar, nota: number | null) => {
    if (nota === null) return "";
    const n = contar(pilar);
    return n ? `${n} ${n === 1 ? "ponto" : "pontos"} onde a venda escapa` : "Sem pontos críticos";
  };

  return {
    custoPorLead,
    custoPorLeadQualificado,
    verbaSemPerfil,
    pilares: {
      trafego: { nota: notaTrafego, resumo: q !== null ? `${q * 10}% dos leads com perfil de compra` : resumoPontos("trafego", notaTrafego) },
      criativos: { nota: notaCriativos, resumo: resumoPontos("criativos", notaCriativos) },
      landing: { nota: notaLanding, resumo: resumoPontos("landing", notaLanding) },
      comercial: {
        nota: notaComercial,
        resumo: d.resposta ? `Primeiro contato em ${RESPOSTA_TEXTO[d.resposta]}` : resumoPontos("comercial", notaComercial),
      },
    },
    nota,
    problemas,
    vgvAtual,
    vgvPotencial,
    perdaMes,
    vendasExtras,
    vendasHoje,
    vendasPossiveis,
    vendasPossiveisMin,
    vendasPossiveisMax,
    vgvPotencialMin,
    vgvPotencialMax,
    verbaDesperdicada,
    leadsNovos,
    taxas,
    mesesAjuste: Math.round(p.mesesAjuste),
    multiplicador: mult,
  };
}

// ── Formatação e textos ─────────────────────────────────────────────────────

export function brl(value: number, centavos = false): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: centavos ? 2 : 0,
    maximumFractionDigits: centavos ? 2 : 0,
  });
}

export function fmtNum(value: number, casas = 0): string {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas });
}

/** Interpreta "12.500", "12500", "12.500,50" ou "R$ 3.000" como número. */
export function lerNumeroBR(texto: string): number | null {
  const limpo = texto.replace(/[^\d,.-]/g, "");
  if (!limpo) return null;
  const normal = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo.replace(/\.(?=\d{3}(\D|$))/g, "");
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function dataPorExtenso(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "";
  return `${d} de ${MESES[m - 1]}`;
}

export function proximaSegunda(hoje = new Date()): string {
  const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const dias = (8 - d.getDay()) % 7 || 7;
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Valores que os textos editáveis podem usar entre chaves, como {cliente}. */
export function tokens(dados: ApDados, r: ApResultado, hoje = new Date()): Record<string, string> {
  const inv = calcularInvestimento(dados);
  const cliente = dados.cliente || "Cliente";
  return {
    cliente,
    /** Primeiro nome (apresentações para uma pessoa, como a do Mova). */
    nome: (dados.cliente || "").trim().split(/\s+/)[0] || "Você",
    decisor: dados.decisor || `o time da ${cliente}`,
    inicio: dataPorExtenso(dados.inicio || proximaSegunda(hoje)),
    hoje: `${hoje.getDate()} de ${MESES[hoje.getMonth()]} de ${hoje.getFullYear()}`,
    frentes: dados.social ? "Cinco" : "Quatro",
    handle: dados.instagram ? `@${dados.instagram}` : `@${(dados.cliente || "cliente").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24) || "cliente"}`,
    nota: r.nota === null ? "—" : String(r.nota),
    problemas: String(r.problemas.length),
    perda: r.perdaMes === null ? "—" : brlCurto(r.perdaMes),
    perda_ano: r.perdaMes === null ? "—" : brl(r.perdaMes * 12),
    ajuste: `${r.mesesAjuste} ${r.mesesAjuste === 1 ? "mês" : "meses"}`,
    mensal: brl(inv.mensal),
    integral: brl(inv.integral),
    economia: brl(inv.economia),
    desconto: `${fmtNum(inv.desconto, 1)}%`,
    parcela: brl(inv.parcela, true),
    parcelas: String(inv.parcelas),
    meses: String(inv.meses),
    comissao: dados.comissao > 0 ? `${fmtNum(dados.comissao, 1)}%` : "",
  };
}

// ── Alinhamento comercial ───────────────────────────────────────────────────

export interface ApAlinhamento {
  corretores: number | null;
  /** Nota média da qualidade dos leads (0 a 10). */
  qualidade: number | null;
  /** Tempo do primeiro contato, em % de quem respondeu (somam 100). Nulo sem respostas. */
  tempo: { r5: number; r30: number; r2h: number; rmais: number; total: number } | null;
  /** Primeiro contato em % (somam 100). Nulo sem respostas. */
  contato: { msg: number; lig: number; total: number } | null;
}

/** Arredonda partes para % inteiros que somam exatamente 100 (maior resto). */
export function porcentagens(partes: number[]): number[] {
  const total = partes.reduce((s, v) => s + v, 0);
  if (total <= 0) return partes.map(() => 0);
  const brutos = partes.map((v) => (v / total) * 100);
  const base = brutos.map(Math.floor);
  let falta = 100 - base.reduce((s, v) => s + v, 0);
  const ordem = brutos.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of ordem) {
    if (falta <= 0) break;
    base[i] += 1;
    falta -= 1;
  }
  return base;
}

export function alinhamento(d: ApDiag): ApAlinhamento {
  const n = (v: number | null) => (v === null || !Number.isFinite(v) ? 0 : Math.max(0, v));
  const t = [n(d.alR5), n(d.alR30), n(d.alR2h), n(d.alRmais)];
  const totalT = t.reduce((s, v) => s + v, 0);
  const pt = porcentagens(t);
  const c = [n(d.alMsg), n(d.alLig)];
  const totalC = c[0] + c[1];
  const pc = porcentagens(c);
  return {
    corretores: d.alCorretores,
    qualidade: d.alQualidade,
    tempo: totalT > 0 ? { r5: pt[0], r30: pt[1], r2h: pt[2], rmais: pt[3], total: totalT } : null,
    contato: totalC > 0 ? { msg: pc[0], lig: pc[1], total: totalC } : null,
  };
}

/** Variáveis dos textos do alinhamento: {corretores}, {qualidade}, {msg_pct}, {lig_pct}, {r5_pct}, {depois5_pct}. */
export function tokensAlinhamento(d: ApDiag): Record<string, string> {
  const a = alinhamento(d);
  const pct = (v: number | undefined) => (v === undefined ? "—" : `${v}%`);
  return {
    corretores: a.corretores === null ? "—" : String(a.corretores),
    qualidade: a.qualidade === null ? "—" : fmtNum(a.qualidade, 1),
    msg_pct: pct(a.contato?.msg),
    lig_pct: pct(a.contato?.lig),
    r5_pct: pct(a.tempo?.r5),
    depois5_pct: a.tempo ? `${100 - a.tempo.r5}%` : "—",
  };
}

export function preencher(texto: string, valores: Record<string, string>): string {
  return texto.replace(/\{([a-z_]+)\}/g, (inteiro, chave: string) => (chave in valores ? valores[chave] : inteiro));
}
