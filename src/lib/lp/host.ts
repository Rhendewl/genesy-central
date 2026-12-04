// Domínio público das landing pages. No subdomínio a página aparece sem o
// prefixo (lp.genesycompany.com/<endereço>); em outro domínio (dashboard,
// localhost) fica em /lp/<endereço>.

export const LP_PATH_PREFIX = "/lp";
export const LP_URL_PADRAO = "https://lp.genesycompany.com";

export function isLpHost(host: string | null | undefined): boolean {
  if (!host) return false;
  return host.toLowerCase().split(":")[0].startsWith("lp.");
}

/** Endereço público da página, para copiar no painel. */
export function lpUrlPublica(slug: string): string {
  const base = (process.env.NEXT_PUBLIC_LP_URL || LP_URL_PADRAO).replace(/\/$/, "");
  return `${base}/${slug}`;
}

/** Endereços que não podem virar página (rotas do próprio app no subdomínio). */
export const LP_SLUGS_RESERVADOS = new Set(["api", "lp", "previa", "_next", "favicon.ico", "robots.txt", "sitemap.xml", "www", "admin"]);
