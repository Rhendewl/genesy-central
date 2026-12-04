import { NextRequest, NextResponse } from "next/server";
import { CONTATO_COLUNAS, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

/** Contatos com conversa, do mais recente ao mais antigo. */
export async function GET(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const filtro = req.nextUrl.searchParams.get("filtro") ?? "aguardando";
  const busca = (req.nextUrl.searchParams.get("busca") ?? "").trim().replace(/[%,()]/g, "").slice(0, 60);
  let q = db.from("wa_contatos").select(CONTATO_COLUNAS).eq("owner_id", ownerId).not("ultima_em", "is", null).order("ultima_em", { ascending: false }).limit(100);
  // Com a IA ligada, a conversa que está com ela não "aguarda você".
  const { data: ia } = await db.from("wa_ia_config").select("ativa").eq("owner_id", ownerId).maybeSingle();
  const iaLigada = ia?.ativa === true;
  if (filtro === "aguardando") {
    q = q.gt("nao_lidas", 0);
    if (iaLigada) q = q.or("ia_estado.is.null,ia_estado.eq.transferida,assumido_por.not.is.null");
  }
  if (filtro === "qualificados") q = q.eq("ia_estado", "transferida").is("assumido_por", null);
  if (filtro === "automatico") {
    q = q.is("assumido_por", null);
    q = iaLigada ? q.or("nao_lidas.eq.0,ia_estado.in.(ativa,nutricao)") : q.eq("nao_lidas", 0);
  }
  if (busca) q = q.or(`nome.ilike.%${busca}%,phone.ilike.%${busca.replace(/\D/g, "") || busca}%`);
  const { data, error } = await q;
  if (error) return erro(error.message);
  return NextResponse.json({ contatos: data ?? [] });
}
