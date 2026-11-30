import { NextResponse } from "next/server";
import { loadMembroConfig, requireMembrosAdmin } from "@/lib/membros/server";
import { buildCatalogTree } from "@/lib/membros/progress";

export const dynamic = "force-dynamic";

/** Árvore completa (inclui rascunhos) para o painel de administração. */
export async function GET() {
  const auth = await requireMembrosAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;

  const [cursos, modulos, aulas, materiais, alunos, matriculas, config] = await Promise.all([
    db.from("membros_cursos").select("*").eq("owner_id", ownerId),
    db.from("membros_modulos").select("*").eq("owner_id", ownerId),
    db.from("membros_aulas").select("*").eq("owner_id", ownerId),
    db.from("membros_materiais").select("*").eq("owner_id", ownerId),
    db.from("membros_alunos").select("id", { count: "exact", head: true }).eq("owner_id", ownerId),
    db.from("membros_matriculas").select("curso_id, membros_alunos!inner(owner_id)").eq("membros_alunos.owner_id", ownerId),
    loadMembroConfig(db, ownerId),
  ]);

  const error = cursos.error ?? modulos.error ?? aulas.error ?? materiais.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const alunosPorCurso: Record<string, number> = {};
  for (const row of matriculas.data ?? []) {
    const cursoId = row.curso_id as string;
    alunosPorCurso[cursoId] = (alunosPorCurso[cursoId] ?? 0) + 1;
  }

  return NextResponse.json({
    cursos: buildCatalogTree(cursos.data ?? [], modulos.data ?? [], aulas.data ?? [], materiais.data ?? []),
    totalAlunos: alunos.count ?? 0,
    alunosPorCurso,
    config,
  });
}
