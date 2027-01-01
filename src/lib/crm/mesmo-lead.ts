// Achar o mesmo lead por e-mail (sem diferenciar maiúsculas) ou pelos últimos dígitos do telefone.
import type { SupabaseClient } from "@supabase/supabase-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

const escapaLike = (v: string) => v.replace(/[\\%_]/g, (c) => `\\${c}`);
/** Últimos 8 dígitos do telefone: casam "+351 939 720 720", "351939720720" e "939720720". */
export const finalDoTelefone = (tel: string | null | undefined) => { const d = (tel ?? "").replace(/\D/g, ""); return d.length >= 8 ? d.slice(-8) : null; };

/** Lead do dono com o mesmo e-mail ou telefone, do mais recente para o mais antigo. */
export async function acharMesmoLead(db: Db, ownerId: string, email: string | null | undefined, telefone: string | null | undefined, opcoes: { desde?: string; ids?: string[] } = {}): Promise<string | null> {
  const filtros: string[] = [];
  const e = email?.trim();
  if (e) filtros.push(`email.ilike.${escapaLike(e)}`);
  const fim = finalDoTelefone(telefone);
  if (fim) filtros.push(`contact.ilike.*${fim}`);
  if (!filtros.length) return null;
  let q = db.from("leads").select("id").eq("user_id", ownerId).or(filtros.join(",")).order("created_at", { ascending: false }).limit(1);
  if (opcoes.desde) q = q.gte("created_at", opcoes.desde);
  if (opcoes.ids) q = q.in("id", opcoes.ids);
  const { data, error } = await q;
  if (error) { console.error("[crm] acharMesmoLead", error.message); return null; }
  return (data?.[0]?.id as string | undefined) ?? null;
}
