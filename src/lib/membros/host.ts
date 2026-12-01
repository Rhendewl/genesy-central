// Domínio da área de membros. No subdomínio as rotas aparecem sem o prefixo
// (/aula/123); em qualquer outro domínio (dashboard, localhost) elas ficam em
// /membros/... — útil para o admin visualizar como aluno.

export const MEMBROS_PATH_PREFIX = "/membros";

export function isMembrosHost(host: string | null | undefined): boolean {
  if (!host) return false;
  return host.toLowerCase().split(":")[0].startsWith("membros.");
}

export function membrosBasePath(host: string | null | undefined): string {
  return isMembrosHost(host) ? "" : MEMBROS_PATH_PREFIX;
}

export function membrosHref(base: string, path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (clean === "/") return base || "/";
  if (clean.startsWith("/?") || clean.startsWith("/#")) return `${base || ""}${base ? clean.slice(1) : clean}`;
  return `${base}${clean}`;
}
