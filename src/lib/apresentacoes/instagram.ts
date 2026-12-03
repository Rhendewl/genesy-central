/**
 * Busca de fotos de um perfil comercial do Instagram para a apresentação.
 *
 * Usa a Business Discovery da Graph API (login do Facebook): com o token da
 * conexão Meta e a conta do Instagram ligada a uma Página da Genesy, lê os
 * posts públicos de outro perfil comercial ou de criador. Exige as permissões
 * instagram_basic e instagram_manage_insights além de pages_read_engagement.
 */

const GRAPH = "https://graph.facebook.com/v21.0";

/** Lê "@perfil", "perfil" ou um link do Instagram e devolve o nome do perfil. */
export function lerPerfilInstagram(valor: string): string | null {
  let v = (valor ?? "").trim();
  if (!v) return null;
  const link = v.match(/instagram\.com\/([^/?#\s]+)/i);
  if (link) v = link[1];
  v = v.replace(/^@+/, "").replace(/\/+$/, "").toLowerCase();
  if (["p", "reel", "reels", "stories", "explore"].includes(v)) return null;
  return /^[a-z0-9._]{1,30}$/.test(v) ? v : null;
}

export interface IgPost {
  id: string;
  tipo: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  imagem: string | null;
  curtidas: number;
  comentarios: number;
  data: string;
  legenda: string;
}

interface IgMediaBruta {
  id: string;
  media_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  like_count?: number;
  comments_count?: number;
  timestamp?: string;
  caption?: string;
  children?: { data?: { media_type?: string; media_url?: string; thumbnail_url?: string }[] };
}

export function normalizarPost(m: IgMediaBruta): IgPost {
  const tipo = m.media_type === "VIDEO" || m.media_type === "CAROUSEL_ALBUM" ? m.media_type : "IMAGE";
  let imagem: string | null = null;
  if (tipo === "VIDEO") imagem = m.thumbnail_url ?? null;
  else if (tipo === "CAROUSEL_ALBUM") {
    const primeiro = m.children?.data?.find((c) => c.media_type !== "VIDEO") ?? m.children?.data?.[0];
    imagem = m.media_url && !/\.mp4(\?|$)/i.test(m.media_url) ? m.media_url : primeiro?.media_url ?? primeiro?.thumbnail_url ?? null;
  } else imagem = m.media_url ?? null;
  return {
    id: m.id,
    tipo,
    imagem: imagem && /^https:\/\//i.test(imagem) ? imagem : null,
    curtidas: Math.max(0, m.like_count ?? 0),
    comentarios: Math.max(0, m.comments_count ?? 0),
    data: m.timestamp ?? "",
    legenda: (m.caption ?? "").slice(0, 400),
  };
}

const PROFISSIONAL =
  /im[óo]ve(l|is)|apartamento|ap\b|casa (à|a) venda|lan[çc]amento|empreendimento|decorado|planta|m²|m2\b|quartos?|su[íi]tes?|vagas?|condom[íi]nio|loteamento|lotes?\b|obra|entrega das chaves|chaves|corretor|corretora|imobili[áa]ria|incorporadora|construtora|creci|vendid[oa]|venda|investimento|financiamento|valoriza|escrit[óo]rio|reuni[ãa]o|equipe|time|evento|palestra|treinamento|cliente|neg[óo]cio|mercado|stand|plant[ãa]o/i;
const PESSOAL =
  /fam[íi]lia|filh[oa]s?|esposa|marido|namorad[oa]|m[ãa]e\b|pai\b|beb[êe]|anivers[áa]rio|parab[ée]ns|f[ée]rias|viagem|praia|amor|casamento|natal|ano novo|domingo|churrasco|pet\b|cachorr|gat[oa]|gratid[ãa]o|nossa casa/i;

/** Quanto a legenda soa profissional (positivo) ou pessoal (negativo). */
export function notaLegenda(legenda: string): number {
  const t = legenda.toLowerCase();
  const prof = (t.match(new RegExp(PROFISSIONAL.source, "gi")) ?? []).length;
  const pess = (t.match(new RegExp(PESSOAL.source, "gi")) ?? []).length;
  return Math.min(prof, 4) - Math.min(pess, 4) * 1.5;
}

/** Fotos da capa (espiral). */
export const CAPA_FOTOS = 7;

const interacao = (p: IgPost) => p.curtidas + p.comentarios * 3;

/** Candidatas à capa: fotos e carrosséis por interação; capa de vídeo só completa. */
export function candidatasCapa(posts: IgPost[], n = 14): IgPost[] {
  const comImagem = posts.filter((p) => p.imagem);
  const porScore = (a: IgPost, b: IgPost) => interacao(b) - interacao(a) || b.data.localeCompare(a.data);
  const fotos = comImagem.filter((p) => p.tipo !== "VIDEO").sort(porScore);
  const videos = comImagem.filter((p) => p.tipo === "VIDEO").sort(porScore);
  return [...fotos, ...videos].slice(0, n);
}

/**
 * Capa: primeiro a foto mais profissional (imóvel, lançamento, escritório,
 * retrato de trabalho); depois as 6 com mais interação. `notasIa` (0 a 10, por id)
 * vem da leitura das imagens; sem ela, vale a legenda. Grade: os 9 posts mais
 * recentes, como o perfil aparece hoje.
 */
export function escolherFotos(posts: IgPost[], notasIa?: Map<string, number>): { capa: IgPost[]; grade: IgPost[] } {
  const candidatas = candidatasCapa(posts);
  const nota = (p: IgPost) => {
    const ia = notasIa?.get(p.id);
    return ia === undefined ? notaLegenda(p.legenda) : ia - 5 + notaLegenda(p.legenda) * 0.3;
  };
  const minimo = notasIa?.size ? 1 : 0.5;
  const pro = [...candidatas].filter((p) => nota(p) >= minimo).sort((a, b) => nota(b) - nota(a) || interacao(b) - interacao(a))[0];
  const capa = pro ? [pro, ...candidatas.filter((p) => p !== pro)].slice(0, CAPA_FOTOS) : candidatas.slice(0, CAPA_FOTOS);
  const grade = posts
    .filter((p) => p.imagem)
    .sort((a, b) => b.data.localeCompare(a.data))
    .slice(0, 9);
  return { capa, grade };
}

export class IgErro extends Error {
  constructor(
    message: string,
    /** reconectar: falta permissão na conexão Meta. perfil: perfil não encontrado ou não comercial. */
    public motivo: "reconectar" | "perfil" | "outro",
  ) {
    super(message);
  }
}

async function graph<T>(path: string, token: string): Promise<T> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`${GRAPH}${path}${sep}access_token=${encodeURIComponent(token)}`, { cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number; error_subcode?: number } };
  if (!res.ok || body.error) {
    const e = body.error ?? {};
    const msg = e.message ?? `Meta respondeu ${res.status}`;
    if (e.code === 190) throw new IgErro("A conexão com a Meta expirou. Reconecte a Meta para buscar fotos do Instagram.", "reconectar");
    if (e.code === 10 || e.code === 200 || /permission/i.test(msg)) {
      throw new IgErro("A conexão com a Meta ainda não tem a permissão do Instagram. Reconecte a Meta com o Instagram liberado.", "reconectar");
    }
    if (e.code === 110 || /Invalid user id|Cannot find User|business account/i.test(msg)) {
      throw new IgErro("Não encontrei esse perfil. Ele precisa existir e ser uma conta comercial ou de criador. Se for pessoal, envie as fotos à mão.", "perfil");
    }
    throw new IgErro(msg, "outro");
  }
  return body;
}

/** Contas do Instagram ligadas às Páginas que o token administra. */
export async function contasInstagram(token: string): Promise<{ id: string; username: string }[]> {
  const r = await graph<{ data?: { instagram_business_account?: { id: string; username?: string } }[] }>(
    "/me/accounts?fields=instagram_business_account{id,username}&limit=100",
    token,
  );
  return (r.data ?? [])
    .map((p) => p.instagram_business_account)
    .filter((c): c is { id: string; username?: string } => !!c?.id)
    .map((c) => ({ id: c.id, username: c.username ?? "" }));
}

export interface IgPerfil {
  username: string;
  nome: string;
  avatar: string | null;
  seguidores: number | null;
  posts: IgPost[];
}

export async function buscarPerfil(igUserId: string, perfil: string, token: string): Promise<IgPerfil> {
  const media =
    "media.limit(40){id,caption,media_type,media_url,thumbnail_url,like_count,comments_count,timestamp,children{media_type,media_url,thumbnail_url}}";
  const campos = `business_discovery.username(${perfil}){username,name,profile_picture_url,followers_count,${media}}`;
  const r = await graph<{
    business_discovery?: {
      username?: string;
      name?: string;
      profile_picture_url?: string;
      followers_count?: number;
      media?: { data?: IgMediaBruta[] };
    };
  }>(`/${igUserId}?fields=${encodeURIComponent(campos)}`, token);
  const bd = r.business_discovery;
  if (!bd) throw new IgErro("Não encontrei esse perfil no Instagram.", "perfil");
  return {
    username: bd.username ?? perfil,
    nome: bd.name ?? "",
    avatar: bd.profile_picture_url ?? null,
    seguidores: bd.followers_count ?? null,
    posts: (bd.media?.data ?? []).map(normalizarPost),
  };
}
