import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * A mensalidade fica fora do que o banco entrega em agency_clients: `select("*")` nessa tabela é
 * recusado para quem está logado. Peça as colunas de CLIENTE_CAMPOS e, onde o valor importa, some
 * lerMensalidades(), que só responde a administradores e a quem tem Clientes ou Financeiro.
 */
export const CLIENTE_CAMPOS = "id,user_id,name,company_type,status,contract_start,contract_end,payment_day,contact_name,contact_email,contact_phone,notes,created_at,updated_at";

type Banco = Pick<SupabaseClient, "rpc" | "from">;

export async function lerMensalidades(db: Banco): Promise<Map<string, number>> {
  const { data, error } = await db.rpc("mensalidades_dos_clientes");
  let linhas = data as { client_id: string; monthly_fee: number }[] | null;
  if (error) {
    // Banco ainda sem a função (migração 20261227): lê direto da tabela, como antes.
    if (error.code !== "PGRST202") throw new Error(error.message);
    const antes = await db.from("agency_clients").select("id,monthly_fee");
    if (antes.error) throw new Error(antes.error.message);
    linhas = (antes.data ?? []).map(c => ({ client_id: c.id as string, monthly_fee: c.monthly_fee as number }));
  }
  return new Map((linhas ?? []).map(l => [l.client_id, Number(l.monthly_fee) || 0]));
}

export function comMensalidade<T extends { id: string }>(clientes: T[], valores: Map<string, number>): (T & { monthly_fee: number })[] {
  return clientes.map(c => ({ ...c, monthly_fee: valores.get(c.id) ?? 0 }));
}
