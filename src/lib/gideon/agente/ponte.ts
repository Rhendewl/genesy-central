// ─────────────────────────────────────────────────────────────────────────────
// Gideon como agente: a ponte entre o chat da plataforma e a sessão "gideon"
// (Claude Code no servidor dos agentes, com o plano Max — sem chave de API).
//
//   chat → gideon_pedidos (pendente) → servidor dos agentes pega (claim)
//        → sessão gideon responde → /api/gideon/agente/responder → chat
//
// Lançamentos financeiros nunca são feitos pela sessão: ela devolve
// "propostas" e a pessoa confirma no cartão, como antes.
// ─────────────────────────────────────────────────────────────────────────────

import type { NextRequest } from "next/server";
import { secretMatches } from "@/lib/esteira/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "agente" (padrão): responde pela sessão no servidor. "api": usa a chave da Anthropic. */
export function modoGideon(): "agente" | "api" {
  return process.env.GIDEON_MODO === "api" && process.env.ANTHROPIC_API_KEY ? "api" : "agente";
}

export type AuthAgente = { ok: true; ownerId: string } | { ok: false; status: 401 | 503; error: string };

/** O servidor dos agentes usa o mesmo segredo da Esteira (ou GIDEON_AGENT_SECRET, se existir). */
export function autenticarAgenteGideon(req: NextRequest): AuthAgente {
  const segredo = process.env.GIDEON_AGENT_SECRET || process.env.ESTEIRA_AGENT_SECRET;
  const ownerId = process.env.ESTEIRA_OWNER_ID || process.env.GENESY_MCP_OWNER_ID;
  if (!segredo || segredo.length < 32 || !ownerId || !UUID.test(ownerId)) {
    return { ok: false, status: 503, error: "Ponte do Gideon não configurada (ESTEIRA_AGENT_SECRET / ESTEIRA_OWNER_ID)." };
  }
  const recebido = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!secretMatches(recebido, segredo)) return { ok: false, status: 401, error: "Não autorizado" };
  return { ok: true, ownerId };
}

/** Ferramentas que no Gideon nunca rodam direto: viram cartão de confirmação. */
export const SO_COM_CONFIRMACAO = new Set(["registrar_receita", "registrar_despesa", "marcar_receita_paga", "pedir_agente", "obra_marcar_pauta", "obra_mudar_horario", "obra_pedir_pauta", "obra_adiantar_entrega"]);

export interface PropostaAgente { tool: string; args: Record<string, unknown> }
export interface AcaoAgente { tool: string; resumo: string; id?: string }
export interface RespostaAgente { texto: string; propostas: PropostaAgente[]; acoes: AcaoAgente[] }

/** Valida o que a sessão devolveu. Devolve erro legível para ela corrigir. */
export function lerRespostaAgente(body: unknown): { ok: true; value: RespostaAgente } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Corpo inválido." };
  const b = body as Record<string, unknown>;
  const texto = typeof b.texto === "string" ? b.texto.trim() : "";
  if (!texto) return { ok: false, error: 'Informe "texto" com a resposta.' };
  if (texto.length > 8000) return { ok: false, error: '"texto" passa de 8000 caracteres: resuma.' };

  const propostas: PropostaAgente[] = [];
  if (b.propostas !== undefined) {
    if (!Array.isArray(b.propostas)) return { ok: false, error: '"propostas" precisa ser uma lista.' };
    for (const p of b.propostas.slice(0, 5)) {
      const tool = (p as { tool?: unknown })?.tool;
      const args = (p as { args?: unknown })?.args;
      if (typeof tool !== "string" || !SO_COM_CONFIRMACAO.has(tool)) return { ok: false, error: `Proposta inválida: "tool" precisa ser um de ${Array.from(SO_COM_CONFIRMACAO).join(", ")}.` };
      if (!args || typeof args !== "object" || Array.isArray(args)) return { ok: false, error: `Proposta de ${tool} sem "args".` };
      propostas.push({ tool, args: args as Record<string, unknown> });
    }
  }

  const acoes: AcaoAgente[] = [];
  if (b.acoes !== undefined) {
    if (!Array.isArray(b.acoes)) return { ok: false, error: '"acoes" precisa ser uma lista.' };
    for (const a of b.acoes.slice(0, 10)) {
      const tool = (a as { tool?: unknown })?.tool;
      const resumo = (a as { resumo?: unknown })?.resumo;
      if (typeof tool !== "string" || typeof resumo !== "string" || !resumo.trim()) return { ok: false, error: 'Cada item de "acoes" precisa de "tool" e "resumo".' };
      const id = (a as { id?: unknown })?.id;
      acoes.push({ tool: tool.slice(0, 60), resumo: resumo.trim().slice(0, 300), ...(typeof id === "string" && UUID.test(id) ? { id } : {}) });
    }
  }
  return { ok: true, value: { texto, propostas, acoes } };
}

export interface Turno { role: "user" | "assistant"; content: string }

/** Últimas mensagens da conversa, para a sessão ter o contexto (o chat não guarda histórico entre sessões). */
export function historicoCurto(turnos: Turno[], max = 10): Turno[] {
  return turnos.slice(-max).map(t => ({ role: t.role, content: t.content.slice(0, 1500) }));
}

// ── Leitura de tela ("Ler dados") ────────────────────────────────────────────

export type ContextoLeituraServidor =
  | { tela: "site"; site: string; nome: string; dias: number }
  | { tela: "trafego"; conta: string; campanha?: string; nome: string; dias: number }
  | { tela: "crm"; pipelines: string[]; nome: string; dias: number }
  | { tela: "obra"; nome: string; dias: number };

/** Chave da leitura guardada no dia. A Obra Digital é de cada pessoa: a chave leva quem pediu. */
export function chaveLeitura(c: ContextoLeituraServidor, dia: string, pessoa: string): string {
  if (c.tela === "obra") return `obra:${pessoa}:${c.dias}:${dia}`;
  const alvo = c.tela === "site" ? c.site : c.tela === "crm" ? ([...c.pipelines].sort().join(",") || "todas") : `${c.conta}:${c.campanha ?? "-"}`;
  return `${c.tela}:${alvo}:${c.dias}:${dia}`;
}

/** Valida o contexto que a tela mandou. */
export function lerContextoLeitura(v: unknown): ContextoLeituraServidor | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  const nome = typeof c.nome === "string" ? c.nome.trim().slice(0, 120) : "";
  const dias = Number(c.dias);
  if (!nome || !Number.isInteger(dias) || dias < 1 || dias > 90) return null;
  if (c.tela === "site" && typeof c.site === "string" && /^[a-z0-9-]{1,80}$/.test(c.site)) return { tela: "site", site: c.site, nome, dias };
  if (c.tela === "trafego" && typeof c.conta === "string" && UUID.test(c.conta)) {
    const campanha = typeof c.campanha === "string" && UUID.test(c.campanha) ? c.campanha : undefined;
    return { tela: "trafego", conta: c.conta, ...(campanha ? { campanha } : {}), nome, dias };
  }
  if (c.tela === "crm" && Array.isArray(c.pipelines)) {
    const pipelines = (c.pipelines as unknown[]).filter((p): p is string => typeof p === "string" && UUID.test(p)).slice(0, 20);
    return { tela: "crm", pipelines, nome, dias };
  }
  if (c.tela === "obra") return { tela: "obra", nome, dias };
  return null;
}

/** A pergunta que vai para o Gideon (e aparece no chat) quando a pessoa clica em "Ler dados". */
export function perguntaDaLeitura(c: ContextoLeituraServidor): string {
  const periodo = `últimos ${c.dias} dias`;
  if (c.tela === "obra") {
    return `Ler dados da Obra Digital, o conteúdo do Instagram (${periodo}), e ajudar a decidir o que fazer. O pacote já está pronto em contexto.pacote deste pedido; se não estiver, use ler_obra com dias=${c.dias}. Responda no formato_resposta do pacote e mande as ações em "propostas".`;
  }
  if (c.tela === "crm") {
    return `Ler dados comerciais do CRM "${c.nome}" (${periodo}). Use ler_crm${c.pipelines.length ? ` com pipelines=${JSON.stringify(c.pipelines)}` : " (todas as pipelines ativas)"} e dias=${c.dias} e responda no formato da leitura.`;
  }
  return c.tela === "site"
    ? `Ler dados do site "${c.nome}" (${periodo}). Use ler_site com site="${c.site}" e dias=${c.dias} e responda no formato da leitura.`
    : `Ler dados do tráfego de "${c.nome}" (${periodo}). Use ler_trafego com conta="${c.conta}"${c.campanha ? ` e campanha="${c.campanha}"` : ""} e dias=${c.dias} e responda no formato da leitura.`;
}
