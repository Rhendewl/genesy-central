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

/** Link para abrir o que a ação criou. */
export function linkDaAcao(tool: string): string | null {
  if (tool === "criar_tarefa") return "/workspace";
  if (tool === "criar_nota") return "/workspace";
  if (tool.startsWith("registrar_") || tool === "marcar_receita_paga") return "/financeiro";
  return null;
}
