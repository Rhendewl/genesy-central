import { NextRequest, NextResponse } from "next/server";
import { CONTATO_COLUNAS, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

/** Contatos da central, com consentimento e pedido de parar. */
export async function GET(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const filtro = req.nextUrl.searchParams.get("filtro") ?? "todos";
  const busca = (req.nextUrl.searchParams.get("busca") ?? "").trim().replace(/[%,()]/g, "").slice(0, 60);
  let q = db.from("wa_contatos").select(CONTATO_COLUNAS, { count: "exact" }).eq("owner_id", ownerId).order("updated_at", { ascending: false }).limit(200);
  if (filtro === "pararam") q = q.not("opt_out_at", "is", null);
  if (busca) q = q.or(`nome.ilike.%${busca}%,phone.ilike.%${busca.replace(/\D/g, "") || busca}%`);
  const [{ data, error, count }, pararam] = await Promise.all([q, db.from("wa_contatos").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).not("opt_out_at", "is", null)]);
  if (error) return erro(error.message);
  return NextResponse.json({ contatos: data ?? [], total: count ?? 0, pararam: pararam.count ?? 0 });
}
