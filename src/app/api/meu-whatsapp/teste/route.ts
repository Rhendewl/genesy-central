import { NextRequest, NextResponse } from "next/server";
import { normalizeBrazilPhone } from "@/lib/whatsapp-nurture/rules";
import { aplicarNome } from "@/lib/whatsapp-corretor/rules";
import { UUID, astraAdmin, carregarConexao, contextoCorretor, erro } from "@/lib/whatsapp-corretor/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Manda os 2 blocos de um modelo para um número de teste (normalmente o do próprio corretor). */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { modelo_id?: string; telefone?: string; nome?: string; corretor?: string } | null;
  const ctx = await contextoCorretor(body?.corretor);
  if ("response" in ctx) return ctx.response;
  if (!body?.modelo_id || !UUID.test(body.modelo_id)) return erro("Modelo inválido.", 400);
  const telefone = normalizeBrazilPhone(body.telefone);
  if (!telefone) return erro("Digite um número com DDD.", 400);
  const astra = astraAdmin();
  const conexao = await carregarConexao(ctx.db, ctx.alvo.id);
  if (!astra || !conexao.sessao_id || conexao.estado !== "conectado") return erro("Conecte o WhatsApp antes de testar.", 400);
  const { data: modelo } = await ctx.db.from("wa_corretor_modelos").select("bloco1, bloco2").eq("id", body.modelo_id).eq("profile_id", ctx.alvo.id).maybeSingle();
  if (!modelo) return erro("Modelo não encontrado.", 404);
  try {
    const wa = astra.cliente(conexao.sessao_id);
    const contato = await wa.checkContact(telefone);
    if (!contato.exists || !contato.jid) return erro("Esse número não tem WhatsApp.", 400);
    const nome = String(body.nome ?? "").trim() || "Maria";
    for (const bloco of [modelo.bloco1 as string, modelo.bloco2 as string]) {
      await wa.typing(contato.jid).catch(() => undefined);
      await new Promise((r) => setTimeout(r, 1500));
      await wa.sendText(contato.jid, aplicarNome(bloco, nome), await wa.newMessageId());
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao enviar o teste", 502);
  }
}
