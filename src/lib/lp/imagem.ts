// Imagens das landing pages servidas pelo otimizador do Next (/_next/image):
// o navegador recebe AVIF ou WebP no tamanho da tela, com cache longo. Só vale
// para arquivos do Storage público do Supabase (o mesmo domínio liberado em
// next.config.mjs); qualquer outro endereço, SVG ou a prévia do editor usam o
// arquivo original.

const LARGURAS = [640, 828, 1200, 1920] as const;
const BASE = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");

function otimizavel(url: string): boolean {
  if (!BASE.startsWith("https://")) return false;
  if (!url.startsWith(`${BASE}/storage/v1/object/public/`)) return false;
  return !/\.svg(\?|$)/i.test(url);
}

const otimizada = (url: string, largura: number) => `/_next/image?url=${encodeURIComponent(url)}&w=${largura}&q=75`;

export interface LpImg {
  src: string;
  srcSet?: string;
  sizes?: string;
}

/**
 * Atributos de <img> para uma imagem da página.
 * `sizes` descreve a largura que a imagem ocupa (ex.: "100vw" ou "(min-width: 900px) 50vw, 100vw").
 */
export function lpImg(url: string, sizes: string, original = false): LpImg {
  if (original || !otimizavel(url)) return { src: url };
  return { src: otimizada(url, 1200), srcSet: LARGURAS.map((l) => `${otimizada(url, l)} ${l}w`).join(", "), sizes };
}
