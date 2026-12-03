import { NextRequest, NextResponse } from "next/server";
import { DIAG_VAZIO, EDICOES_MODELO_PADRAO, normalizarDados, normalizarEdicoes } from "@/lib/apresentacoes/calc";
import { AP_COLUNAS, carregarModelos, erro, linhaParaApresentacao, requireApresentacoesAdmin } from "@/lib/apresentacoes/server";

export const dynamic = "force-dynamic";

/** Lista as apresentações da conta, mais recentes primeiro. */
export async function GET() {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.db
    .from("apresentacoes")
    .select(AP_COLUNAS)
    .eq("owner_id", auth.ownerId)
    .order("updated_at", { ascending: false })
    .limit(300);
  if (error) return erro(error.message);
  return NextResponse.json({ apresentacoes: (data ?? []).map(linhaParaApresentacao) });
}

/**
 * Cria uma apresentação a partir do modelo (copia as edições do modelo).
 * Com { duplicar: id } copia uma apresentação existente, inclusive o diagnóstico.
 */
export async function POST(req: NextRequest) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId, userId } = auth;
  const body = (await req.json().catch(() => null)) as { dados?: unknown; duplicar?: string; modeloId?: string; midias?: unknown } | null;
  if (!body) return erro("Corpo inválido", 400);

  let row: Record<string, unknown>;
  if (typeof body.duplicar === "string") {
    const { data: orig } = await db.from("apresentacoes").select(AP_COLUNAS).eq("owner_id", ownerId).eq("id", body.duplicar).maybeSingle();
    if (!orig) return erro("Apresentação não encontrada", 404);
    const ap = linhaParaApresentacao(orig);
    const dados = { ...ap.dados, cliente: `${ap.dados.cliente} (cópia)`.slice(0, 120) };
    row = { owner_id: ownerId, created_by: userId, cliente: dados.cliente, dados, diag: ap.diag, edicoes: ap.edicoes };
  } else {
    const dados = normalizarDados(body.dados);
    if (!dados.cliente) return erro("Informe o nome do cliente", 400);
    let modelos;
    try {
      modelos = await carregarModelos(db, ownerId);
    } catch (e) {
      return erro(e instanceof Error ? e.message : "Erro ao carregar modelos");
    }
    const modelo = modelos.find((m) => m.id === body.modeloId) ?? modelos[0];
    dados.modeloId = modelo?.id ?? null;
    // Fotos buscadas no Instagram na ficha entram por cima das do modelo.
    const base = modelo?.edicoes ?? EDICOES_MODELO_PADRAO;
    const extras = normalizarEdicoes({ midias: body.midias }, EDICOES_MODELO_PADRAO).midias;
    // As imagens do modelo continuam vindo do modelo (herança); só as do Instagram são da apresentação.
    const edicoes = { ...base, midias: { ...base.midias, ...extras }, proprias: Object.keys(extras).map((slot) => `midia:${slot}`) };
    row = { owner_id: ownerId, created_by: userId, cliente: dados.cliente, dados, diag: DIAG_VAZIO, edicoes };
  }

  const { data, error } = await db.from("apresentacoes").insert(row).select(AP_COLUNAS).single();
  if (error) return erro(error.message);
  return NextResponse.json({ apresentacao: linhaParaApresentacao(data) });
}
