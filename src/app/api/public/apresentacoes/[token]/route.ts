import { NextRequest, NextResponse } from "next/server";
import { deckDe, herdarImagens } from "@/lib/apresentacoes/calc";
import { AP_COLUNAS, carregarPremissas, linhaParaApresentacao, linhaParaModelo, MODELO_COLUNAS } from "@/lib/apresentacoes/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

type Ctx = { params: { token: string } };

/**
 * Apresentação pelo link público (sem sessão). Só devolve o que o palco
 * precisa para exibir; nada de ids internos além do necessário.
 */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const token = params.token;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return NextResponse.json({ error: "Link inválido" }, { status: 404 });
  const db = createAdminSupabaseClient();
  const { data, error } = await db.from("apresentacoes").select(`${AP_COLUNAS}, owner_id`).eq("link_token", token).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Esta apresentação não está disponível." }, { status: 404 });
  const ownerId = data.owner_id as string;
  const apresentacao = linhaParaApresentacao(data as Record<string, unknown>);
  const { data: modelos } = await db.from("apresentacoes_modelos").select(MODELO_COLUNAS).eq("owner_id", ownerId).order("created_at");
  const deck = deckDe(apresentacao.edicoes);
  const lista = (modelos ?? []).map(linhaParaModelo).filter((m) => m.deck === deck);
  const origem =
    lista.find((m) => m.id === apresentacao.dados.modeloId) ??
    (apresentacao.dados.modeloId ? undefined : lista.find((m) => m.social === apresentacao.dados.social) ?? lista[0]);
  if (origem) apresentacao.edicoes = herdarImagens(apresentacao.edicoes, origem.edicoes);
  apresentacao.linkToken = null;
  return NextResponse.json({ apresentacao, premissas: await carregarPremissas(db, ownerId) }, { headers: { "Cache-Control": "no-store" } });
}
