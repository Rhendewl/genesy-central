import { NextRequest, NextResponse } from "next/server";
import { carregarOpcoesPublico } from "@/lib/whatsapp-central/opcoes-server";
import { DISPARO_COLUNAS, linhaParaDisparo, validarDisparo } from "@/lib/whatsapp-corretor/disparos-rules";
import { criarItens, listarDisparos, montarPublico } from "@/lib/whatsapp-corretor/disparos-server";
import { ErroCorretor } from "@/lib/whatsapp-corretor/rules";
import { carregarConexao, contextoCorretor, ehDono, erro, vincularSessaoDoDono } from "@/lib/whatsapp-corretor/server";

export const dynamic = "force-dynamic";

/** Disparos da pessoa + opções dos filtros (etiquetas, etapas, origens…) + estado do número. */
export async function GET(req: NextRequest) {
  const ctx = await contextoCorretor(req.nextUrl.searchParams.get("corretor"));
  if ("response" in ctx) return ctx.response;
  try {
    await vincularSessaoDoDono(ctx.db, ctx.ownerId, ctx.alvo);
    const dono = ehDono(ctx.ownerId, ctx.alvo);
    const [disparos, opcoes, conexao] = await Promise.all([
      listarDisparos(ctx.db, ctx.alvo.id),
      carregarOpcoesPublico(ctx.db, ctx.ownerId, dono ? undefined : ctx.alvo.id),
      carregarConexao(ctx.db, ctx.alvo.id),
    ]);
    const { sessao_id: _s, ...conexaoPublica } = conexao;
    void _s;
    return NextResponse.json({
      alvo: { id: ctx.alvo.id, nome: ctx.alvo.full_name, proprio: ctx.alvo.id === ctx.eu.id, dono },
      disparos,
      opcoes: dono ? opcoes : { ...opcoes, responsaveis: [] },
      conexao: conexaoPublica,
    });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar");
  }
}

/** Cria o disparo e já monta a lista de quem recebe. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const ctx = await contextoCorretor(typeof body?.corretor === "string" ? body.corretor : null);
  if ("response" in ctx) return ctx.response;
  try {
    const entrada = validarDisparo(body);
    const publico = await montarPublico(ctx.db, ctx.ownerId, ctx.alvo, entrada.selecao);
    if (!publico.destinatarios.length) return erro("Nenhum lead com WhatsApp válido nessa escolha.", 400);
    const agora = new Date();
    const { data, error } = await ctx.db.from("wa_corretor_disparos").insert({
      profile_id: ctx.alvo.id, owner_id: ctx.ownerId, nome: entrada.nome, status: "agendado",
      selecao: entrada.selecao, variacoes: entrada.variacoes, anexo: entrada.anexo, ritmo: entrada.ritmo,
      janela_inicio: entrada.janela_inicio, janela_fim: entrada.janela_fim,
      agendado_para: (entrada.agendado_para.getTime() < agora.getTime() ? agora : entrada.agendado_para).toISOString(),
    }).select(DISPARO_COLUNAS).single();
    if (error || !data) return erro(error?.message ?? "Não foi possível criar");
    await criarItens(ctx.db, String(data.id), ctx.alvo.id, publico.destinatarios, entrada.variacoes.length);
    return NextResponse.json({ disparo: { ...linhaParaDisparo(data as Record<string, unknown>), total: publico.destinatarios.length }, publico: { ...publico, destinatarios: undefined } });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao criar", e instanceof ErroCorretor ? 400 : 500);
  }
}
