import { diaDe, META, TIPOS_META, type Contagem, type Pauta, type PostInstagram, type TipoPauta } from "./regras";

// ─────────────────────────────────────────────────────────────────────────────
// A torre: 52 andares, um por semana, a partir de 21/12/2026, a semana em que o Ritmo começou.
// O andar tem 3 peças (2 reels, 1 carrossel), cada uma ocupando dois sextos da fachada; x continua com 6 posições, em pares iguais.
// Estados por peça: 0 vazio, 1 ideia, 2 planejado, 3 pronto, 4 no ar.
// Estado da semana fechada: 5 meta batida, 6 acima da meta, 7 perdida.
// ─────────────────────────────────────────────────────────────────────────────

export interface SemanaTorre { w: number; s: number; x: number[]; p: [number, number, number] | null }
export interface Vaga { w: number; k: number }

const DIA = 86_400_000, SEMANA = 7 * DIA;
export const ANO_COMECA = Date.parse("2026-12-21T00:00:00-03:00");

/** 0 antes de 21/12/2026, 1 a 52 durante o ano da torre, 53 depois. */
export function semanaDoAno(agora: Date): number {
  const k = Math.floor((agora.getTime() - ANO_COMECA) / SEMANA);
  return k < 0 ? 0 : k >= 52 ? 53 : k + 1;
}
export const inicioDaSemana = (w: number) => new Date(ANO_COMECA + (w - 1) * SEMANA);

/** As 3 peças do andar e os sextos que cada uma ocupa. */
export const PECAS: Array<{ nome: string; tipo: TipoPauta; sextos: [number, number] }> = [{ nome: "Reel 1", tipo: "reel", sextos: [0, 1] }, { nome: "Reel 2", tipo: "reel", sextos: [2, 3] }, { nome: "Carrossel", tipo: "carrossel", sextos: [4, 5] }];
/** Os estados das 3 peças a partir dos 6 sextos. */
export const pecasDe = (x: number[]) => PECAS.map((q) => x[q.sextos[0]]);
/** A peça de um sexto. */
export const pecaDoSexto = (k: number) => Math.floor(k / 2);
/** Índices das peças de cada tipo. */
const SLOTS: Record<TipoPauta, number[]> = { reel: [0, 1], carrossel: [2], stories: [] };

function contarNaSemana(w: number, pautas: Pauta[], posts: PostInstagram[]): Contagem {
  const a = ANO_COMECA + (w - 1) * SEMANA, b = a + SEMANA;
  const dentro = (d: string | null) => Boolean(d) && new Date(d!).getTime() >= a && new Date(d!).getTime() < b;
  const feitas = pautas.filter((p) => p.status === "publicada" && dentro(p.publicada_em));
  const ligados = new Set(pautas.map((p) => p.ig_media_id).filter(Boolean));
  const soltos = posts.filter((p) => dentro(p.publicado_em) && !ligados.has(p.id));
  const conta = (t: "reel" | "carrossel") => feitas.filter((p) => p.tipo === t).length + soltos.filter((p) => p.tipo === t).length;
  return { reel: conta("reel"), carrossel: conta("carrossel"), stories: new Set(feitas.filter((p) => p.tipo === "stories").map((p) => diaDe(p.publicada_em!))).size };
}

const bateu = (c: Contagem) => TIPOS_META.every((t) => c[t] >= META[t]);
const passou = (c: Contagem) => TIPOS_META.some((t) => c[t] > META[t]);

/** As 52 semanas, a semana em curso e a próxima peça vazia (a sala dele na torre). */
export function anoDaTorre(agora: Date, pautas: Pauta[], posts: PostInstagram[]): { semanas: SemanaTorre[]; n: number; vaga: Vaga | null } {
  const n = semanaDoAno(agora);
  const vivas = pautas.filter((p) => p.status !== "descartada");
  const semanas: SemanaTorre[] = [];
  for (let w = 1; w <= 52; w++) {
    const c = contarNaSemana(w, vivas, posts);
    if (w < n) {
      // Semana fechada: o andar inteiro ganha o estado dela.
      const s = bateu(c) ? (passou(c) ? 6 : 5) : 7;
      semanas.push({ w, s, x: Array(6).fill(s === 7 ? 7 : s), p: [c.reel, c.carrossel, c.stories] });
      continue;
    }
    // Semana em curso ou futura: peça a peça (xp tem 3 peças; x espelha cada uma em dois sextos).
    const xp = [0, 0, 0];
    const poe = (tipo: TipoPauta, quantas: number, estado: number) => {
      for (const k of SLOTS[tipo]) { if (quantas <= 0) break; if (xp[k] < estado) { xp[k] = estado; quantas--; } }
    };
    (Object.keys(SLOTS) as TipoPauta[]).forEach((t) => poe(t, c[t], 4));
    const a = ANO_COMECA + (w - 1) * SEMANA, b = a + SEMANA;
    const marcadas = vivas.filter((p) => p.publicar_em && new Date(p.publicar_em).getTime() >= a && new Date(p.publicar_em).getTime() < b);
    for (const estado of [3, 2] as const) {
      const st = estado === 3 ? "gravada" : "pronta";
      (Object.keys(SLOTS) as TipoPauta[]).forEach((t) => poe(t, marcadas.filter((p) => p.tipo === t && p.status === st).length, estado));
    }
    if (w === Math.max(n, 1)) {
      // Ideias sem data aparecem como ponto de luz na semana em curso.
      (Object.keys(SLOTS) as TipoPauta[]).forEach((t) => poe(t, vivas.filter((p) => p.tipo === t && !p.publicar_em && (p.status === "sugerida" || p.status === "pronta" || p.status === "gravada")).length, 1));
    }
    const x = xp.flatMap((e) => [e, e]);
    semanas.push({ w, s: Math.max(...x) === 4 ? 4 : Math.max(...x), x, p: w === n ? [c.reel, c.carrossel, c.stories] : null });
  }
  let vaga: Vaga | null = null;
  if (n === 0) vaga = { w: 1, k: 0 };
  else if (n <= 52) {
    const x = semanas[n - 1].x, k = x.findIndex((e) => e < 4);
    vaga = k < 0 || x[k] === 3 ? null : { w: n, k };
  }
  return { semanas, n, vaga };
}

/** Sequência, recorde, andares acesos, posts e dias de stories das semanas fechadas. */
export function resumoDoAno(semanas: SemanaTorre[], n: number) {
  let seq = 3, rec = 3, pr = 0, posts = 0, st = 0; // as 3 semanas cumpridas de 2026 abrem a sequência
  const fechadas = semanas.filter((f) => f.w < n);
  for (const f of fechadas) {
    if (f.s === 5 || f.s === 6) { seq++; pr++; } else seq = 0;
    rec = Math.max(rec, seq);
    if (f.p) { posts += f.p[0] + f.p[1]; st += f.p[2]; }
  }
  return { seq, rec, pr, posts, st };
}

export interface Trofeu { id: string; c: 0 | 1 | 2; n: string; d: string; ok: boolean; v: number; s: string; wk?: number }

const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const dm = (w: number) => { const d = new Date(inicioDaSemana(w).getTime() + 3 * 3_600_000); return `${d.getUTCDate()} de ${MES[d.getUTCMonth()]}`; };
const naSemana = (s: string, wk: number) => `${s} na semana de ${dm(wk)}`;

export interface SinaisTrofeus { reelsProntos: number; maiorCurtidas: number; leadsInstagram: number; vendasInstagram: number }

/** Os 12 troféus, com o progresso real. "chave" e "conversa" vieram de 2026, medidos nos dados do perfil. */
export function trofeus(semanas: SemanaTorre[], n: number, extras: SinaisTrofeus): Trofeu[] {
  const r = resumoDoAno(semanas, n);
  const fechadas = semanas.filter((f) => f.w < n);
  const primeira = (teste: (f: SemanaTorre) => boolean) => fechadas.find(teste)?.w ?? 0;
  const noAcumulado = (chave: "pr" | "posts" | "st", alvo: number) => { let soma = 0; for (const f of fechadas) { soma += chave === "pr" ? (f.s === 5 || f.s === 6 ? 1 : 0) : chave === "posts" ? (f.p?.[0] ?? 0) + (f.p?.[1] ?? 0) : f.p?.[2] ?? 0; if (soma >= alvo) return f.w; } return 0; };
  const volta = (() => { for (let i = 1; i < fechadas.length; i++) if ((fechadas[i].s === 5 || fechadas[i].s === 6) && fechadas[i - 1].s === 7) return fechadas[i].w; return 0; })();
  const alem = primeira((f) => f.s === 6);
  const feito = (id: string, c: 0 | 1 | 2, nome: string, d: string, wk: number, v: number, resto: string): Trofeu =>
    wk ? { id, c, n: nome, d, ok: true, v: 1, s: naSemana("Conquistado", wk), wk } : { id, c, n: nome, d, ok: false, v: Math.max(0, Math.min(1, v)), s: resto };
  const lista: Trofeu[] = [
    { id: "chave", c: 0, n: "Três seguidas", d: "Bater a meta por 3 semanas em sequência.", ok: true, v: 1, s: "Conquistado em 1º de dezembro de 2026" },
    feito("volta", 0, "Volta por cima", "Bater a meta logo depois de uma semana em branco.", volta, 0, "Ainda não conquistado"),
    feito("meio", 0, "Meio da torre", "26 andares acesos.", noAcumulado("pr", 26), r.pr / 26, `${r.pr} de 26`),
    feito("torre", 0, "Cobertura", "Fechar o ano da torre com 45 andares acesos ou mais.", noAcumulado("pr", 45), r.pr / 45, `${r.pr} de 45`),
    feito("gaveta", 1, "Gaveta cheia", "Ter 4 reels prontos para postar.", extras.reelsProntos >= 4 ? Math.max(n, 1) : 0, extras.reelsProntos / 4, `${extras.reelsProntos} de 4`),
    feito("alem", 1, "Além da meta", "Construir o primeiro terraço com jardim.", alem, 0, "Ainda não conquistado"),
    feito("trinta", 1, "Trinta dias de stories", "Stories em 30 dias diferentes.", noAcumulado("st", 30), r.st / 30, `${r.st} de 30`),
    feito("cem", 1, "Cem no ar", "100 reels e carrosséis publicados no ano.", noAcumulado("posts", 100), r.posts / 100, `${r.posts} de 100`),
    { id: "conversa", c: 2, n: "Conversa boa", d: "Um reel com 20 comentários ou mais.", ok: true, v: 1, s: "Conquistado: 29 comentários no reel de 6 de novembro de 2026" },
    feito("campeao", 2, "Reel campeão", "Passar o seu recorde, 55 curtidas.", extras.maiorCurtidas > 55 ? Math.max(n, 1) : 0, extras.maiorCurtidas / 56, `Recorde atual: ${extras.maiorCurtidas || 55} curtidas`),
    feito("ima", 2, "Ímã de leads", "10 leads no CRM vindos do Instagram.", extras.leadsInstagram >= 10 ? Math.max(n, 1) : 0, extras.leadsInstagram / 10, `${extras.leadsInstagram} de 10`),
    feito("venda", 2, "Venda pelo conteúdo", "Primeira venda de um lead que chegou por um post.", extras.vendasInstagram >= 1 ? Math.max(n, 1) : 0, 0, "Ainda não conquistado"),
  ];
  return lista;
}

/** Semana acabando sem as peças: o tempo fecha na torre. */
export function domingoEmRisco(agora: Date, contagem: Contagem, n: number): boolean {
  if (n < 1 || n > 52 || bateu(contagem)) return false;
  const d = new Date(agora.getTime() - 3 * 3_600_000);
  return d.getUTCDay() === 0;
}
