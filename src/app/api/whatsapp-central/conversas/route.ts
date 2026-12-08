import { NextRequest, NextResponse } from "next/server";
import { CONTATO_COLUNAS, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

/** O pedaço do construtor de consultas que os filtros usam (evita o tipo recursivo do cliente). */
interface Filtravel {
  gt(coluna: string, valor: number): Filtravel;
  eq(coluna: string, valor: unknown): Filtravel;
  is(coluna: string, valor: null): Filtravel;
  or(filtros: string): Filtravel;
}

/** Contatos com conversa, do mais recente ao mais antigo. */
export async function GET(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const filtro = req.nextUrl.searchParams.get("filtro") ?? "todas";
  const busca = (req.nextUrl.searchParams.get("busca") ?? "").trim().replace(/[%,()]/g, "").slice(0, 60);
  // Com a IA ligada, a conversa que está com ela não "aguarda você".
  const { data: ia } = await db.from("wa_ia_config").select("ativa").eq("owner_id", ownerId).maybeSingle();
  const iaLigada = ia?.ativa === true;
  const aplicar = <T,>(consulta: T, qual: string): T => {
    let c = consulta as unknown as Filtravel;
    if (qual === "aguardando") {
      c = c.gt("nao_lidas", 0);
      if (iaLigada) c = c.or("ia_estado.is.null,ia_estado.eq.transferida,assumido_por.not.is.null");
    }
    if (qual === "qualificados") c = c.eq("ia_estado", "transferida").is("assumido_por", null);
    if (qual === "automatico") {
      c = c.is("assumido_por", null);
      c = iaLigada ? c.or("nao_lidas.eq.0,ia_estado.in.(ativa,nutricao)") : c.eq("nao_lidas", 0);
    }
    return c as unknown as T;
  };
  const contar = async (qual: string) => {
    const { count } = await aplicar(db.from("wa_contatos").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).not("ultima_em", "is", null), qual);
    return count ?? 0;
  };
  let q = aplicar(db.from("wa_contatos").select(CONTATO_COLUNAS).eq("owner_id", ownerId).not("ultima_em", "is", null), filtro).order("ultima_em", { ascending: false }).limit(200);
  if (busca) q = q.or(`nome.ilike.%${busca}%,phone.ilike.%${busca.replace(/\D/g, "") || busca}%`);
  const [{ data, error }, todas, aguardando, qualificados, automatico] = await Promise.all([q, contar("todas"), contar("aguardando"), contar("qualificados"), contar("automatico")]);
  if (error) return erro(error.message);
  // As contagens ignoram a busca: são o aviso de cada aba, não o resultado filtrado.
  return NextResponse.json({ contatos: data ?? [], contagens: { todas, aguardando, qualificados, automatico } });
}
