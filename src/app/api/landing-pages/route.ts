import { NextRequest, NextResponse } from "next/server";
import { PAGINA_COLUNAS, PASTA_COLUNAS, erro, linhaParaPagina, linhaParaPasta, paginaParaPainel, requireLpAdmin } from "@/lib/lp/server";

export const dynamic = "force-dynamic";

/** Pastas (clientes) e páginas da conta, com visitas e leads de cada página. */
export async function GET() {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const [{ data: pastas, error }, { data: paginas }, { data: clientes }] = await Promise.all([
    db.from("lp_pastas").select(PASTA_COLUNAS).eq("owner_id", ownerId).order("nome"),
    db.from("lp_paginas").select(PAGINA_COLUNAS).eq("owner_id", ownerId).order("updated_at", { ascending: false }),
    db.from("agency_clients").select("id, name, status").eq("user_id", ownerId).order("name").limit(500),
  ]);
  if (error) return erro(error.message);
  const lista = (paginas ?? []).map(linhaParaPagina);
  const ids = lista.map((p) => p.id);
  const visitas = new Map<string, number>();
  const leads = new Map<string, number>();
  if (ids.length) {
    const [{ data: v }, { data: l }] = await Promise.all([
      db.from("lp_visitas_dia").select("pagina_id, visitas").in("pagina_id", ids).limit(50000),
      db.from("lp_leads").select("pagina_id").in("pagina_id", ids).limit(50000),
    ]);
    for (const r of v ?? []) visitas.set(r.pagina_id, (visitas.get(r.pagina_id) ?? 0) + (Number(r.visitas) || 0));
    for (const r of l ?? []) leads.set(r.pagina_id, (leads.get(r.pagina_id) ?? 0) + 1);
  }
  return NextResponse.json({
    pastas: (pastas ?? []).map(linhaParaPasta),
    paginas: lista.map((p) => ({ ...paginaParaPainel(p), visitas: visitas.get(p.id) ?? 0, leads: leads.get(p.id) ?? 0 })),
    capi_disponivel: Boolean(process.env.TOKEN_ENCRYPTION_KEY),
    clientes: (clientes ?? []).filter((c) => c.status !== "churned").map((c) => ({ id: String(c.id), nome: String(c.name ?? "") })),
  });
}

/** Cria a pasta de um cliente. */
export async function POST(req: NextRequest) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { nome?: string; agency_client_id?: string | null } | null;
  let nome = (body?.nome ?? "").trim().slice(0, 80);
  let clienteId: string | null = null;
  if (body?.agency_client_id) {
    const { data: cliente } = await db.from("agency_clients").select("id, name").eq("id", body.agency_client_id).eq("user_id", ownerId).maybeSingle();
    if (!cliente) return erro("Cliente não encontrado", 400);
    clienteId = String(cliente.id);
    nome = nome || String(cliente.name ?? "").trim().slice(0, 80);
  }
  if (!nome) return erro("Dê um nome à pasta", 400);
  const { data, error } = await db.from("lp_pastas").insert({ owner_id: ownerId, nome, agency_client_id: clienteId, marca: { cliente_nome: nome } }).select(PASTA_COLUNAS).single();
  if (error) return erro(error.message);
  return NextResponse.json({ pasta: linhaParaPasta(data) });
}
