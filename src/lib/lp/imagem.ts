// Imagens das landing pages. Cada foto é servida no tamanho da tela por
// /api/lp/img (mesmo domínio da página), a partir de versões prontas que ficam
// guardadas no Storage: o servidor não converte nada na hora em que o visitante
// pede, e um deploy não apaga o que já foi feito (src/lib/lp/imagem-servidor.ts).
// Só vale para arquivos do bucket das landing pages; qualquer outro endereço,
// SVG ou a prévia do editor usam o arquivo original.

/** Larguras prontas de cada foto. A menor é a miniatura que segura a moldura enquanto a foto chega. */
export const LP_LARGURAS = [48, 480, 828, 1200, 1600] as const;
export const LP_MINIATURA = 48;
const PASTA_PUBLICA = "/storage/v1/object/public/lp-midia/";
const BASE = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
/** dono/pasta/arquivo.ext, só com os caracteres que o envio usa. */
const CAMINHO = /^[\w-]+\/[\w-]+\/[\w-]+\.(?:jpe?g|png|webp)$/i;

/** Caminho do arquivo no bucket, ou null se a imagem não é uma foto enviada pelo painel. */
export function caminhoNoBucket(url: string): string | null {
  if (!BASE.startsWith("https://") || !url.startsWith(`${BASE}${PASTA_PUBLICA}`)) return null;
  const caminho = url.slice(BASE.length + PASTA_PUBLICA.length);
  return caminhoValido(caminho) ? caminho : null;
}

export function caminhoValido(caminho: string): boolean {
  return CAMINHO.test(caminho);
}

const versao = (caminho: string, largura: number) => `/api/lp/img/${caminho}/${largura}`;

export interface LpImg {
  src: string;
  srcSet?: string;
  sizes?: string;
}

/**
 * Atributos de <img> para uma imagem da página.
 * `sizes` descreve a largura que a imagem ocupa (ex.: "100vw" ou "(min-width: 900px) 50vw, 100vw").
 * `max` evita baixar a maior versão onde ela não faz diferença (carrossel).
 */
export function lpImg(url: string, sizes: string, original = false, max = 1600): LpImg {
  const caminho = original ? null : caminhoNoBucket(url);
  if (!caminho) return { src: url };
  const larguras = LP_LARGURAS.filter((l) => l > LP_MINIATURA && l <= max);
  return { src: versao(caminho, 828), srcSet: larguras.map((l) => `${versao(caminho, l)} ${l}w`).join(", "), sizes };
}

/** Miniatura (~1 KB) para o fundo da moldura; null quando a foto não passa por aqui. */
export function lpMiniatura(url: string, original = false): string | null {
  const caminho = original ? null : caminhoNoBucket(url);
  return caminho ? versao(caminho, LP_MINIATURA) : null;
}
