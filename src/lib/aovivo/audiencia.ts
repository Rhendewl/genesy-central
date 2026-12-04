// Audiência simulada do modo de demonstração do Ao Vivo.
//
// Serve só para apresentar a plataforma em um evento fictício. O número é
// calculado na hora, por uma função determinística de (configuração, semente,
// segundos desde o início da transmissão): nada é gravado no banco, então não
// entra em métricas, relatórios nem registros de pessoas. Como a semente é a
// sessão e o tempo vem do relógio do servidor, todos os aparelhos veem o mesmo
// número no mesmo instante, e atualizar a página não reinicia a contagem.
//
// Forma da curva:
//   • rampa de entrada nos primeiros minutos (do valor inicial ao patamar);
//   • patamar com 2 ou 3 picos intermediários (o maior chega perto do pico);
//   • queda progressiva até a retenção final perto do encerramento;
//   • deriva lenta + pequenas oscilações para cima e para baixo, proporcionais
//     ao tamanho da audiência;
//   • períodos de estabilidade (o número fica parado por um tempo);
//   • atualizações em intervalos irregulares.
// O resultado é sempre limitado ao intervalo [mínimo, pico].

export type IntensidadeVariacao = "baixa" | "moderada" | "alta";

export interface AudienciaSimulada {
  ativo: boolean;
  /** Espectadores no início da transmissão. */
  inicial: number;
  /** Máximo que o contador pode mostrar. */
  pico: number;
  /** Mínimo que o contador pode mostrar. */
  minimo: number;
  /** Espectadores previstos no encerramento. */
  final: number;
  intensidade: IntensidadeVariacao;
  /** Duração usada na progressão, em minutos. 0 = a duração da transmissão. */
  duracao_min: number;
  /** Cor de fundo da etiqueta "Simulado" no tema claro (#rrggbb). null = padrão discreto. */
  cor_tag_claro: string | null;
  /** Cor de fundo da etiqueta "Simulado" no tema escuro (#rrggbb). null = padrão discreto. */
  cor_tag_escuro: string | null;
  /** Cor do texto da etiqueta no tema claro. null = automática. */
  cor_texto_claro: string | null;
  /** Cor do texto da etiqueta no tema escuro. null = automática. */
  cor_texto_escuro: string | null;
}

export const LIMITE_ESPECTADORES = 100_000;

export const AUDIENCIA_PADRAO: AudienciaSimulada = {
  ativo: false,
  inicial: 40,
  pico: 380,
  minimo: 25,
  final: 140,
  intensidade: "moderada",
  duracao_min: 0,
  cor_tag_claro: null,
  cor_tag_escuro: null,
  cor_texto_claro: null,
  cor_texto_escuro: null,
};

/** Aceita só cor hexadecimal de 6 dígitos (#rrggbb); qualquer outra coisa vira null. */
export function normalizarCor(v: unknown): string | null {
  return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : null;
}

function luminancia(cor: string): number {
  const canal = (i: number) => {
    const c = parseInt(cor.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(0) + 0.7152 * canal(1) + 0.0722 * canal(2);
}

/** Contraste entre duas cores (1 a 21, como no WCAG). */
export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Texto preto ou branco, o que tiver mais contraste com a cor de fundo (para a etiqueta continuar legível). */
export function corTextoSobre(fundo: string): "#111111" | "#ffffff" {
  return contraste("#111111", fundo) >= contraste("#ffffff", fundo) ? "#111111" : "#ffffff";
}

/** Contraste mínimo do texto da etiqueta; abaixo disso a sala troca para preto ou branco. */
export const CONTRASTE_MINIMO_ETIQUETA = 3;

// Fundo do topo da sala (onde fica o contador) e cor discreta padrão em cada tema (iguais a aovivo.css).
const TEMA_SALA = {
  claro: { superficie: "#ffffff", discreto: "#5b6474" },
  escuro: { superficie: "#0e1117", discreto: "#9aa3b2" },
} as const;

export interface CoresEtiqueta {
  /** Fundo preenchido escolhido, ou null (etiqueta só com contorno). */
  fundo: string | null;
  texto: string;
  /** true quando a cor de texto escolhida tinha pouco contraste e foi trocada. */
  ajustado: boolean;
}

/** Cores finais da etiqueta "Simulado" em um tema, sempre legíveis. */
export function coresEtiqueta(cfg: Pick<AudienciaSimulada, "cor_tag_claro" | "cor_tag_escuro" | "cor_texto_claro" | "cor_texto_escuro">, tema: "claro" | "escuro"): CoresEtiqueta {
  const fundo = tema === "escuro" ? cfg.cor_tag_escuro : cfg.cor_tag_claro;
  const escolhido = tema === "escuro" ? cfg.cor_texto_escuro : cfg.cor_texto_claro;
  const base = fundo ?? TEMA_SALA[tema].superficie;
  const automatico = fundo ? corTextoSobre(fundo) : TEMA_SALA[tema].discreto;
  if (!escolhido) return { fundo, texto: automatico, ajustado: false };
  if (contraste(escolhido, base) < CONTRASTE_MINIMO_ETIQUETA) return { fundo, texto: corTextoSobre(base), ajustado: true };
  return { fundo, texto: escolhido, ajustado: false };
}

function inteiro(v: unknown, min: number, max: number, padrao: number): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
}

/** Lê a configuração vinda do banco ou do painel, sem lançar erro. */
export function normalizarAudiencia(raw: unknown): AudienciaSimulada {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const p = AUDIENCIA_PADRAO;
  const intensidade: IntensidadeVariacao = c.intensidade === "baixa" || c.intensidade === "alta" ? c.intensidade : "moderada";
  return {
    ativo: c.ativo === true,
    inicial: inteiro(c.inicial, 0, LIMITE_ESPECTADORES, p.inicial),
    pico: inteiro(c.pico, 1, LIMITE_ESPECTADORES, p.pico),
    minimo: inteiro(c.minimo, 0, LIMITE_ESPECTADORES, p.minimo),
    final: inteiro(c.final, 0, LIMITE_ESPECTADORES, p.final),
    intensidade,
    duracao_min: inteiro(c.duracao_min, 0, 6 * 60, 0),
    cor_tag_claro: normalizarCor(c.cor_tag_claro),
    cor_tag_escuro: normalizarCor(c.cor_tag_escuro),
    cor_texto_claro: normalizarCor(c.cor_texto_claro),
    cor_texto_escuro: normalizarCor(c.cor_texto_escuro),
  };
}

/** Confere se os números fazem sentido juntos. Devolve a mensagem do problema ou null. */
export function validarAudiencia(c: AudienciaSimulada): string | null {
  if (c.minimo > c.pico) return "O limite mínimo precisa ser menor que o pico máximo";
  if (c.inicial < c.minimo || c.inicial > c.pico) return "Os espectadores iniciais precisam ficar entre o limite mínimo e o pico máximo";
  if (c.final < c.minimo || c.final > c.pico) return "A retenção final precisa ficar entre o limite mínimo e o pico máximo";
  return null;
}

// ── Números pseudoaleatórios determinísticos ─────────────────────────────────

function misturar(x: number): number {
  x |= 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

/** Texto (ex.: id da sessão) → número de 32 bits. */
export function sementeDeTexto(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  return misturar(h);
}

/** Valor em [0, 1) fixo para (semente, chaves). */
function sorteio(semente: number, ...chaves: number[]): number {
  let h = semente;
  for (const k of chaves) h = misturar(h ^ misturar((k | 0) + 0x9e3779b9));
  return h / 4294967296;
}

function suave(x: number): number {
  return x * x * (3 - 2 * x);
}

/** Ruído contínuo em [-1, 1] (interpolação entre pontos sorteados). */
function ruidoSuave(semente: number, canal: number, x: number): number {
  const i = Math.floor(x);
  const a = sorteio(semente, canal, i) * 2 - 1;
  const b = sorteio(semente, canal, i + 1) * 2 - 1;
  return a + (b - a) * suave(x - i);
}

// ── Parâmetros por intensidade ───────────────────────────────────────────────

const PERFIL: Record<IntensidadeVariacao, { deriva: number; oscilacao: number; estavel: number; maxPorFatia: number }> = {
  // deriva: variação lenta (fração da audiência); oscilação: salto a cada
  // atualização; estavel: chance de uma janela de 2 min ficar parada;
  // maxPorFatia: até quantas atualizações cabem em 15 s.
  baixa: { deriva: 0.02, oscilacao: 0.006, estavel: 0.4, maxPorFatia: 1 },
  moderada: { deriva: 0.04, oscilacao: 0.014, estavel: 0.25, maxPorFatia: 2 },
  alta: { deriva: 0.07, oscilacao: 0.03, estavel: 0.12, maxPorFatia: 3 },
};

const FATIA_SEG = 15;
const FATIAS_POR_JANELA = 8; // janela de estabilidade = 2 min
const MAX_FATIAS_PARA_TRAS = 48;

interface Curva {
  cfg: AudienciaSimulada;
  semente: number;
  duracaoSeg: number;
  rampaSeg: number;
  quedaSeg: number;
  patamar: number;
  picos: { centro: number; largura: number; altura: number }[];
}

function montarCurva(cfg: AudienciaSimulada, semente: number, duracaoSeg: number): Curva {
  const T = Math.max(120, duracaoSeg);
  const rampaSeg = Math.min(0.35 * T, Math.max(180, Math.min(720, 0.15 * T)));
  const quedaSeg = Math.min(0.4 * T, Math.max(300, Math.min(1500, 0.25 * T)));
  const { inicial, pico, minimo } = cfg;
  const patamar = Math.min(pico, Math.max(minimo, inicial + (pico - inicial) * (0.62 + sorteio(semente, 1) * 0.12)));

  // Picos no meio da transmissão, um em cada trecho; o mais alto toca o pico.
  const meioIni = rampaSeg + 0.05 * T;
  const meioFim = Math.max(meioIni + 60, T - quedaSeg * 0.5);
  const quantos = 2 + Math.floor(sorteio(semente, 2) * 2);
  const maior = Math.floor(sorteio(semente, 3) * quantos);
  const trecho = (meioFim - meioIni) / quantos;
  const picos = Array.from({ length: quantos }, (_, i) => {
    const centro = meioIni + trecho * (i + 0.2 + sorteio(semente, 4, i) * 0.6);
    const largura = Math.max(45, trecho * (0.18 + sorteio(semente, 5, i) * 0.17));
    const altura = (pico - patamar) * (i === maior ? 0.97 : 0.4 + sorteio(semente, 6, i) * 0.4);
    return { centro, largura, altura };
  });
  return { cfg, semente, duracaoSeg: T, rampaSeg, quedaSeg, patamar, picos };
}

/** Valor "ideal" (sem estabilidade nem arredondamento) no segundo t. */
function valorNoTempo(c: Curva, t: number, chaveAtualizacao: number): number {
  const { cfg, semente, duracaoSeg: T, rampaSeg, quedaSeg, patamar } = c;
  const perfil = PERFIL[cfg.intensidade];

  let base: number;
  if (t <= rampaSeg) base = cfg.inicial + (patamar - cfg.inicial) * suave(Math.max(0, t) / rampaSeg);
  else if (t < T - quedaSeg) base = patamar;
  else base = patamar + (cfg.final - patamar) * Math.pow(suave(Math.min(1, (t - (T - quedaSeg)) / quedaSeg)), 0.85);

  // Picos somem durante a queda para o encerramento chegar perto do final.
  const naQueda = t > T - quedaSeg ? Math.min(1, (t - (T - quedaSeg)) / quedaSeg) : 0;
  for (const p of c.picos) base += p.altura * Math.exp(-0.5 * ((t - p.centro) / p.largura) ** 2) * (1 - naQueda);

  // Na rampa as variações são menores, para o crescimento parecer contínuo.
  const peso = Math.min(1, 0.35 + t / rampaSeg);
  const deriva = base * perfil.deriva * ruidoSuave(semente, 7, t / 210) * peso;
  const tamanhoSalto = Math.max(1.2, base * perfil.oscilacao);
  const salto = (sorteio(semente, 8, chaveAtualizacao) * 2 - 1) * tamanhoSalto * peso;
  return base + deriva + salto;
}

/** Momentos de atualização (segundos desde o início) dentro de uma fatia de 15 s. */
function atualizacoesDaFatia(c: Curva, fatia: number): number[] {
  if (fatia < 0) return [];
  const perfil = PERFIL[c.cfg.intensidade];
  const inicioFatia = fatia * FATIA_SEG;
  // Janela parada: fora da rampa e longe do fim, o número pode ficar estável por 2 min.
  const janela = Math.floor(fatia / FATIAS_POR_JANELA);
  const foraDaRampa = inicioFatia > c.rampaSeg && inicioFatia < c.duracaoSeg - c.quedaSeg * 0.6;
  if (foraDaRampa && fatia % FATIAS_POR_JANELA !== 0 && sorteio(c.semente, 9, janela) < perfil.estavel) return [];

  const quantas = Math.floor(sorteio(c.semente, 10, fatia) * (perfil.maxPorFatia + 1));
  const n = c.cfg.intensidade === "baixa" ? quantas : Math.max(1, quantas);
  const tempos: number[] = [];
  for (let i = 0; i < n; i++) tempos.push(inicioFatia + sorteio(c.semente, 11, fatia, i) * FATIA_SEG);
  return tempos.sort((a, b) => a - b);
}

/** Momento da última atualização até o segundo t (0 se nenhuma). */
function ultimaAtualizacao(c: Curva, t: number): number {
  const fatia = Math.floor(t / FATIA_SEG);
  for (let k = fatia; k >= 0 && k > fatia - MAX_FATIAS_PARA_TRAS; k--) {
    const tempos = atualizacoesDaFatia(c, k).filter((x) => x <= t);
    if (tempos.length) return tempos[tempos.length - 1];
  }
  return 0;
}

/**
 * Encosta nos limites de forma suave (o número continua oscilando perto do
 * pico em vez de grudar nele) e, por garantia, corta no intervalo [mínimo, pico].
 */
function limitar(cfg: AudienciaSimulada, valor: number): number {
  const minimo = Math.min(cfg.minimo, cfg.pico);
  const faixa = Math.max(1, (cfg.pico - minimo) * 0.06);
  let v = valor;
  if (v > cfg.pico - faixa) v = cfg.pico - faixa * Math.exp(-(v - (cfg.pico - faixa)) / faixa);
  if (v < minimo + faixa) v = minimo + faixa * Math.exp(-(minimo + faixa - v) / faixa);
  return Math.min(cfg.pico, Math.max(minimo, Math.round(v)));
}

export interface ParametrosContagem {
  cfg: AudienciaSimulada;
  /** Texto fixo por transmissão (id da sessão). */
  semente: string;
  /** Início da transmissão (ms). */
  inicioMs: number;
  /** Duração da transmissão (s); usada quando a configuração não define outra. */
  duracaoTransmissaoSeg: number;
  /** Agora (ms), já no relógio do servidor. */
  agoraMs: number;
}

/** Duração usada no cálculo: a configurada ou a da transmissão. */
export function duracaoEfetivaSeg(cfg: AudienciaSimulada, duracaoTransmissaoSeg: number): number {
  return cfg.duracao_min > 0 ? cfg.duracao_min * 60 : Math.max(60, duracaoTransmissaoSeg);
}

/** Quantos espectadores simulados mostrar agora. */
export function espectadoresSimulados(p: ParametrosContagem): number {
  const curva = montarCurva(p.cfg, sementeDeTexto(p.semente), duracaoEfetivaSeg(p.cfg, p.duracaoTransmissaoSeg));
  const t = Math.max(0, (p.agoraMs - p.inicioMs) / 1000);
  const u = ultimaAtualizacao(curva, t);
  if (u <= 0) return Math.min(p.cfg.pico, Math.max(Math.min(p.cfg.minimo, p.cfg.pico), p.cfg.inicial));
  return limitar(p.cfg, valorNoTempo(curva, u, Math.round(u * 1000)));
}

/** Segundos até a próxima atualização depois de t (para agendar o próximo cálculo). */
export function proximaAtualizacaoEm(p: ParametrosContagem): number {
  const curva = montarCurva(p.cfg, sementeDeTexto(p.semente), duracaoEfetivaSeg(p.cfg, p.duracaoTransmissaoSeg));
  const t = Math.max(0, (p.agoraMs - p.inicioMs) / 1000);
  const fatia = Math.floor(t / FATIA_SEG);
  for (let k = fatia; k < fatia + MAX_FATIAS_PARA_TRAS; k++) {
    const proxima = atualizacoesDaFatia(curva, k).find((x) => x > t);
    if (proxima !== undefined) return proxima - t;
  }
  return FATIA_SEG;
}

/** Pontos da curva para a prévia do painel (segundo, espectadores). */
export function serieAudiencia(cfg: AudienciaSimulada, semente: string, duracaoSeg: number, pontos = 160): { seg: number; valor: number }[] {
  const T = duracaoEfetivaSeg(cfg, duracaoSeg);
  const serie: { seg: number; valor: number }[] = [];
  for (let i = 0; i <= pontos; i++) {
    const seg = (T * i) / pontos;
    serie.push({ seg, valor: espectadoresSimulados({ cfg, semente, inicioMs: 0, duracaoTransmissaoSeg: duracaoSeg, agoraMs: seg * 1000 }) });
  }
  return serie;
}
