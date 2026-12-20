import { NextRequest, NextResponse } from "next/server";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import { ErroGrupo } from "@/lib/whatsapp-grupo/rules";
import { carregarGrupoConfig, lerConfigDoPainel, listarPosts } from "@/lib/whatsapp-grupo/server";
import { astraCallsConfig } from "@/lib/whatsapp-nurture/astracalls";

export const dynamic = "force-dynamic";

/** Configuração do grupo e a agenda de postagens (30 dias para trás e tudo que vem). */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  try {
    const [config, posts] = await Promise.all([carregarGrupoConfig(auth.db, auth.ownerId), listarPosts(auth.db, auth.ownerId)]);
    return NextResponse.json({ config, posts, astracalls: Boolean(astraCallsConfig()) });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar");
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  try {
    const campos = lerConfigDoPainel(body);
    const { error } = await auth.db.from("wa_grupo_config").upsert({ owner_id: auth.ownerId, ...campos }, { onConflict: "owner_id" });
    if (error) return erro(error.message);
    return NextResponse.json({ config: await carregarGrupoConfig(auth.db, auth.ownerId) });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao salvar", e instanceof ErroGrupo ? 400 : 500);
  }
}
