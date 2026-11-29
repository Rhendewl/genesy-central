// ─────────────────────────────────────────────────────────────────────────────
// Ferramentas do chat do Gideon
//
// Três tipos:
//   leitura   → roda na hora e devolve dados para a IA
//   direta    → grava na hora (tarefa, nota): interno e fácil de desfazer
//   confirmar → vira um cartão para a pessoa confirmar (lançamentos financeiros)
// As ferramentas da plataforma vêm do conector da Genesy (src/lib/mcp), as
// mesmas que os agentes do Telegram usam.
// ─────────────────────────────────────────────────────────────────────────────

import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { FERRAMENTAS_GENESY } from "@/lib/mcp/ferramentas";
import { FERRAMENTAS_FINANCEIRO } from "@/lib/mcp/financeiro";
import { FERRAMENTAS_LEITURA } from "@/lib/mcp/leitura";
import type { McpFerramenta } from "@/lib/mcp/protocol";
import { etiquetaGideon } from "../tarefas";
import { NOME_AGENTE, enviarParaAgente, lerAgente, lerTextoMensagem } from "@/lib/agentes/mensagens";

export type TipoFerramenta = "leitura" | "direta" | "confirmar";

export interface FerramentaChat {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  tipo: TipoFerramenta;
  run: (args: Record<string, unknown>, ctx: { ownerId: string; actorUserId?: string }) => Promise<unknown>;
  /** Frase curta do que a ação faz, para o cartão e o histórico. */
  resumo?: (args: Record<string, unknown>) => string;
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBr = (iso?: unknown) => typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("/") : "hoje";

function mcp(name: string): McpFerramenta {
  const f = [...FERRAMENTAS_GENESY, ...FERRAMENTAS_FINANCEIRO, ...FERRAMENTAS_LEITURA].find(x => x.name === name);
  if (!f) throw new Error(`Ferramenta ${name} não encontrada`);
  return f;
}

function deMcp(name: string, tipo: TipoFerramenta, resumo?: FerramentaChat["resumo"]): FerramentaChat {
  const f = mcp(name);
  return { name: f.name, description: f.description, input_schema: f.inputSchema, tipo, run: (args, ctx) => f.handler(args, ctx), resumo };
}

// ─── Escrita ─────────────────────────────────────────────────────────────────

function docDeTexto(texto: string) {
  const blocos = texto.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
  return {
    type: "doc",
    content: blocos.map(b => {
      const linhas = b.split("\n");
      if (linhas.every(l => /^[-•]\s+/.test(l))) {
        return { type: "bulletList", content: linhas.map(l => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: l.replace(/^[-•]\s+/, "") }] }] })) };
      }
      return { type: "paragraph", content: [{ type: "text", text: linhas.join(" ") }] };
    }),
  };
}

const criarNota: FerramentaChat = {
  name: "criar_nota",
  description: "Cria uma nota no Workspace (ex.: resumo de um diagnóstico para reunião). Texto simples: parágrafos separados por linha em branco, listas com '- '.",
  input_schema: {
    type: "object",
    properties: { titulo: { type: "string" }, texto: { type: "string" } },
    required: ["titulo", "texto"],
    additionalProperties: false,
  },
  tipo: "direta",
  resumo: (a) => `Nota "${String(a.titulo ?? "").slice(0, 80)}"`,
  async run(args, ctx) {
    const titulo = String(args.titulo ?? "").trim().slice(0, 160);
    const texto = String(args.texto ?? "").trim().slice(0, 20000);
    if (!titulo || !texto) throw new Error("Informe título e texto da nota.");
    const db = createAdminSupabaseClient();
    const tag = await etiquetaGideon(db, ctx.ownerId);
    const { data, error } = await db.from("workspace_notes")
      .insert({ user_id: ctx.ownerId, created_by: ctx.ownerId, title: titulo, content: docDeTexto(texto), tags: tag ? [tag] : [] })
      .select("id,title").single();
    if (error) throw new Error(error.message);
    return { nota: data };
  },
};

const pedirAgente: FerramentaChat = {
  name: "pedir_agente",
  description: "Pede algo ao Alfred (tráfego e criativos: mudar verba, pausar ou subir anúncio, novo criativo) ou ao Bruce (conteúdo e copy). Vira um cartão: a pessoa confirma e o pedido vai para o agente, que responde no módulo Agentes. Escreva o pedido completo e específico, com conta, campanha, valores e o motivo.",
  input_schema: {
    type: "object",
    properties: {
      agente: { type: "string", enum: ["alfred", "bruce"] },
      pedido: { type: "string", description: "O pedido completo, como você mandaria para o agente." },
    },
    required: ["agente", "pedido"],
    additionalProperties: false,
  },
  tipo: "confirmar",
  resumo: (a) => `Pedir ao ${NOME_AGENTE[lerAgente(a.agente) ?? "alfred"]}: ${String(a.pedido ?? "").slice(0, 220)}`,
  async run(args, ctx) {
    const agente = lerAgente(args.agente);
    const pedido = lerTextoMensagem(args.pedido);
    if (!agente || !pedido) throw new Error("Pedido inválido: informe o agente e o pedido.");
    const db = createAdminSupabaseClient();
    let nome: string | null = null;
    if (ctx.actorUserId) {
      const { data } = await db.from("user_profiles").select("full_name").eq("auth_user_id", ctx.actorUserId).limit(1).maybeSingle();
      nome = ((data?.full_name as string | undefined) ?? "").split(" ")[0] || null;
    }
    const msg = await enviarParaAgente(db, { ownerId: ctx.ownerId, agente, texto: pedido, origem: "gideon", autorUserId: ctx.actorUserId ?? null, autorNome: nome });
    return { mensagem: msg, agente };
  },
};

export const FERRAMENTAS_CHAT: FerramentaChat[] = [
  ...FERRAMENTAS_LEITURA.map(f => deMcp(f.name, "leitura")),
  deMcp("listar_clientes", "leitura"),
  deMcp("ver_cliente", "leitura"),
  deMcp("listar_tarefas", "leitura"),
  deMcp("listar_financeiro", "leitura"),
  deMcp("criar_tarefa", "direta", (a) => `Tarefa "${String(a.titulo ?? "").slice(0, 80)}"${a.prazo ? ` · prazo ${dataBr(a.prazo)}` : ""}`),
  criarNota,
  deMcp("registrar_receita", "confirmar", (a) => `Entrada de ${brl(Number(a.valor ?? 0))} · ${String(a.descricao ?? "")} · ${dataBr(a.data)}${a.status && a.status !== "pago" ? ` · ${a.status}` : ""}`),
  deMcp("registrar_despesa", "confirmar", (a) => `Saída de ${brl(Number(a.valor ?? 0))} · ${String(a.descricao ?? "")}${a.categoria ? ` · ${a.categoria}` : ""} · ${dataBr(a.data)}`),
  pedirAgente,
  deMcp("marcar_receita_paga", "confirmar", (a) => `Marcar como paga a receita ${String(a.receita_id ?? a.id ?? "").slice(0, 8)}${a.data_pagamento ? ` em ${dataBr(a.data_pagamento)}` : ""}`),
];

export function ferramentaPorNome(name: string) {
  return FERRAMENTAS_CHAT.find(f => f.name === name);
}
