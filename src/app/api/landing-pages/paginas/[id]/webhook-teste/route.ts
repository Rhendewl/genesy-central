import { NextRequest, NextResponse } from "next/server";
import { corpoWebhook, enviarWebhook, erro, nomeDaPasta, paginaDoDono, requireLpAdmin } from "@/lib/lp/server";

export const dynamic = "force-dynamic";

/** Manda um lead de exemplo (marcado como teste) para o webhook salvo na página. */
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const pagina = await paginaDoDono(db, ownerId, params.id);
  if (!pagina) return erro("Página não encontrada", 404);
  if (!pagina.webhook_url) return erro("Salve o endereço do webhook antes de testar", 400);
  const cliente = await nomeDaPasta(db, pagina.pasta_id);
  const exemplo = {
    id: "00000000-0000-0000-0000-000000000000",
    nome: "Lead de teste",
    whatsapp: "5585999990000",
    email: "teste@exemplo.com",
    respostas: pagina.conteudo.perguntas.map((p) => ({ pergunta: p.pergunta, resposta: p.opcoes[0] ?? "" })),
    origem: { utm_source: "teste", utm_medium: "painel", utm_campaign: "teste-de-webhook" },
    created_at: new Date().toISOString(),
  };
  const r = await enviarWebhook(pagina.webhook_url, pagina.webhook_segredo, corpoWebhook(pagina, cliente, exemplo, true));
  return NextResponse.json({ ...r, corpo: corpoWebhook(pagina, cliente, exemplo, true) });
}
