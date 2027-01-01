// Os achados da tela de concorrentes: contas em código sobre os posts coletados, sem IA.
// "Normal" é a média do próprio perfil, no mesmo formato e período, com pelo menos 5 posts (postEvidence).
import { postEvidence, type RankedPost } from "./competitor-evidence";

const FUSO = "America/Fortaleza";
/** Abaixo disso um grupo é palpite, não achado. */
export const MINIMO = 5;
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export type Formato = "VIDEO" | "CAROUSEL_ALBUM" | "IMAGE";
export const FORMATOS: Record<string, string> = { VIDEO: "Vídeo", CAROUSEL_ALBUM: "Carrossel", IMAGE: "Imagem" };
export const nomeDoFormato = (tipo: string) => FORMATOS[tipo] ?? "Outro formato";

/** A legenda pede que a pessoa comente ("comente COPY", "me conta aqui", "deixa nos comentários"). */
export function pedeComentario(legenda: string | null): boolean {
  const t = semAcento(legenda ?? "");
  return /\b(comente|comentem+|comenta (aqui|ai|sim|o que|com)|comenta ["“']|comentar ["“']|nos comentarios|me conta|conta (aqui|pra)|quero (saber|ler) (a )?sua opiniao|responde aqui|marca (aqui|um|uma|alguem)|vota aqui)\b/.test(t)
    || /\b(comenta|comentar|comente:?)\s+["“']/.test(t)
    || /\b[Cc]omenta\s+[A-ZÀ-Ú0-9]{2,}/.test(legenda ?? "");
}

const ASSUNTOS: Array<[string, RegExp]> = [
  ["IA", /\b(inteligencia artificial|chat ?gpt|gpt|claude|gemini|prompts?|skill)\b/g],
  ["CRM e funil", /\b(crm|funil|pipeline|follow[ -]?up|etiquetas?|previsibilidade)\b/g],
  ["Atendimento", /\b(atendimento|atender|whatsapp|responde[ru]?|respond(e|eu|em|ido)|resposta|visitas?|curiosos?|desaparece|sumiu)\b/g],
  ["Tráfego", /\b(trafego|anuncios?|anunciar|anunciad[oa]|campanhas?|impulsionar|turbinar|meta ads|google ads|verba|cliques?|custo por lead|leads?)\b/g],
  ["Conteúdo", /\b(conteudos?|posts?|postar|publicar|videos?|reels|ganchos?|copy|copywriting|textos?|escreve[rm]?|escrevo|legendas?|perfil|autoridade|posicionar|posicionamento|marca pessoal|instagram)\b/g],
  ["Vendas", /\b(vendas?|vender|vendid[oa]s?|negociacao|negociar|negocie|proposta|comissao|vgv|faturamento|faturou|preco)\b/g],
  ["Mercado", /\b(juros|financiamento|mcmv|minha casa minha vida|lancamentos?|na planta|imposto|eleicao|eleicoes|escala 6x1|mei|varejo|construtoras?|condominio)\b/g],
  ["Gestão", /\b(time|equipe|empresarios?|empreende\w*|gestao|rotina|mentoria|lideranca|motivacao|metas?|objetivos|mudar de opiniao)\b/g],
  ["Pessoal", /\b(deus|familia|aniversario|gratidao|amo|amor|feliz ano|ano novo|novo ano|mae|noiva|esposa|ela disse sim|minha vida|academia em casa|happy|dump)\b/g],
];

/** Vida pessoal aparece na lista, mas não vira recomendação de assunto. */
export const PESSOAL = "Pessoal";

/** Assunto principal da legenda, pelas palavras que mais aparecem. Sem palavra conhecida, null. */
export function assuntoDe(legenda: string | null): string | null {
  const t = semAcento(legenda ?? "").replace(/#\S+/g, " ");
  let melhor: string | null = null, maior = 0;
  for (const [nome, regra] of ASSUNTOS) {
    // "IA" só em maiúsculas: em minúsculas é o verbo ("eu ia fazer").
    const n = (t.match(regra) ?? []).length + (nome === "IA" ? ((legenda ?? "").match(/\bIAs?\b/g) ?? []).length : 0);
    if (n > maior) { maior = n; melhor = nome; }
  }
  return melhor;
}

/** A primeira linha que diz alguma coisa. */
export const ganchoDe = (legenda: string | null) => legenda?.trim().split(/\n/).map((l) => l.trim()).find((l) => /[A-Za-zÀ-ÿ0-9]/.test(l))?.slice(0, 180) || "Publicação sem legenda";

export const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"] as const;
const DIA_LONGO = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
export const FAIXAS = ["manhã", "tarde", "noite"] as const;
/** Dia da semana (0 = segunda), faixa (0 manhã, 1 tarde, 2 noite) no horário da conta. Madrugada conta como noite. */
export function horarioDe(iso: string): { dia: number; faixa: number } {
  const d = new Date(iso);
  const dia = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(d.toLocaleDateString("en-US", { timeZone: FUSO, weekday: "short" }));
  const hora = Number(d.toLocaleTimeString("en-US", { timeZone: FUSO, hour: "2-digit", hour12: false }).slice(0, 2)) % 24;
  return { dia, faixa: hora >= 5 && hora < 12 ? 0 : hora >= 12 && hora < 18 ? 1 : 2 };
}

export interface PostLido {
  chave: string;
  post: RankedPost;
  evidencia: ReturnType<typeof postEvidence>;
  /** Quantas vezes o normal do perfil naquele formato; null sem base. */
  vezes: number | null;
  gancho: string;
  assunto: string | null;
  pede: boolean;
  dia: number;
  faixa: number;
}

/** Lê cada post uma vez, comparando só com a turma dele (perfil e formato). */
export function lerPosts(posts: RankedPost[], seguidores: (perfil: string) => number | null | undefined): PostLido[] {
  const turmas = new Map<string, RankedPost[]>();
  for (const p of posts) { const k = `${p.profile_id}|${p.media_type}`; const t = turmas.get(k); if (t) t.push(p); else turmas.set(k, [p]); }
  return posts.map((post) => {
    const evidencia = postEvidence(post, turmas.get(`${post.profile_id}|${post.media_type}`)!, seguidores(post.profile_id));
    return { chave: `${post.profile_id}:${post.id}`, post, evidencia, vezes: evidencia.ratio, gancho: ganchoDe(post.caption), assunto: assuntoDe(post.caption), pede: pedeComentario(post.caption), ...horarioDe(post.published_at) };
  });
}

export const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const vezesDe = (l: PostLido[]) => media(l.flatMap((p) => (p.vezes === null ? [] : [p.vezes])));

export type Filtro = { tipo: "pede" } | { tipo: "assunto"; assunto: string } | { tipo: "horario"; dia: number; faixa: number } | { tipo: "guardados" };
export function passa(p: PostLido, f: Filtro | null, guardados?: Set<string>): boolean {
  if (!f) return true;
  if (f.tipo === "pede") return p.pede;
  if (f.tipo === "assunto") return p.assunto === f.assunto;
  if (f.tipo === "horario") return p.dia === f.dia && p.faixa === f.faixa;
  return guardados?.has(p.chave) ?? false;
}
export const nomeDoHorario = (dia: number, faixa: number) => `${DIA_LONGO[dia]} ${["de manhã", "à tarde", "à noite"][faixa]}`;
export function nomeDoFiltro(f: Filtro): string {
  if (f.tipo === "pede") return "Pedem comentário";
  if (f.tipo === "assunto") return f.assunto;
  return f.tipo === "horario" ? nomeDoHorario(f.dia, f.faixa) : "Guardados";
}

export interface Achado { titulo: string; com: { rotulo: string; valor: number }; sem: { rotulo: string; valor: number }; nota: string; quantos: number; filtro: Filtro }
export interface Assunto { nome: string; posts: number; perfis: number; vezes: number }
export interface Celula { dia: number; faixa: number; posts: number; vezes: number | null }

export function assuntos(lidos: PostLido[]): Assunto[] {
  const grupos = new Map<string, PostLido[]>();
  for (const p of lidos) if (p.assunto && p.vezes !== null) grupos.set(p.assunto, [...(grupos.get(p.assunto) ?? []), p]);
  return Array.from(grupos.entries())
    .filter(([, l]) => l.length >= 3)
    .map(([nome, l]) => ({ nome, posts: l.length, perfis: new Set(l.map((p) => p.post.profile_id)).size, vezes: vezesDe(l)! }))
    .sort((a, b) => b.vezes - a.vezes);
}

export function grade(lidos: PostLido[]): Celula[][] {
  return FAIXAS.map((_, faixa) => DIAS.map((__, dia) => {
    const l = lidos.filter((p) => p.dia === dia && p.faixa === faixa && p.vezes !== null);
    return { dia, faixa, posts: l.length, vezes: vezesDe(l) };
  }));
}

const n1 = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** O achado mais forte do período, ou null se nada se destaca com posts suficientes. */
export function achadoPrincipal(lidos: PostLido[]): Achado | null {
  const candidatos: Array<Achado & { forca: number }> = [];
  const novo = (sim: number | null, nao: number | null, a: Omit<Achado, "com" | "sem"> & { com: string; sem: string }) => {
    if (!sim || !nao || sim / nao < 1.2) return;
    candidatos.push({ ...a, com: { rotulo: a.com, valor: sim }, sem: { rotulo: a.sem, valor: nao }, forca: sim / nao });
  };
  // Pedir comentário mexe no comentário, não na curtida: compara comentários com comentários, sempre disponíveis.
  const comCom = lidos.filter((p) => p.evidencia.commentRatio !== null);
  const pede = comCom.filter((p) => p.pede), naoPede = comCom.filter((p) => !p.pede);
  if (pede.length >= MINIMO && naoPede.length >= MINIMO) {
    const a = media(pede.map((p) => p.evidencia.commentRatio!)), b = media(naoPede.map((p) => p.evidencia.commentRatio!));
    novo(a, b, { titulo: `Post que pede comentário recebe ${a && b ? n1(a / b) : ""}× os comentários do que não pede`, com: "Pedem comentário", sem: "Não pedem", nota: "1× é a média de comentários de cada perfil no mesmo formato.", quantos: pede.length, filtro: { tipo: "pede" } });
  }
  const comBase = lidos.filter((p) => p.vezes !== null);
  const topo = assuntos(comBase).find((a) => a.posts >= MINIMO && a.nome !== PESSOAL);
  if (topo) {
    const resto = comBase.filter((p) => p.assunto !== topo.nome);
    if (resto.length >= MINIMO) novo(topo.vezes, vezesDe(resto), { titulo: `${topo.nome} é o assunto que mais passa do normal: ${n1(topo.vezes)}×`, com: topo.nome, sem: "Outros assuntos", nota: "1× é o normal de cada perfil no mesmo formato.", quantos: topo.posts, filtro: { tipo: "assunto", assunto: topo.nome } });
  }
  const celula = melhorHorario(grade(comBase));
  if (celula) {
    const resto = comBase.filter((p) => p.dia !== celula.dia || p.faixa !== celula.faixa), nome = nomeDoHorario(celula.dia, celula.faixa);
    if (resto.length >= MINIMO) novo(celula.vezes, vezesDe(resto), { titulo: `${nome} é quando os posts deles mais rendem: ${n1(celula.vezes!)}× o normal`, com: nome, sem: "Outros horários", nota: "1× é o normal de cada perfil no mesmo formato.", quantos: celula.posts, filtro: { tipo: "horario", dia: celula.dia, faixa: celula.faixa } });
  }
  const [melhor] = candidatos.sort((a, b) => b.forca - a.forca);
  if (!melhor) return null;
  const { forca: _forca, ...achado } = melhor;
  return achado;
}

export const melhorHorario = (g: Celula[][]) => g.flat().filter((c) => c.posts >= MINIMO && c.vezes !== null).sort((a, b) => b.vezes! - a.vezes!)[0] ?? null;

type Ponto = { followers_count: number | null; collected_at: string } | null | undefined;
/** Crescimento de seguidores entre a primeira e a última coleta do período; precisa de 3 dias de histórico. */
export function followerGrowth(inicio: Ponto, fim: Ponto): { percent: number; days: number } | null {
  if (!inicio?.followers_count || !fim?.followers_count) return null;
  const days = Math.round((Date.parse(fim.collected_at) - Date.parse(inicio.collected_at)) / 86_400_000);
  return days >= 3 ? { percent: (fim.followers_count / inicio.followers_count - 1) * 100, days } : null;
}

export type Medida = "comentarios" | "interacoes" | "engajamento" | "frequencia" | "crescimento";
export interface LinhaDoPlacar { id: string; comentarios: number | null; interacoes: number | null; engajamento: number | null; frequencia: number; crescimento: number | null; posts: number; acima: number }
export function linhaDoPlacar(perfil: { id: string; followers_count?: number | null; growth?: { percent: number } | null }, lidos: PostLido[], dias: number): LinhaDoPlacar {
  const inter = lidos.flatMap((p) => (p.post.interactions === null ? [] : [p.post.interactions])), com = lidos.flatMap((p) => (p.post.comments_count === null ? [] : [p.post.comments_count]));
  // Com a maioria das curtidas oculta, a média sairia de meia dúzia de posts: melhor dizer que não dá para saber.
  const interacoes = inter.length && inter.length >= lidos.length / 2 ? media(inter) : null;
  return {
    id: perfil.id, comentarios: media(com), interacoes, engajamento: interacoes !== null && perfil.followers_count ? (100 * interacoes) / perfil.followers_count : null,
    frequencia: lidos.length / (dias / 7), crescimento: perfil.growth?.percent ?? null, posts: lidos.length, acima: lidos.filter((p) => (p.vezes ?? 0) > 1).length,
  };
}
