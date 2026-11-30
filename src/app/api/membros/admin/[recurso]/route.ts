import { NextRequest, NextResponse } from "next/server";
import { requireMembrosAdmin } from "@/lib/membros/server";
import { isMembroRecurso, RECURSO_PAI, RECURSO_TABELA, sanitizeRecurso } from "@/lib/membros/admin-resources";

export const dynamic = "force-dynamic";

type Params = { params: { recurso: string } };

export async function POST(req: NextRequest, { params }: Params) {
  const { recurso } = params;
  if (!isMembroRecurso(recurso)) return NextResponse.json({ error: "Recurso inválido" }, { status: 404 });

  const auth = await requireMembrosAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido" }, { status: 400 });

  const sanitized = sanitizeRecurso(recurso, body, { parcial: false });
  if (!sanitized.ok) return NextResponse.json({ error: sanitized.error }, { status: 400 });
  const values: Record<string, unknown> = { ...sanitized.values, owner_id: ownerId };
  if (typeof values.storage_path === "string" && !values.storage_path.startsWith(`${ownerId}/`)) {
    return NextResponse.json({ error: "Arquivo inválido" }, { status: 400 });
  }

  // Confere o pai (formação, módulo ou aula) e herda os vínculos.
  const pai = RECURSO_PAI[recurso];
  let filtroOrdem: { campo: string; valor: string } | null = null;
  if (pai) {
    const paiId = body[pai.campo];
    if (typeof paiId !== "string") return NextResponse.json({ error: "Informe onde criar" }, { status: 400 });
    const { data: parent } = await db
      .from(pai.tabela)
      .select(recurso === "aulas" ? "id, owner_id, curso_id" : "id, owner_id")
      .eq("id", paiId)
      .maybeSingle();
    const parentRow = parent as { id: string; owner_id: string; curso_id?: string } | null;
    if (!parentRow || parentRow.owner_id !== ownerId) return NextResponse.json({ error: "Item não encontrado" }, { status: 404 });
    values[pai.campo] = paiId;
    if (recurso === "aulas") values.curso_id = parentRow.curso_id;
    filtroOrdem = { campo: pai.campo, valor: paiId };
  }

  // Novo item entra no fim da lista.
  let ordemQuery = db.from(RECURSO_TABELA[recurso]).select("ordem").eq("owner_id", ownerId).order("ordem", { ascending: false }).limit(1);
  if (filtroOrdem) ordemQuery = ordemQuery.eq(filtroOrdem.campo, filtroOrdem.valor);
  const { data: ultimo } = await ordemQuery;
  values.ordem = ((ultimo?.[0]?.ordem as number | undefined) ?? -1) + 1;

  const { data, error } = await db.from(RECURSO_TABELA[recurso]).insert(values).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ item: data });
}
