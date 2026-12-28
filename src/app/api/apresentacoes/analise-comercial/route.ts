import { NextRequest, NextResponse } from "next/server";
import { lerPerguntas, type AcCliente, type AcColeta } from "@/lib/apresentacoes/analise-comercial";
import { erro, requireApresentacoesAdmin } from "@/lib/apresentacoes/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Análise Comercial para o alinhamento comercial.
 * Sem client_id: clientes da conta que têm coletas (com quantas respostas).
 * Com client_id: as coletas mais recentes do cliente, com perguntas e respostas.
 */
export async function GET(req: NextRequest) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const clientId = req.nextUrl.searchParams.get("client_id");

  if (!clientId) {
    const { data: coletas, error } = await db
      .from("commercial_collections")
      .select("id, client_id, period_end, status")
      .eq("user_id", ownerId)
      .neq("status", "archived")
      .order("period_end", { ascending: false })
      .limit(500);
    if (error) return erro(error.message);
    const ids = (coletas ?? []).map((c) => c.id as string);
    const { data: resp } = ids.length
      ? await db.from("commercial_responses").select("collection_id").in("collection_id", ids).limit(20000)
      : { data: [] as { collection_id: string }[] };
    const porColeta = new Map<string, number>();
    (resp ?? []).forEach((r) => porColeta.set(r.collection_id as string, (porColeta.get(r.collection_id as string) ?? 0) + 1));
    const clienteIds = Array.from(new Set((coletas ?? []).map((c) => c.client_id as string)));
    const { data: clientes } = clienteIds.length
      ? await db.from("agency_clients").select("id, name, company_type").in("id", clienteIds)
      : { data: [] as { id: string; name: string; company_type: string }[] };
    const lista: AcCliente[] = (clientes ?? []).map((c) => {
      const minhas = (coletas ?? []).filter((x) => x.client_id === c.id);
      return {
        id: c.id as string,
        nome: String(c.name ?? "Cliente"),
        tipo: String(c.company_type ?? ""),
        coletas: minhas.length,
        respostas: minhas.reduce((s, x) => s + (porColeta.get(x.id as string) ?? 0), 0),
        ultima: (minhas[0]?.period_end as string | undefined) ?? null,
      };
    });
    lista.sort((a, b) => (b.ultima ?? "").localeCompare(a.ultima ?? "") || a.nome.localeCompare(b.nome));
    return NextResponse.json({ clientes: lista });
  }

  if (!UUID.test(clientId)) return erro("Cliente não encontrado", 404);
  const { data: cliente } = await db.from("agency_clients").select("id, name, company_type").eq("user_id", ownerId).eq("id", clientId).maybeSingle();
  if (!cliente) return erro("Cliente não encontrado", 404);
  const { data: coletas, error } = await db
    .from("commercial_collections")
    .select("id, name, period_start, period_end, status, template_id, meta_snapshot")
    .eq("user_id", ownerId)
    .eq("client_id", clientId)
    .neq("status", "archived")
    .order("period_end", { ascending: false })
    .limit(12);
  if (error) return erro(error.message);
  const ids = (coletas ?? []).map((c) => c.id as string);
  const [{ data: resp }, templates] = await Promise.all([
    ids.length
      ? db.from("commercial_responses").select("collection_id, broker_id, answers, completed_at").in("collection_id", ids).limit(5000)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    (async () => {
      // Coletas antigas sem as perguntas no snapshot: perguntas do modelo de coleta.
      const faltando = Array.from(
        new Set((coletas ?? []).filter((c) => !lerPerguntas((c.meta_snapshot as Record<string, unknown> | null)?.questions).length && c.template_id).map((c) => c.template_id as string)),
      );
      if (!faltando.length) return new Map<string, unknown>();
      const { data } = await db.from("commercial_templates").select("id, questions").in("id", faltando);
      return new Map((data ?? []).map((t) => [t.id as string, t.questions]));
    })(),
  ]);

  const lista: AcColeta[] = (coletas ?? []).map((c) => {
    const snap = (c.meta_snapshot ?? {}) as Record<string, unknown>;
    const perguntas = lerPerguntas(snap.questions).length ? lerPerguntas(snap.questions) : lerPerguntas(templates.get(c.template_id as string));
    return {
      id: c.id as string,
      nome: String(c.name ?? "Coleta"),
      inicio: String(c.period_start ?? ""),
      fim: String(c.period_end ?? ""),
      status: String(c.status ?? ""),
      perguntas,
      respostas: (resp ?? [])
        .filter((r) => r.collection_id === c.id)
        .map((r) => ({
          corretor: String(r.broker_id),
          respostas: (r.answers && typeof r.answers === "object" ? r.answers : {}) as Record<string, unknown>,
          em: String(r.completed_at ?? ""),
        })),
    };
  });
  return NextResponse.json({ cliente: { id: cliente.id, nome: cliente.name, tipo: cliente.company_type }, coletas: lista });
}
