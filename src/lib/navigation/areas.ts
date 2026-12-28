import type { ElementType } from "react";
import { WhatsappIcon } from "@/components/ui/WhatsappIcon";
import {
  BarChart3,
  Bot,
  BriefcaseBusiness,
  Calculator,
  Calendar,
  CalendarDays,
  CheckSquare,
  Clapperboard,
  Construction,
  ClipboardCheck,
  Contact,
  FileSignature,
  GraduationCap,
  HeartPulse,
  KanbanSquare,
  LayoutDashboard,
  LayoutGrid,
  LayoutTemplate,
  Megaphone,
  MonitorSmartphone,
  MousePointerClick,
  NotebookPen,
  NotepadText,
  PanelsTopLeft,
  Presentation,
  Radio,
  Rocket,
  Settings,
  Star,
  Target,
  TrendingUp,
  Users,
  Wallet,
  Binoculars,
  BadgeDollarSign,
  MapPinned,
} from "lucide-react";
import { hasPermissionKey, soAdmin } from "@/lib/module-permissions";
import { InstagramIcon } from "@/lib/navigation/icons";

// ─────────────────────────────────────────────────────────────────────────────
// Navegação por áreas
//
// Fonte única do menu: Dock (computador), menu do celular e busca ⌘K leem
// daqui. Cada área é um setor da empresa; cada módulo aponta para uma rota que
// já existe (os links antigos continuam valendo). A ordem do Dock é a ordem
// de NAV_AREAS.
// ─────────────────────────────────────────────────────────────────────────────

export type NavAreaId = "inicio" | "equipe" | "comercial" | "marketing" | "clientes" | "financeiro" | "config";

export interface NavModule {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: ElementType;
  /** Chave de permissão (user_profiles.permissions). Aceita chaves hierárquicas ("marketing.trafego"). */
  permKey?: string;
  /** Só dono e administradores. */
  adminOnly?: boolean;
  /** Grupo dentro do painel da área. */
  section?: string;
  /** Caminhos (prefixos) que contam como este módulo, além do href. */
  paths?: string[];
  /** Aba (?tab=) que identifica o módulo quando várias entradas usam a mesma página. */
  tab?: string;
  /** Palavras extras para a busca. */
  keywords?: string[];
}

export interface NavArea {
  id: NavAreaId;
  label: string;
  tagline: string;
  icon: ElementType;
  modules: NavModule[];
}

export const NAV_AREAS: NavArea[] = [
  {
    id: "inicio",
    label: "Início",
    tagline: "O resumo do dia",
    icon: LayoutDashboard,
    modules: [
      { id: "dashboard", label: "Dashboard geral", description: "Tarefas, leads, funil, receita e agenda do dia", href: "/", icon: LayoutDashboard, permKey: "dashboard", keywords: ["inicio", "resumo", "home"] },
    ],
  },
  {
    id: "equipe",
    label: "Equipe",
    tagline: "O dia a dia do time",
    icon: CheckSquare,
    modules: [
      { id: "tarefas", label: "Tarefas", description: "Quadro e lista de tarefas", href: "/workspace/kanban", icon: KanbanSquare, permKey: "workspace", section: "Workspace", paths: ["/workspace/kanban", "/workspace/configuracoes"], keywords: ["workspace", "kanban", "to-do"] },
      { id: "objetivos", label: "Objetivos", description: "Metas e OKRs da empresa", href: "/workspace/objetivos", icon: Target, adminOnly: true, section: "Workspace", keywords: ["okr", "metas"] },
      { id: "notas", label: "Notas", description: "Documentos e anotações do time", href: "/workspace/notas", icon: NotebookPen, permKey: "workspace", section: "Workspace", keywords: ["documentos", "anotações"] },
      { id: "calendario-equipe", label: "Calendário", description: "Prazos e compromissos da equipe", href: "/workspace/calendario", icon: CalendarDays, permKey: "workspace", section: "Workspace", keywords: ["prazos"] },
      { id: "performance", label: "Performance", description: "Nota de cada pessoa do time", href: "/performance", icon: BarChart3, permKey: "performance", section: "Time", keywords: ["equipe", "ranking", "pódio"] },
      { id: "agentes", label: "Agentes IA", description: "Alfred, Bruce e a esteira de trabalho", href: "/agentes", icon: Bot, adminOnly: true, section: "Time", paths: ["/agentes", "/esteira"], keywords: ["alfred", "bruce", "esteira", "ia"] },
    ],
  },
  {
    id: "comercial",
    label: "Comercial",
    tagline: "Do lead à venda",
    icon: BriefcaseBusiness,
    modules: [
      { id: "crm", label: "CRM", description: "Funil, pipelines, roletas e automações", href: "/crm", icon: Users, permKey: "crm", section: "Vendas", keywords: ["leads", "funil", "pipeline", "roleta"] },
      { id: "meu-whatsapp", label: "Meu WhatsApp", description: "Resposta na hora para o lead novo, pelo seu WhatsApp", href: "/meu-whatsapp", icon: WhatsappIcon, permKey: "crm", section: "Vendas", keywords: ["whatsapp do corretor", "resposta automática", "resposta rápida", "qr code", "conectar whatsapp", "lead novo", "zap"] },
      { id: "agenda", label: "Agenda", description: "Reuniões e horários que o lead marca", href: "/agendamentos", icon: Calendar, permKey: "agendamentos", section: "Vendas", keywords: ["agendamentos", "reuniões"] },
      { id: "apresentacoes", label: "Apresentações", description: "Diagnóstico ao vivo e proposta em PDF", href: "/apresentacoes", icon: Presentation, adminOnly: true, section: "Vendas", keywords: ["proposta", "diagnóstico", "pitch"] },
      { id: "formularios", label: "Formulários", description: "Captação e qualificação de leads", href: "/formularios", icon: NotepadText, permKey: "formularios", section: "Ferramentas", keywords: ["forms", "captação"] },
      { id: "calculadora", label: "Calculadora de fluxo", description: "Simulação de pagamento para o comprador", href: "/calculadora", icon: Calculator, permKey: "calculadora", section: "Ferramentas", keywords: ["fluxo de pagamento", "simulação"] },
      { id: "membros", label: "Área de membros", description: "Formações e alunos", href: "/area-de-membros", icon: GraduationCap, adminOnly: true, section: "Ferramentas", keywords: ["cursos", "alunos", "formações"] },
    ],
  },
  {
    id: "marketing",
    label: "Marketing",
    tagline: "Atrair e gerar demanda",
    icon: Megaphone,
    modules: [
      { id: "instagram", label: "Instagram", description: "Painel, planejamento, publicações e automações", href: "/marketing/relatorios", icon: InstagramIcon, permKey: "marketing.instagram", section: "Conteúdo", paths: ["/marketing/relatorios", "/marketing/automacoes"], keywords: ["central do instagram", "direct", "posts"] },
      { id: "ritmo", label: "Obra Digital", description: "Cada post é um tijolo: pautas prontas, teleprompter e a torre do ano", href: "/ritmo", icon: Construction, permKey: "ritmo", section: "Conteúdo", keywords: ["obra", "torre", "ritmo", "pauta", "pautas", "ideias", "reels", "teleprompter", "roteiro", "gravar", "conteúdo", "stories"] },
      { id: "calendario-editorial", label: "Calendário editorial", description: "Tudo que vai ao ar, por data", href: "/marketing/calendario", icon: CalendarDays, permKey: "marketing.calendario", section: "Conteúdo", keywords: ["conteúdo", "posts"] },
      { id: "gerador", label: "Gerador de posts", description: "Criação de posts e carrosséis", href: "/marketing/gerador", icon: PanelsTopLeft, permKey: "marketing.gerador", section: "Conteúdo", keywords: ["carrossel", "criativo"] },
      { id: "ao-vivo", label: "Ao Vivo", description: "Sessões programadas do vídeo, com chat e roteiro", href: "/ao-vivo", icon: Radio, adminOnly: true, section: "Lançamentos", keywords: ["live", "webinar", "lançamento", "aula", "estreia", "sessão"] },
      { id: "landing-pages", label: "Landing pages", description: "Páginas de captação por cliente, com pixel e webhook", href: "/landing-pages", icon: LayoutTemplate, adminOnly: true, section: "Lançamentos", keywords: ["lp", "página de captura", "landing page", "leads", "webhook", "pixel", "cadastro"] },
      { id: "whatsapp", label: "WhatsApp", description: "Disparos, automações, modelos e conversas", href: "/whatsapp", icon: WhatsappIcon, adminOnly: true, section: "Conversas", keywords: ["central do whatsapp", "disparo", "automação", "mensagem", "zap", "modelos", "conversas"] },
      { id: "trafego", label: "Tráfego pago", description: "Contas de anúncio e campanhas", href: "/marketing/trafego", icon: TrendingUp, permKey: "marketing.trafego", section: "Mídia e mercado", paths: ["/marketing/trafego", "/trafego"], keywords: ["meta ads", "anúncios", "campanhas"] },
      { id: "inteligencia", label: "Inteligência Imobiliária", description: "Onde vende, o que vende, quem compra e como vender", href: "/marketing/inteligencia", icon: MapPinned, permKey: "marketing.inteligencia", section: "Mídia e mercado", keywords: ["mercado", "mapa", "bairros", "valorização", "tipologia", "comprador", "ganchos", "joão pessoa", "cabedelo", "m2"] },
      { id: "concorrentes", label: "Concorrentes", description: "O que os concorrentes publicam", href: "/marketing/concorrentes", icon: Binoculars, permKey: "marketing.concorrentes", section: "Mídia e mercado" },
      { id: "site", label: "Site Genesy", description: "Acessos, leads e landing pages", href: "/site-analytics", icon: MousePointerClick, adminOnly: true, section: "Mídia e mercado", keywords: ["landing page", "pixel", "analytics"] },
    ],
  },
  {
    id: "clientes",
    label: "Clientes",
    tagline: "Entregar, provar resultado e reter",
    icon: Contact,
    modules: [
      { id: "carteira", label: "Carteira", description: "Rentabilidade e situação de cada cliente", href: "/clientes", icon: LayoutGrid, permKey: "clientes", section: "Carteira", tab: "visao_geral", keywords: ["visão geral", "rentabilidade"] },
      { id: "contratos", label: "Contratos", description: "Modelos, documentos e assinaturas", href: "/clientes?tab=contratos", icon: FileSignature, permKey: "clientes", section: "Carteira", tab: "contratos", keywords: ["assinatura"] },
      { id: "onboarding", label: "Onboarding", description: "Entrada do cliente novo, passo a passo", href: "/workspace/onboarding", icon: Rocket, adminOnly: true, section: "Carteira", keywords: ["implantação"] },
      { id: "vgv", label: "VGV", description: "Vendas, campanhas e retorno do investimento", href: "/clientes?tab=vgv", icon: BadgeDollarSign, permKey: "clientes", section: "Resultados", tab: "vgv", keywords: ["vendas", "roas", "comissão"] },
      { id: "analise-comercial", label: "Análise Comercial", description: "O que os corretores dizem das campanhas", href: "/clientes?tab=analise_comercial", icon: ClipboardCheck, permKey: "clientes", section: "Resultados", tab: "analise_comercial", keywords: ["corretores", "coleta", "feedback"] },
      { id: "saude", label: "Saúde", description: "Risco e situação da operação", href: "/clientes?tab=saude", icon: HeartPulse, permKey: "clientes", section: "Relacionamento", tab: "saude", keywords: ["churn", "risco"] },
      { id: "nps", label: "NPS", description: "Satisfação dos clientes", href: "/clientes?tab=nps", icon: Star, permKey: "clientes", section: "Relacionamento", tab: "nps", keywords: ["satisfação", "pesquisa"] },
      { id: "portais", label: "Portais do cliente", description: "O que o cliente acompanha do lado dele", href: "/trafego?tab=portais", icon: MonitorSmartphone, permKey: "marketing.trafego", section: "Relacionamento", paths: ["/portais"], tab: "portais", keywords: ["portal", "saldo"] },
    ],
  },
  {
    id: "financeiro",
    label: "Financeiro",
    tagline: "Os números da empresa",
    icon: Wallet,
    modules: [
      { id: "financeiro", label: "Financeiro", description: "Receitas, despesas, caixa e inadimplência", href: "/financeiro", icon: Wallet, permKey: "financeiro", keywords: ["receitas", "despesas", "fluxo de caixa", "inadimplência"] },
    ],
  },
  {
    id: "config",
    label: "Configurações",
    tagline: "Conta, time e permissões",
    icon: Settings,
    modules: [
      { id: "configuracoes", label: "Configurações", description: "Perfil, empresa, usuários e segurança", href: "/configuracoes", icon: Settings, permKey: "configuracoes", keywords: ["usuários", "permissões", "perfil", "segurança", "papel de parede", "plano de fundo"] },
    ],
  },
];

export interface NavAccess {
  /** null enquanto carrega (mostra tudo, como o Dock antigo). */
  isOwner: boolean | null;
  member: { role: string; is_active: boolean; permissions: string[] } | null;
}

export function canSeeModule(mod: NavModule, access: NavAccess) {
  if (access.isOwner === null || access.isOwner === true) return true;
  const member = access.member;
  if (!member || !member.is_active) return mod.permKey === "dashboard";
  if (member.role === "admin") return true;
  if (mod.adminOnly || (mod.permKey && soAdmin(mod.permKey))) return false;
  if (!mod.permKey) return true;
  return hasPermissionKey(member.permissions, mod.permKey);
}

/** Áreas com os módulos que a pessoa pode ver; áreas vazias somem. */
export function visibleAreas(access: NavAccess): NavArea[] {
  return NAV_AREAS
    .map((area) => ({ ...area, modules: area.modules.filter((mod) => canSeeModule(mod, access)) }))
    .filter((area) => area.modules.length > 0);
}

function modulePaths(mod: NavModule) {
  const base = mod.href.split("?")[0];
  return Array.from(new Set([base, ...(mod.paths ?? [])]));
}

function pathMatches(pathname: string, path: string) {
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

/** Módulo da rota atual: o caminho mais longo vence; a aba (?tab=) desempata. */
export function moduleForLocation(pathname: string, search = "", areas: NavArea[] = NAV_AREAS): { area: NavArea; mod: NavModule } | null {
  const tab = new URLSearchParams(search).get("tab");
  let best: { area: NavArea; mod: NavModule; score: number } | null = null;
  for (const area of areas) {
    for (const mod of area.modules) {
      for (const path of modulePaths(mod)) {
        if (!pathMatches(pathname, path)) continue;
        let score = path.length * 10;
        if (mod.tab) score += tab === mod.tab ? 5 : tab ? -1 : 0;
        if (!best || score > best.score) best = { area, mod, score };
      }
    }
  }
  if (best) return { area: best.area, mod: best.mod };
  if (pathname.startsWith("/marketing")) {
    const marketing = areas.find((area) => area.id === "marketing");
    if (marketing?.modules[0]) return { area: marketing, mod: marketing.modules[0] };
  }
  return null;
}

/**
 * Nome na barra do topo do celular; null no Início, que tem cabeçalho próprio. Módulos que são
 * abas da mesma página (Clientes) usam o nome da área, porque a aba troca sem mudar o endereço.
 */
export function tituloDaTela(pathname: string): string | null {
  if (pathname === "/") return null;
  const atual = moduleForLocation(pathname);
  if (!atual) return "Genesy";
  return atual.mod.tab ? atual.area.label : atual.mod.label;
}

/** Área que deve aparecer ativa no Dock para a rota atual. */
export function areaForLocation(pathname: string, search = "", areas: NavArea[] = NAV_AREAS): NavAreaId | null {
  return moduleForLocation(pathname, search, areas)?.area.id ?? null;
}

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Busca de módulos (⌘K): nome, área, descrição e palavras extras, sem acento. */
export function searchModules(query: string, areas: NavArea[]): Array<{ area: NavArea; mod: NavModule }> {
  const key = normalize(query);
  const all = areas.flatMap((area) => area.modules.map((mod) => ({ area, mod })));
  if (!key) return all;
  const scored = all.flatMap((entry) => {
    const label = normalize(entry.mod.label);
    const haystack = normalize([entry.mod.label, entry.area.label, entry.mod.description, entry.mod.section ?? "", ...(entry.mod.keywords ?? [])].join(" "));
    if (!haystack.includes(key) && !key.split(/\s+/).every((word) => haystack.includes(word))) return [];
    const score = label.startsWith(key) ? 0 : label.includes(key) ? 1 : 2;
    return [{ entry, score }];
  });
  return scored.sort((a, b) => a.score - b.score).map(({ entry }) => entry);
}
