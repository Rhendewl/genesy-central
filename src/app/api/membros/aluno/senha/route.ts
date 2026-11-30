import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { getMembroSession } from "@/lib/membros/server";

export const dynamic = "force-dynamic";

/** Aluno troca a própria senha (confere a senha atual antes). */
export async function POST(req: NextRequest) {
  const session = await getMembroSession();
  if (!session) return NextResponse.json({ error: "Sessão expirada. Entre de novo." }, { status: 401 });
  if (!session.aluno) return NextResponse.json({ error: "No modo visualização a senha não é alterada aqui." }, { status: 400 });

  const body = (await req.json().catch(() => null)) as { atual?: unknown; nova?: unknown } | null;
  const atual = typeof body?.atual === "string" ? body.atual : "";
  const nova = typeof body?.nova === "string" ? body.nova : "";
  if (nova.length < 8) return NextResponse.json({ error: "A nova senha precisa ter pelo menos 8 caracteres" }, { status: 400 });
  if (nova === atual) return NextResponse.json({ error: "A nova senha precisa ser diferente da atual" }, { status: 400 });

  // Cliente isolado, sem cookies: só confere a senha atual.
  const checker = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } = await checker.auth.signInWithPassword({ email: session.email, password: atual });
  if (signInError) return NextResponse.json({ error: "Senha atual incorreta" }, { status: 400 });
  await checker.auth.signOut({ scope: "local" }).catch(() => undefined);

  const { error } = await session.db.auth.admin.updateUserById(session.userId, { password: nova });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await session.db
    .from("membros_alunos")
    .update({ senha_alterada_em: new Date().toISOString() })
    .eq("id", session.aluno.id);
  return NextResponse.json({ ok: true });
}
