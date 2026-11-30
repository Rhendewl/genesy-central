import { NextRequest, NextResponse } from "next/server";
import { aulaLiberada, getMembroSession } from "@/lib/membros/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await getMembroSession();
  if (!session) return NextResponse.json({ error: "Sessão expirada. Entre de novo." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { aula_id?: unknown; concluida?: unknown } | null;
  if (typeof body?.aula_id !== "string" || typeof body.concluida !== "boolean") {
    return NextResponse.json({ error: "Corpo inválido" }, { status: 400 });
  }

  const aula = await aulaLiberada(session, body.aula_id);
  if (!aula) return NextResponse.json({ error: "Aula não liberada" }, { status: 403 });

  // Administrador visualizando: não grava progresso.
  if (!session.aluno) return NextResponse.json({ ok: true, preview: true });

  const { error } = body.concluida
    ? await session.db
        .from("membros_progresso")
        .upsert({ aluno_id: session.aluno.id, aula_id: aula.id, curso_id: aula.curso_id }, { onConflict: "aluno_id,aula_id", ignoreDuplicates: true })
    : await session.db.from("membros_progresso").delete().eq("aluno_id", session.aluno.id).eq("aula_id", aula.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
