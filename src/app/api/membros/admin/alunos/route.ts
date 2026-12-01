import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireMembrosAdmin, syncMatriculas } from "@/lib/membros/server";
import { gerarSenhaProvisoria } from "@/lib/membros/admin-resources";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  const auth = await requireMembrosAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;

  const { data: alunos, error } = await db
    .from("membros_alunos")
    .select("id, nome, email, ativo, senha_alterada_em, ultimo_acesso_em, created_at")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const ids = (alunos ?? []).map((aluno) => aluno.id);
  const [matriculas, progresso] = ids.length
    ? await Promise.all([
        db.from("membros_matriculas").select("aluno_id, curso_id").in("aluno_id", ids),
        db.from("membros_progresso").select("aluno_id, curso_id").in("aluno_id", ids),
      ])
    : [{ data: [] }, { data: [] }];

  const cursosPorAluno = new Map<string, string[]>();
  for (const row of matriculas.data ?? []) {
    const list = cursosPorAluno.get(row.aluno_id as string) ?? [];
    list.push(row.curso_id as string);
    cursosPorAluno.set(row.aluno_id as string, list);
  }
  const aulasPorAluno = new Map<string, number>();
  const porCurso = new Map<string, Record<string, number>>();
  for (const row of (progresso.data ?? []) as { aluno_id: string; curso_id?: string }[]) {
    aulasPorAluno.set(row.aluno_id, (aulasPorAluno.get(row.aluno_id) ?? 0) + 1);
    if (row.curso_id) {
      const mapa = porCurso.get(row.aluno_id) ?? {};
      mapa[row.curso_id] = (mapa[row.curso_id] ?? 0) + 1;
      porCurso.set(row.aluno_id, mapa);
    }
  }

  return NextResponse.json({
    alunos: (alunos ?? []).map((aluno) => ({
      ...aluno,
      cursos: cursosPorAluno.get(aluno.id) ?? [],
      aulas_concluidas: aulasPorAluno.get(aluno.id) ?? 0,
      progresso_por_curso: porCurso.get(aluno.id) ?? {},
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireMembrosAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;

  const body = (await req.json().catch(() => null)) as { nome?: unknown; email?: unknown; senha?: unknown; cursos?: unknown } | null;
  const nome = typeof body?.nome === "string" ? body.nome.trim().slice(0, 120) : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const senhaInformada = typeof body?.senha === "string" ? body.senha.trim() : "";
  const cursos = Array.isArray(body?.cursos) ? (body!.cursos as unknown[]).filter((id): id is string => typeof id === "string") : [];

  if (!nome) return NextResponse.json({ error: "Informe o nome do aluno" }, { status: 400 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "E-mail inválido" }, { status: 400 });
  if (senhaInformada && senhaInformada.length < 8) {
    return NextResponse.json({ error: "A senha precisa ter pelo menos 8 caracteres" }, { status: 400 });
  }
  const senha = senhaInformada || gerarSenhaProvisoria((max) => randomInt(max));

  const { data: created, error: createError } = await db.auth.admin.createUser({
    email,
    password: senha,
    email_confirm: true,
    user_metadata: { genesy_tipo: "aluno", full_name: nome },
    app_metadata: { genesy_tipo: "aluno" },
  });
  if (createError || !created.user) {
    const duplicated = /already|registered|exists/i.test(createError?.message ?? "");
    return NextResponse.json(
      { error: duplicated ? "Este e-mail já tem cadastro na plataforma. Use outro e-mail para o aluno." : createError?.message ?? "Não foi possível criar o acesso" },
      { status: duplicated ? 409 : 500 },
    );
  }
  const authUserId = created.user.id;

  // Garantia extra: aluno nunca fica com perfil de equipe (caso o gatilho de
  // cadastro ainda esteja na versão antiga).
  await db.from("user_profiles").delete().eq("auth_user_id", authUserId).eq("owner_id", authUserId);
  await Promise.all([
    db.from("tags").delete().eq("user_id", authUserId),
    db.from("categories").delete().eq("user_id", authUserId),
  ]).catch(() => undefined);

  const { data: aluno, error: alunoError } = await db
    .from("membros_alunos")
    .insert({ owner_id: ownerId, auth_user_id: authUserId, nome, email })
    .select("id, nome, email, ativo, senha_alterada_em, ultimo_acesso_em, created_at")
    .single();
  if (alunoError || !aluno) {
    await db.auth.admin.deleteUser(authUserId).catch(() => undefined);
    return NextResponse.json({ error: alunoError?.message ?? "Não foi possível criar o aluno" }, { status: 500 });
  }

  try {
    await syncMatriculas(db, ownerId, aluno.id, cursos);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erro nas matrículas", aluno }, { status: 500 });
  }

  return NextResponse.json({ aluno: { ...aluno, cursos, aulas_concluidas: 0 }, senha });
}
