// Regras do Ritmo sem banco nem tela: semana, meta, avisos e ligação com o Instagram.
// Tudo no horário de Fortaleza, que não tem horário de verão (UTC-3).

export type TipoPauta = "reel" | "carrossel" | "stories" | "frase";
export type StatusPauta = "sugerida" | "pronta" | "gravada" | "publicada" | "descartada";
export type Tom = "leve" | "direto" | "firme";

export interface Fonte { nome: string; url: string }
export interface Pauta {
  id: string;
  tipo: TipoPauta;
  titulo: string;
  aberturas: string[];
  abertura: number;
  roteiro: string;
  porque: string | null;
  observacao: string | null;
  fontes: Fonte[];
  segundos: number | null;
  publicar_em: string | null;
  status: StatusPauta;
  gravada_em: string | null;
  publicada_em: string | null;
  ig_media_id: string | null;
  ig_permalink: string | null;
  ig_ignorar: string[];
  /** "manual" ou quem escreveu (claude). */
  origem?: string;
  original?: { aberturas: string[]; roteiro: string } | null;
  motivo_descarte?: string | null;
  /** Post que deu certo e serviu de base (o agente diz o que se repete). */
  inspiracao?: { media_id: string; link: string | null; legenda: string; motivo: string } | null;
  /** Como gravar, tirado das fichas dos melhores posts. */
  gravacao?: string | null;
  /** Ele já agendou no Instagram: no horário marcado a pauta vai sozinha pra "No ar". */
  programada?: boolean;
  /** Legenda do post com hashtags (reel e carrossel; na frase a legenda é o roteiro). */
  legenda?: string | null;
}
/** A legenda que vai no post. */
export const legendaDe = (p: Pick<Pauta, "tipo" | "roteiro" | "legenda">) => (p.tipo === "frase" ? p.roteiro : p.legenda ?? "").trim();
export interface Rodada { id: string; origem: "agenda" | "pedido"; tema: string | null; pedida_em: string; entregue_em: string | null; apresentada_em?: string | null; quantidade: number; resumo: string | null; descartes: Array<{ assunto: string; motivo: string }> }
export interface ConfigAvisos { ativo: boolean; hora: string; tom: Tom; relembrar: boolean; domingo: boolean; ideias: boolean; instagram: string | null }
export interface PostInstagram { id: string; tipo: "reel" | "carrossel" | "foto"; publicado_em: string; permalink: string | null }
/** Posts da semana por formato. `foto` = post estático (frase do caderno ou foto solta). */
export interface Contagem { reel: number; carrossel: number; foto: number; stories: number }

export const TIPOS: Record<TipoPauta, { nome: string; um: string; varios: string }> = {
  reel: { nome: "Reel", um: "reel", varios: "reels" },
  carrossel: { nome: "Carrossel", um: "carrossel", varios: "carrosséis" },
  stories: { nome: "Stories", um: "dia de stories", varios: "dias de stories" },
  /** Foto de um caderno com uma frase escrita à mão. As frases ficam em "aberturas"; o roteiro é a legenda. Fica fora da meta. */
  frase: { nome: "Frase", um: "frase", varios: "frases" },
};
/** Meta da semana: 3 posts, de qualquer formato do feed (reel, carrossel ou estático). Mudou em 30/12/2026; antes era 2 reels e 1 carrossel. Stories ficam fora. */
export const META_POSTS = 3;
/** Os formatos de pauta que contam para a meta e para as peças do andar. */
export const TIPOS_META: TipoPauta[] = ["reel", "carrossel", "frase"];
/** Posts do feed na contagem. */
export const postsDa = (c: Contagem) => c.reel + c.carrossel + c.foto;
/** Tipo do post no Instagram que corresponde à pauta. */
export const tipoDoPost = (t: TipoPauta): PostInstagram["tipo"] | null => t === "frase" ? "foto" : t === "stories" ? null : t;
export const CONFIG_PADRAO: ConfigAvisos = { ativo: true, hora: "09:00", tom: "direto", relembrar: true, domingo: true, ideias: true, instagram: null };
export const MAX_POR_DIA = 3;

const HORA = 3_600_000, DIA = 24 * HORA, FUSO = 3 * HORA;
/** Relógio de Fortaleza: a data cujo UTC mostra a hora local. */
const local = (d: Date | string) => new Date(new Date(d).getTime() - FUSO);
export const diaDe = (d: Date | string) => local(d).toISOString().slice(0, 10);
export const horaDe = (d: Date | string) => local(d).toISOString().slice(11, 16);
const instante = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`).getTime();

/** Segunda (0h) da semana e segunda seguinte. */
export function semanaDe(agora: Date): { inicio: Date; fim: Date } {
  const l = local(agora), recuo = (l.getUTCDay() + 6) % 7;
  const inicio = new Date(instante(l.toISOString().slice(0, 10), "00:00") - recuo * DIA);
  return { inicio, fim: new Date(inicio.getTime() + 7 * DIA) };
}

/** Posts da semana: pautas publicadas mais o que saiu no Instagram sem pauta. Stories conta dias. */
export function contarSemana(agora: Date, pautas: Pauta[], posts: PostInstagram[]): Contagem {
  const { inicio, fim } = semanaDe(agora);
  const dentro = (d: string | null) => Boolean(d) && new Date(d!) >= inicio && new Date(d!) < fim;
  const feitas = pautas.filter((p) => p.status === "publicada" && dentro(p.publicada_em));
  const ligados = new Set(pautas.map((p) => p.ig_media_id).filter(Boolean));
  const soltos = posts.filter((p) => dentro(p.publicado_em) && !ligados.has(p.id));
  return contar(feitas, soltos);
}

/** Conta por formato as pautas publicadas e os posts do Instagram sem pauta. */
export function contar(feitas: Pauta[], soltos: PostInstagram[]): Contagem {
  const conta = (t: PostInstagram["tipo"]) => feitas.filter((p) => tipoDoPost(p.tipo) === t).length + soltos.filter((p) => p.tipo === t).length;
  return { reel: conta("reel"), carrossel: conta("carrossel"), foto: conta("foto"), stories: new Set(feitas.filter((p) => p.tipo === "stories").map((p) => diaDe(p.publicada_em!))).size };
}

/** O que falta pra meta: ["2 posts"] ou []. */
export function faltas(c: Contagem): string[] {
  const n = META_POSTS - postsDa(c);
  return n > 0 ? [`${n} ${n === 1 ? "post" : "posts"}`] : [];
}

export const aberturaDe = (p: Pauta) => p.aberturas[p.abertura] ?? p.aberturas[0] ?? "";
/** O texto falado: a abertura escolhida e o roteiro. */
export const textoFalado = (p: Pauta) => p.tipo === "frase" ? [`Frase do caderno:\n${aberturaDe(p)}`, p.roteiro.trim() ? `Legenda:\n${p.roteiro.trim()}` : ""].filter(Boolean).join("\n\n") : [aberturaDe(p), p.roteiro].map((t) => t.trim()).filter(Boolean).join("\n\n");

/**
 * Liga posts do Instagram às pautas do mesmo tipo com data até 1 dia antes ou depois.
 * Pauta já marcada como postada vem primeiro, para não contar duas vezes.
 */
export function ligarPosts(pautas: Pauta[], posts: PostInstagram[]): Array<{ pauta: Pauta; post: PostInstagram }> {
  const usados = new Set(pautas.map((p) => p.ig_media_id).filter(Boolean));
  const pares: Array<{ pauta: Pauta; post: PostInstagram }> = [];
  const candidatas = pautas
    .filter((p) => !p.ig_media_id && p.status !== "descartada" && p.status !== "sugerida" && p.tipo !== "stories")
    .map((p) => ({ p, ref: p.status === "publicada" ? p.publicada_em : p.publicar_em }))
    .filter((x): x is { p: Pauta; ref: string } => Boolean(x.ref))
    .sort((a, b) => Number(b.p.status === "publicada") - Number(a.p.status === "publicada") || Number(b.p.status === "gravada") - Number(a.p.status === "gravada"));
  for (const { p, ref } of candidatas) {
    const distancia = (x: PostInstagram) => Math.abs(new Date(x.publicado_em).getTime() - new Date(ref).getTime());
    const post = posts
      .filter((x) => x.tipo === tipoDoPost(p.tipo) && !usados.has(x.id) && !p.ig_ignorar.includes(x.id) && distancia(x) <= DIA)
      .sort((a, b) => distancia(a) - distancia(b))[0];
    if (post) { usados.add(post.id); pares.push({ pauta: p, post }); }
  }
  return pares;
}

// ── Dias de postar e rodada dos agentes ──────────────────────────────────────

/** Dia da semana (0 = domingo) e hora de cada tipo. */
const VAGAS: Record<TipoPauta, Array<[number, string]>> = { reel: [[2, "20:00"], [5, "20:00"]], carrossel: [[4, "12:00"]], stories: [[1, "10:00"], [3, "10:00"], [6, "10:00"]], frase: [[1, "12:00"]] };

/** Próximo dia livre para o tipo, com pelo menos 3 horas de folga para gravar. */
export function proximaVaga(tipo: TipoPauta, pautas: Pauta[], agora: Date): string {
  const ocupados = new Set(pautas.filter((p) => p.tipo === tipo && p.publicar_em && (p.status === "pronta" || p.status === "gravada")).map((p) => diaDe(p.publicar_em!)));
  for (let i = 0; i < 180; i++) {
    const dia = diaDe(new Date(agora.getTime() + i * DIA));
    const vaga = VAGAS[tipo].find(([d]) => d === new Date(`${dia}T12:00:00Z`).getUTCDay());
    if (vaga && !ocupados.has(dia) && instante(dia, vaga[1]) >= agora.getTime() + 3 * HORA) return new Date(instante(dia, vaga[1])).toISOString();
  }
  return new Date(agora.getTime() + 7 * DIA).toISOString();
}

/** Tira do texto do público o que identifica alguém. */
export function semIdentificacao(t: string): string {
  return t.replace(/https?:\/\/\S+/gi, "[link]").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[e-mail]").replace(/@[\w.]+/g, "[perfil]").replace(/\+?\(?\d[\d\s().-]{7,}\d/g, "[número]").replace(/\s+/g, " ").trim();
}

export interface Aviso { chave: string; titulo: string; corpo: string; url: string }

const curto = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
const linkDa = (p: Pauta) => `/ritmo?pauta=${p.id}${p.tipo === "reel" ? "&gravar=1" : ""}`;
const VERBO: Record<TipoPauta, string> = { reel: "Grave hoje", carrossel: "Carrossel de hoje", stories: "Stories de hoje", frase: "Frase de hoje" };

export function avisoDaPauta(p: Pauta, tom: Tom): Aviso {
  const dura = p.segundos ? `${p.segundos} segundos. ` : "";
  const fim = p.tipo === "reel"
    ? { leve: `${dura}O roteiro está pronto.`, direto: `${dura}Toque para gravar.`, firme: `${dura}Só falta você.` }[tom]
    : { leve: "O texto está pronto.", direto: "Texto pronto. Toque para abrir.", firme: "Está escrito. Monte e poste." }[tom];
  const frase = aberturaDe(p);
  return { chave: `pauta:${p.id}:${diaDe(p.publicar_em!)}`, titulo: `${VERBO[p.tipo]}: ${curto(p.titulo, 60)}`, corpo: `${frase ? `“${curto(frase, 110)}” ` : ""}${fim}`, url: linkDa(p) };
}

/** Avisos que vencem agora. Tolera 90 minutos de atraso, nunca fala entre 21h e 8h e respeita o teto do dia. */
export function avisosDaHora({ agora, config, pautas, contagem, enviados, enviadosHoje, rodada = null }: { rodada?: Rodada | null; agora: Date; config: ConfigAvisos; pautas: Pauta[]; contagem: Contagem; enviados: Set<string>; enviadosHoje: number }): Aviso[] {
  if (!config.ativo) return [];
  const hoje = diaDe(agora), h = horaDe(agora);
  if (h < "08:00" || h >= "21:00") return [];
  const agenda: Array<{ em: number; aviso: Aviso }> = [];
  const { tom } = config;

  for (const p of pautas.filter((x) => x.publicar_em && diaDe(x.publicar_em) === hoje)) {
    const post = new Date(p.publicar_em!).getTime();
    // Post marcado cedo: avisa uma hora antes, sem passar das 8h.
    const primeiro = Math.max(instante(hoje, "08:00"), Math.min(instante(hoje, config.hora), post - HORA));
    if (p.status === "pronta") {
      agenda.push({ em: primeiro, aviso: avisoDaPauta(p, tom) });
      const segundo = primeiro + 3 * HORA;
      if (config.relembrar && segundo < post) agenda.push({ em: segundo, aviso: {
        chave: `relembrar:${p.id}:${hoje}`, titulo: `Ainda dá tempo: ${curto(p.titulo, 60)}`,
        corpo: { leve: `Que tal agora? ${p.segundos ? `São ${p.segundos} segundos.` : "O texto está pronto."}`, direto: p.tipo === "reel" ? "Ainda não foi gravado. Toque para abrir o roteiro." : "Ainda não foi feito. Toque para abrir o texto.", firme: `3 horas e nada. ${p.segundos ? `São ${p.segundos} segundos.` : "Está tudo escrito."}` }[tom], url: linkDa(p),
      } });
    }
    if (p.status === "gravada" && !p.programada) agenda.push({ em: post, aviso: { chave: `postar:${p.id}:${hoje}`, titulo: `Hora de postar: ${curto(p.titulo, 60)}`, corpo: "Está pronto. Falta publicar.", url: `/ritmo?pauta=${p.id}` } });
  }

  // Ideias novas: avisa quando chegam; de madrugada, espera as 8h.
  const novas = pautas.filter((p) => p.status === "sugerida");
  if (config.ideias && rodada?.entregue_em && diaDe(rodada.entregue_em) === hoje && novas.length) agenda.push({ em: Math.max(instante(hoje, "08:00"), new Date(rodada.entregue_em).getTime()), aviso: {
    chave: `ideias:${rodada.id}`, titulo: novas.length === 1 ? "1 ideia nova para você" : `${novas.length} ideias novas para você`, corpo: `${novas.slice(0, 2).map((p) => curto(p.titulo, 50)).join(". ")}. Escolha as da semana.`, url: "/ritmo",
  } });

  if (config.domingo && local(agora).getUTCDay() === 0) {
    const depois = semanaDe(agora).fim.getTime();
    const semData = pautas.filter((p) => p.status === "pronta" && !p.publicar_em);
    const proxima = pautas.filter((p) => (p.status === "pronta" || p.status === "gravada") && p.publicar_em && new Date(p.publicar_em).getTime() >= depois && new Date(p.publicar_em).getTime() < depois + 7 * DIA);
    if (semData.length) agenda.push({ em: instante(hoje, "11:00"), aviso: { chave: `escolher:${hoje}`, titulo: semData.length === 1 ? "1 pauta esperando data" : `${semData.length} pautas esperando data`, corpo: `${semData.slice(0, 2).map((p) => curto(p.titulo, 50)).join(". ")}. Marque o dia de cada uma.`, url: "/ritmo" } });
    else if (!proxima.length) agenda.push({ em: instante(hoje, "11:00"), aviso: { chave: `escolher:${hoje}`, titulo: "A próxima semana está sem pauta", corpo: "Toque para criar a primeira.", url: "/ritmo" } });
    const falta = faltas(contagem), pronta = pautas.find((p) => p.status === "gravada") ?? pautas.find((p) => p.status === "pronta");
    agenda.push({ em: instante(hoje, "18:00"), aviso: falta.length
      ? { chave: `fechar:${hoje}`, titulo: `Falta${falta[0].startsWith("1 ") ? "" : "m"} ${falta[0]} para fechar a semana`, corpo: `${falta.length > 1 ? `E mais ${falta.slice(1).join(" e ")}. ` : ""}${pronta ? `Pauta pronta: ${curto(pronta.titulo, 60)}.` : "Acaba hoje, à meia-noite."}`, url: pronta ? `/ritmo?pauta=${pronta.id}` : "/ritmo" }
      : { chave: `fechar:${hoje}`, titulo: "Semana fechada", corpo: "3 posts no ar.", url: "/ritmo" } });
  }

  const t = agora.getTime();
  return agenda
    .filter((a) => a.em <= t && t < a.em + 1.5 * HORA && !enviados.has(a.aviso.chave))
    .sort((a, b) => a.em - b.em)
    .map((a) => a.aviso)
    .slice(0, Math.max(0, MAX_POR_DIA - enviadosHoje));
}

// ── Entrada da API ───────────────────────────────────────────────────────────

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const linkSeguro = (v: unknown) => { const s = texto(v, 800); return /^https?:\/\//i.test(s) ? s : ""; };
export class EntradaInvalida extends Error {}

/** Lê os campos editáveis; só devolve os que vieram. */
export function lerPauta(corpo: unknown, nova: boolean): Record<string, unknown> {
  const c = (corpo && typeof corpo === "object" ? corpo : {}) as Record<string, unknown>;
  const s: Record<string, unknown> = {};
  if (nova || "tipo" in c) { if (!(String(c.tipo) in TIPOS)) throw new EntradaInvalida("Escolha o tipo da pauta"); s.tipo = c.tipo; }
  if (nova || "titulo" in c) { s.titulo = texto(c.titulo, 160); if (!s.titulo) throw new EntradaInvalida("Dê um título para a pauta"); }
  if (nova || "aberturas" in c) s.aberturas = (Array.isArray(c.aberturas) ? c.aberturas : []).map((a) => texto(a, 400)).filter(Boolean).slice(0, 8);
  if ("abertura" in c) { const n = Number(c.abertura); if (!Number.isInteger(n) || n < 0 || n > 7) throw new EntradaInvalida("Abertura inválida"); s.abertura = n; }
  if (nova || "roteiro" in c) s.roteiro = texto(c.roteiro, 8000);
  if ("porque" in c) s.porque = texto(c.porque, 600) || null;
  if ("observacao" in c) s.observacao = texto(c.observacao, 1000) || null;
  if ("legenda" in c) s.legenda = texto(c.legenda, 2200) || null;
  if ("fontes" in c) s.fontes = (Array.isArray(c.fontes) ? c.fontes : []).map((f) => ({ nome: texto((f as Fonte)?.nome, 200), url: linkSeguro((f as Fonte)?.url) })).filter((f) => f.url).map((f) => ({ ...f, nome: f.nome || f.url })).slice(0, 8);
  if ("segundos" in c) { const n = Math.round(Number(c.segundos)); s.segundos = n > 0 && n <= 600 ? n : null; }
  if ("publicar_em" in c) {
    if (!c.publicar_em) s.publicar_em = null;
    else { const d = new Date(String(c.publicar_em)); if (Number.isNaN(d.getTime())) throw new EntradaInvalida("Data inválida"); s.publicar_em = d.toISOString(); }
  }
  if ("programada" in c) s.programada = c.programada === true;
  if (nova && !(s.aberturas as string[]).length && !s.roteiro) throw new EntradaInvalida("Escreva a abertura ou o roteiro");
  return s;
}

/** Pautas que ele já agendou no Instagram e cujo horário chegou: vão pra "No ar". */
export function programadasNoAr(pautas: Pauta[], agora: Date): Pauta[] {
  return pautas.filter((p) => p.programada && (p.status === "pronta" || p.status === "gravada") && p.publicar_em && new Date(p.publicar_em).getTime() <= agora.getTime());
}

/** O que muda no banco quando a pauta troca de situação. */
export function mudarStatus(p: Pauta, para: unknown, agora: Date, motivo?: unknown): Record<string, unknown> {
  const iso = agora.toISOString();
  // Voltar atrás solta o post ligado e o guarda, para não ser ligado de novo.
  const soltar = { publicada_em: null, ig_media_id: null, ig_permalink: null, ...(p.ig_media_id ? { ig_ignorar: [...p.ig_ignorar, p.ig_media_id] } : {}) };
  if (para === "pronta") return { status: "pronta", gravada_em: null, programada: false, ...soltar };
  if (para === "gravada") return { status: "gravada", gravada_em: p.gravada_em ?? iso, ...(p.status === "publicada" ? { programada: false } : {}), ...soltar };
  if (para === "publicada") return { status: "publicada", gravada_em: p.gravada_em ?? iso, publicada_em: iso };
  if (para === "descartada") return { status: "descartada", motivo_descarte: texto(motivo, 200) || null };
  throw new EntradaInvalida("Situação inválida");
}
