import type { SupabaseClient } from "@supabase/supabase-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

export interface AcaoRegistro {
  ownerId: string;
  actorUserId: string;
  tool: string;
  args: Record<string, unknown>;
  resumo: string;
  status: "feita" | "erro";
  resultado?: unknown;
  erro?: string;
}

/** Guarda no histórico tudo o que o Gideon gravou pelo chat. Falha aqui não derruba a ação. */
export async function registrarAcao(db: Db, a: AcaoRegistro) {
  const { error } = await db.from("gideon_acoes").insert({
    owner_id: a.ownerId,
    actor_user_id: a.actorUserId,
    tool: a.tool,
    args: a.args,
    resumo: a.resumo.slice(0, 300),
    status: a.status,
    resultado: a.resultado ?? null,
    erro: a.erro ?? null,
  });
  if (error) console.warn("[gideon] histórico de ações:", error.message);
}

/** Link para abrir exatamente o que a ação criou (a tarefa, a nota, a aba de despesas…). */
export function linkDaAcao(tool: string, resultado?: unknown, id?: string | null): string | null {
  const r = (resultado ?? {}) as { tarefa?: { id?: string; board_id?: string }; nota?: { id?: string } };
  const tarefa = id ?? r.tarefa?.id;
  const nota = id ?? r.nota?.id;
  // O Workspace troca sozinho para o quadro da tarefa ao abrir ?task= (o board ajuda quando já vem no resultado)
  if (tool === "criar_tarefa") return tarefa ? `/workspace/kanban?${r.tarefa?.board_id ? `board=${r.tarefa.board_id}&` : ""}task=${tarefa}` : "/workspace/kanban";
  if (tool === "criar_nota") return nota ? `/workspace/notas/${nota}` : "/workspace/notas";
  if (tool === "obra_adiantar_entrega") return "/ritmo?tela=torre";
  if (tool === "obra_pedir_pauta") return "/ritmo?tela=numeros";
  if (tool.startsWith("obra_")) return "/ritmo?tela=pautas";
  if (tool === "registrar_despesa") return "/financeiro?tab=despesas";
  if (tool === "pedir_agente") return `/agentes?agente=${(resultado as { agente?: string } | null)?.agente ?? "alfred"}`;
  if (tool === "registrar_receita" || tool === "marcar_receita_paga") return "/financeiro?tab=receitas";
  return null;
}
