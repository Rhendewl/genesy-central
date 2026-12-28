import { NextRequest, NextResponse } from "next/server";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import { ErroGrupo } from "@/lib/whatsapp-grupo/rules";
import { clienteAstra } from "@/lib/whatsapp-grupo/server";
import { ROTINA_COLUNAS, linhaParaRotina, validarRotina } from "@/lib/whatsapp-rotinas/rules";
import { colunasDaEntrada, listarEnvios, listarRotinas } from "@/lib/whatsapp-rotinas/server";

export const dynamic = "force-dynamic";

/** Rotinas do dono, últimos envios e estado do número. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  try {
    const cliente = clienteAstra();
    const [rotinas, envios, sessao] = await Promise.all([
      listarRotinas(auth.db, auth.ownerId),
      listarEnvios(auth.db, auth.ownerId),
      cliente ? cliente.sessionStatus().catch(() => null) : Promise.resolve(null),
    ]);
    return NextResponse.json({ rotinas, envios, sessao, astracalls: Boolean(cliente) });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar");
  }
}

/** Cria uma rotina. { ..., ativa?: boolean } */
export async function POST(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    const entrada = validarRotina(body);
    const { data, error } = await auth.db.from("wa_rotinas")
      .insert({ ...colunasDaEntrada(entrada, body?.ativa === true), owner_id: auth.ownerId })
      .select(ROTINA_COLUNAS).single();
    if (error) return erro(error.message);
    return NextResponse.json({ rotina: linhaParaRotina(data as Record<string, unknown>) });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao salvar", e instanceof ErroGrupo ? 400 : 500);
  }
}
