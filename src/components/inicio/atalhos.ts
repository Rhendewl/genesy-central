import { HandCoins, LayoutTemplate, Presentation, Send, UserPlus, type LucideIcon } from "lucide-react";
import { NAV_AREAS } from "@/lib/navigation/areas";

/** Atalhos de criação; cada um só aparece para quem pode ver o módulo. */
export const ATALHOS_DE_CRIACAO: Array<{ modulo: string; rotulo: string; href: string; icone: LucideIcon }> = [
  { modulo: "crm", rotulo: "Lead", href: "/crm", icone: UserPlus },
  { modulo: "apresentacoes", rotulo: "Apresentação", href: "/apresentacoes", icone: Presentation },
  { modulo: "landing-pages", rotulo: "Landing page", href: "/landing-pages", icone: LayoutTemplate },
  { modulo: "whatsapp", rotulo: "Disparo", href: "/whatsapp?aba=disparos", icone: Send },
  { modulo: "financeiro", rotulo: "Recebimento", href: "/financeiro?tab=receitas", icone: HandCoins },
];

export const MODULOS = new Map(NAV_AREAS.flatMap(area => area.modules.map(m => [m.id, m] as const)));

export const EVENTO_NOVA_TAREFA = "genesy:nova-tarefa";

/** Abre a janela de nova tarefa do Início, de qualquer tela. */
export function pedirNovaTarefa(pathname: string, ir: (href: string) => void) {
  if (pathname === "/") window.dispatchEvent(new Event(EVENTO_NOVA_TAREFA));
  else ir("/?nova=tarefa");
}
