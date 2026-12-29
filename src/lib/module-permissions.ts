// Permissões por submódulo — sem "use client", usado no servidor e no cliente.
//
// As chaves continuam morando em user_profiles.permissions (jsonb array):
//   "marketing"                        → módulo
//   "marketing.instagram"              → submódulo
//   "marketing.instagram.automations"  → aba do submódulo
//   "marketing.instagram:own"          → escopo (não é um nível da árvore)
//
// Compatibilidade: um nível sem nenhuma chave filha libera todos os filhos.
// Quem já tinha só "marketing" continua vendo o módulo inteiro; a restrição só
// começa quando ao menos um submódulo é marcado explicitamente.

export interface PermissionNode {
  key: string;
  label: string;
  description?: string;
  children?: PermissionNode[];
}

export const INSTAGRAM_OWN_ACCOUNTS_PERMISSION = "marketing.instagram:own";

export const MARKETING_SUBMODULES: PermissionNode[] = [
  { key: "marketing.integracoes", label: "Integrações", description: "Conexões do Instagram e da Meta" },
  {
    // A Central do Instagram saiu do menu: publicação e automações vivem na Obra Digital. As chaves
    // continuam porque as rotas da API do Instagram conferem cada aba.
    key: "marketing.instagram",
    label: "Instagram: publicação e automações",
    children: [
      { key: "marketing.instagram.reports", label: "Painel profissional" },
      { key: "marketing.instagram.overview", label: "Planejamento" },
      { key: "marketing.instagram.posts", label: "Publicações" },
      { key: "marketing.instagram.calendar", label: "Agenda" },
      { key: "marketing.instagram.automations", label: "Automações" },
    ],
  },
  { key: "marketing.concorrentes", label: "Concorrentes" },
  { key: "marketing.calendario", label: "Calendário Editorial" },
  { key: "marketing.gerador", label: "Gerador de Posts" },
  { key: "marketing.trafego", label: "Tráfego Pago" },
  { key: "marketing.inteligencia", label: "Inteligência Imobiliária", description: "Mercado, compradores e o que vende nos anúncios" },
];

/** Abas do CRM. As de configuração da conta ficam só com administradores (ver SO_ADMIN). */
export const CRM_SUBMODULES: PermissionNode[] = [
  { key: "crm.funil", label: "Funil" },
  { key: "crm.analise", label: "Análise do CRM" },
  { key: "crm.metas", label: "Metas" },
  { key: "crm.relatorios", label: "Relatórios" },
  { key: "crm.pipelines", label: "Pipelines" },
  { key: "crm.notificacoes", label: "Notificações" },
  { key: "crm.formularios-meta", label: "Formulários Meta" },
  { key: "crm.roletas", label: "Roletas" },
  { key: "crm.automacoes", label: "Automações" },
];

export const MODULE_SUBMODULES: Record<string, PermissionNode[]> = {
  marketing: MARKETING_SUBMODULES,
  crm: CRM_SUBMODULES,
};

/**
 * O que um módulo libera quando o membro não tem nenhuma aba marcada (cadastros antigos).
 * Sem entrada aqui, vale a regra geral: nenhuma aba marcada libera todas.
 */
const LEGACY_DEFAULT_CHILDREN: Record<string, string[]> = {
  crm: ["crm.funil", "crm.analise"],
};

function isDirectChild(permission: string, parent: string) {
  if (!permission.startsWith(`${parent}.`)) return false;
  const rest = permission.slice(parent.length + 1);
  return rest.length > 0 && !rest.includes(".") && !rest.includes(":");
}

/** Confere uma chave hierárquica ("a.b.c") sem considerar papel de admin. */
export function hasPermissionKey(permissions: readonly string[] | null | undefined, key: string) {
  const list = permissions ?? [];
  const segments = key.split(".");
  if (!list.includes(segments[0])) return false;
  for (let depth = 1; depth < segments.length; depth += 1) {
    const parent = segments.slice(0, depth).join(".");
    const current = segments.slice(0, depth + 1).join(".");
    if (list.includes(current)) continue;
    if (list.some((permission) => isDirectChild(permission, parent))) return false;
    const legacy = LEGACY_DEFAULT_CHILDREN[parent];
    if (legacy && !legacy.includes(current)) return false;
  }
  return true;
}

/**
 * Módulos com informação da empresa (clientes, dinheiro, anúncios, equipe). Só administradores, mesmo
 * que o membro tenha a chave marcada de antes. O banco aplica a mesma regra (política so_admin).
 */
const SO_ADMIN = [
  "clientes", "financeiro", "trafego", "portais", "performance", "formularios", "marketing.trafego", "marketing.inteligencia",
  "crm.pipelines", "crm.notificacoes", "crm.formularios-meta", "crm.roletas", "crm.automacoes",
];
export const soAdmin = (key: string) => SO_ADMIN.some(k => key === k || key.startsWith(`${k}.`));

/** Admin e dono da conta sempre passam. */
export function canAccess(permissions: readonly string[] | null | undefined, key: string, isAdmin: boolean) {
  return isAdmin || (!soAdmin(key) && hasPermissionKey(permissions, key));
}

/** Membro que só enxerga as contas do Instagram que ele mesmo conectou. */
export function isInstagramOwnScoped(permissions: readonly string[] | null | undefined, isAdmin: boolean) {
  return !isAdmin && (permissions ?? []).includes(INSTAGRAM_OWN_ACCOUNTS_PERMISSION);
}

export function hasCrmAccess(permissions: readonly string[] | null | undefined, isAdmin: boolean) {
  return isAdmin || (permissions ?? []).includes("crm");
}

/** Chaves de módulo de primeiro nível (para contagens e selos). */
export function topLevelPermissions(permissions: readonly string[]) {
  return permissions.filter((permission) => !permission.includes(".") && !permission.includes(":"));
}

function descendants(node: PermissionNode): string[] {
  return (node.children ?? []).flatMap((child) => [child.key, ...descendants(child)]);
}

/** Todas as chaves de submódulo/aba de um módulo, para marcar tudo de uma vez. */
export function allSubmoduleKeys(moduleKey: string) {
  return (MODULE_SUBMODULES[moduleKey] ?? []).flatMap((node) => [node.key, ...descendants(node)]);
}

/**
 * Converte o estado antigo (sem filhos = tudo liberado) em chaves explícitas
 * para o editor mostrar as caixas marcadas corretamente.
 */
export function expandLegacyPermissions(permissions: readonly string[]) {
  const result = new Set(permissions);
  const expand = (parentKey: string, nodes: PermissionNode[]) => {
    if (!hasPermissionKey(Array.from(result), parentKey)) return;
    const restricted = nodes.some((node) => result.has(node.key));
    const legacy = LEGACY_DEFAULT_CHILDREN[parentKey];
    for (const node of nodes) {
      if (!restricted && (!legacy || legacy.includes(node.key))) result.add(node.key);
      if (node.children?.length && result.has(node.key)) expand(node.key, node.children);
    }
  };
  for (const [moduleKey, nodes] of Object.entries(MODULE_SUBMODULES)) expand(moduleKey, nodes);
  return Array.from(result);
}

/** Remove chaves de submódulo órfãs (módulo ou submódulo pai desmarcado). */
export function normalizePermissions(permissions: readonly string[]) {
  const set = new Set(permissions);
  return Array.from(set).filter((permission) => {
    const [tree] = permission.split(":");
    const segments = tree.split(".");
    for (let depth = 1; depth <= segments.length; depth += 1) {
      const ancestor = segments.slice(0, depth).join(".");
      if (ancestor !== permission && !set.has(ancestor)) return false;
    }
    return true;
  });
}

// ── Rotas do módulo Marketing ────────────────────────────────────────────────

const MARKETING_ROUTES: Array<{ prefix: string; key: string }> = [
  { prefix: "/marketing/integracoes", key: "marketing.integracoes" },
  { prefix: "/marketing/relatorios", key: "marketing.instagram" },
  { prefix: "/marketing/automacoes", key: "marketing.instagram.automations" },
  { prefix: "/marketing/concorrentes", key: "marketing.concorrentes" },
  { prefix: "/marketing/calendario", key: "marketing.calendario" },
  { prefix: "/marketing/ideias", key: "marketing.calendario" },
  { prefix: "/marketing/assets", key: "marketing.calendario" },
  { prefix: "/marketing/gerador", key: "marketing.gerador" },
  { prefix: "/marketing/trafego", key: "marketing.trafego" },
  { prefix: "/marketing/inteligencia", key: "marketing.inteligencia" },
];

export const MARKETING_SUBMODULE_HOME: Record<string, string> = {
  "marketing.integracoes": "/marketing/integracoes",
  "marketing.instagram": "/ritmo?tela=instagram",
  "marketing.concorrentes": "/marketing/concorrentes",
  "marketing.calendario": "/marketing/calendario",
  "marketing.gerador": "/marketing/gerador",
  "marketing.trafego": "/marketing/trafego",
  "marketing.inteligencia": "/marketing/inteligencia",
};

export function marketingPermissionForPath(pathname: string) {
  return MARKETING_ROUTES.find((route) => pathname === route.prefix || pathname.startsWith(`${route.prefix}/`))?.key ?? null;
}

export function firstMarketingHome(permissions: readonly string[] | null | undefined, isAdmin: boolean) {
  const first = MARKETING_SUBMODULES.find((node) => canAccess(permissions, node.key, isAdmin));
  return first ? MARKETING_SUBMODULE_HOME[first.key] : null;
}
