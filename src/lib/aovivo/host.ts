// Domínio público do Ao Vivo. No subdomínio as páginas aparecem sem o prefixo
// (/minha-aula, /s/<token>); em outro domínio (dashboard, localhost) ficam em
// /assista/... — útil para o admin ver a página antes de publicar o domínio.

export const AOVIVO_PATH_PREFIX = "/assista";
export const AOVIVO_URL_PADRAO = "https://aovivo.genesycompany.com";

export function isAoVivoHost(host: string | null | undefined): boolean {
  if (!host) return false;
  return host.toLowerCase().split(":")[0].startsWith("aovivo.");
}

export function aoVivoBasePath(host: string | null | undefined): string {
  return isAoVivoHost(host) ? "" : AOVIVO_PATH_PREFIX;
}

/** Endereço público do evento, para copiar no painel. */
export function aoVivoUrlPublica(slug: string): string {
  const base = (process.env.NEXT_PUBLIC_AOVIVO_URL || AOVIVO_URL_PADRAO).replace(/\/$/, "");
  return `${base}/${slug}`;
}
