import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireMembrosAdmin, syncMatriculas } from "@/lib/membros/server";
import { gerarSenhaProvisoria } from "@/lib/membros/admin-resources";

export const dynamic = "force-dynamic";

type Params = { params: { id: string } };

const LONG_BAN_DURATION = "876000h";

async function loadAluno(id: string) {
  const auth = await requireMembrosAdmin();
  if ("response" in auth) return auth;
  const { data: aluno } = await auth.db
    .from("membros_alunos")
    .select("id, owner_id, auth_user_id, nome, email, ativo")
    .eq("id", id)
    .maybeSingle();
  if (!aluno || aluno.owner_id !== auth.ownerId) {
    return { response: NextResponse.json({ error: "Aluno não encontrado" }, { status: 404 }) };
  }
  return { ...auth, aluno };
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const ctx = await loadAluno(params.id);
  if ("response" in ctx) return ctx.response;
  const { db, ownerId, aluno } = ctx;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido" }, { status: 400 });

  const update: Record<string, unknown> = {};
  if (typeof body.nome === "string" && body.nome.trim()) update.nome = body.nome.trim().slice(0, 120);

  let novaSenha: string | null = null;
  if (body.senha === true || typeof body.senha === "string") {
    novaSenha = typeof body.senha === "string" && body.senha.trim() ? body.senha.trim() : gerarSenhaProvisoria((max) => randomInt(max));
    if (novaSenha.length < 8) return NextResponse.json({ error: "A senha precisa ter pelo menos 8 caracteres" }, { status: 400 });
    const { error } = await db.auth.admin.updateUserById(aluno.auth_user_id, { password: novaSenha });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    update.senha_alterada_em = null;
  }

  if (typeof body.ativo === "boolean" && body.ativo !== aluno.ativo) {
    const { error } = await db.auth.admin.updateUserById(aluno.auth_user_id, {
      ban_duration: body.ativo ? "none" : LONG_BAN_DURATION,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    update.ativo = body.ativo;
  }

  if (Array.isArray(body.cursos)) {
    try {
      await syncMatriculas(db, ownerId, aluno.id, body.cursos.filter((id): id is string => typeof id === "string"));
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Erro nas matrículas" }, { status: 500 });
    }
  }

  if (Object.keys(update).length) {
    const { error } = await db.from("membros_alunos").update(update).eq("id", aluno.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, senha: novaSenha });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const ctx = await loadAluno(params.id);
  if ("response" in ctx) return ctx.response;
  const { db, aluno } = ctx;

  // Apagar o usuário do auth apaga o aluno, matrículas e progresso em cascata.
  const { error } = await db.auth.admin.deleteUser(aluno.auth_user_id);
  if (error) {
    await db.auth.admin.updateUserById(aluno.auth_user_id, { ban_duration: LONG_BAN_DURATION }).catch(() => undefined);
    const { error: deleteError } = await db.from("membros_alunos").delete().eq("id", aluno.id);
    if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
