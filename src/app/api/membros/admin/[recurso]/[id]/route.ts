import { NextRequest, NextResponse } from "next/server";
import { BUCKET_MATERIAIS, requireMembrosAdmin, type AdminDb } from "@/lib/membros/server";
import { isMembroRecurso, RECURSO_TABELA, sanitizeRecurso, type MembroRecurso } from "@/lib/membros/admin-resources";

export const dynamic = "force-dynamic";

type Params = { params: { recurso: string; id: string } };

export async function PATCH(req: NextRequest, { params }: Params) {
  const { recurso, id } = params;
  if (!isMembroRecurso(recurso)) return NextResponse.json({ error: "Recurso inválido" }, { status: 404 });

  const auth = await requireMembrosAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido" }, { status: 400 });

  const sanitized = sanitizeRecurso(recurso, body, { parcial: true });
  if (!sanitized.ok) return NextResponse.json({ error: sanitized.error }, { status: 400 });
  // Tipo e arquivo de um material não mudam depois de criado.
  if (recurso === "materiais") {
    delete sanitized.values.tipo;
    delete sanitized.values.storage_path;
  }
  if (Object.keys(sanitized.values).length === 0) {
    return NextResponse.json({ error: "Nada para atualizar" }, { status: 400 });
  }

  const { data, error } = await db
    .from(RECURSO_TABELA[recurso])
    .update(sanitized.values)
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select("*")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Item não encontrado" }, { status: 404 });
  return NextResponse.json({ item: data });
}

/** Caminhos de arquivos que somem junto com o item (o banco apaga em cascata, o Storage não). */
async function arquivosDoItem(db: AdminDb, ownerId: string, recurso: MembroRecurso, id: string): Promise<string[]> {
  let aulaIds: string[] = [];
  if (recurso === "materiais") {
    const { data } = await db.from("membros_materiais").select("storage_path").eq("id", id).eq("owner_id", ownerId);
    return (data ?? []).map((row) => row.storage_path as string | null).filter((path): path is string => !!path);
  }
  if (recurso === "aulas") aulaIds = [id];
  if (recurso === "modulos" || recurso === "cursos") {
    const { data } = await db
      .from("membros_aulas")
      .select("id")
      .eq("owner_id", ownerId)
      .eq(recurso === "modulos" ? "modulo_id" : "curso_id", id);
    aulaIds = (data ?? []).map((row) => row.id as string);
  }
  if (!aulaIds.length) return [];
  const { data } = await db
    .from("membros_materiais")
    .select("storage_path")
    .eq("owner_id", ownerId)
    .in("aula_id", aulaIds);
  return (data ?? []).map((row) => row.storage_path as string | null).filter((path): path is string => !!path);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { recurso, id } = params;
  if (!isMembroRecurso(recurso)) return NextResponse.json({ error: "Recurso inválido" }, { status: 404 });

  const auth = await requireMembrosAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;

  const arquivos = await arquivosDoItem(db, ownerId, recurso, id);
  const { data, error } = await db
    .from(RECURSO_TABELA[recurso])
    .delete()
    .eq("id", id)
    .eq("owner_id", ownerId)
    .select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: "Item não encontrado" }, { status: 404 });

  if (arquivos.length) {
    await db.storage.from(BUCKET_MATERIAIS).remove(arquivos).catch(() => undefined);
  }
  return NextResponse.json({ ok: true });
}
