import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { getMembroSession } from "@/lib/membros/server";

export const dynamic = "force-dynamic";

/** Chamado logo após o login: confirma que é aluno ativo e registra o acesso. */
export async function POST() {
  const session = await getMembroSession();
  if (!session) {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return NextResponse.json(
      { error: "Este e-mail não tem acesso de aluno ativo. Fale com o suporte." },
      { status: 403 },
    );
  }
  if (session.aluno) {
    await session.db
      .from("membros_alunos")
      .update({ ultimo_acesso_em: new Date().toISOString() })
      .eq("id", session.aluno.id);
  }
  return NextResponse.json({ ok: true, preview: session.preview });
}

export async function DELETE() {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
