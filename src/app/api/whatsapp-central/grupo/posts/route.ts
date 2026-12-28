import { NextRequest, NextResponse } from "next/server";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import { ErroGrupo } from "@/lib/whatsapp-grupo/rules";
import { criarPosts, criarSequencia } from "@/lib/whatsapp-grupo/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  try {
    // Com "blocos": sequência (ou avulsa, se vier um bloco só).
    if (Array.isArray(body.blocos)) {
      const posts = await criarSequencia(auth.db, auth.ownerId, body, "manual");
      return NextResponse.json({ posts });
    }
    const [post] = await criarPosts(auth.db, auth.ownerId, [body], "manual");
    return NextResponse.json({ post });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao salvar", e instanceof ErroGrupo ? 400 : 500);
  }
}
