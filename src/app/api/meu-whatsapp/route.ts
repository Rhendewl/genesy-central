import { NextRequest, NextResponse } from "next/server";
import {
  apresentacaoDe, astraAdmin, carregarConexao, contextoCorretor, erro, formulariosDoCorretor, listarModelos, resumoDaEquipe, ultimosEnvios, vincularSessaoDoDono,
} from "@/lib/whatsapp-corretor/server";

export const dynamic = "force-dynamic";

/** Painel do Meu WhatsApp: conexão, modelos, formulários de origem e últimas respostas. */
export async function GET(req: NextRequest) {
  const ctx = await contextoCorretor(req.nextUrl.searchParams.get("corretor"));
  if ("response" in ctx) return ctx.response;
  try {
    await vincularSessaoDoDono(ctx.db, ctx.ownerId, ctx.alvo);
    const [conexao, modelos, formularios, envios, equipe] = await Promise.all([
      carregarConexao(ctx.db, ctx.alvo.id),
      listarModelos(ctx.db, ctx.alvo.id),
      formulariosDoCorretor(ctx.db, ctx.ownerId, ctx.alvo),
      ultimosEnvios(ctx.db, ctx.alvo.id),
      ctx.admin ? resumoDaEquipe(ctx.db, ctx.ownerId) : Promise.resolve(null),
    ]);
    const { sessao_id: _sessao, ...conexaoPublica } = conexao;
    void _sessao;
    return NextResponse.json({
      eu: { id: ctx.eu.id, nome: ctx.eu.full_name },
      alvo: { id: ctx.alvo.id, nome: ctx.alvo.full_name, proprio: ctx.alvo.id === ctx.eu.id },
      admin: ctx.admin,
      astracalls: Boolean(astraAdmin()),
      apresentacao_padrao: apresentacaoDe(ctx.alvo),
      conexao: conexaoPublica,
      modelos,
      formularios,
      envios,
      equipe,
    });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar");
  }
}

/** Liga ou desliga a resposta automática. */
export async function PUT(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { ativo?: unknown; corretor?: string } | null;
  const ctx = await contextoCorretor(body?.corretor);
  if ("response" in ctx) return ctx.response;
  const ativo = body?.ativo === true;
  try {
    if (ativo) {
      const modelos = await listarModelos(ctx.db, ctx.alvo.id);
      if (!modelos.some((m) => m.ativo)) return erro("Crie pelo menos um modelo de mensagem antes de ligar.", 400);
    }
    const { error } = await ctx.db.from("wa_corretor_conexoes").upsert(
      { profile_id: ctx.alvo.id, owner_id: ctx.ownerId, ativo, updated_at: new Date().toISOString() },
      { onConflict: "profile_id" },
    );
    if (error) return erro(error.message);
    const { sessao_id: _s, ...conexao } = await carregarConexao(ctx.db, ctx.alvo.id);
    void _s;
    return NextResponse.json({ conexao });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao salvar");
  }
}
