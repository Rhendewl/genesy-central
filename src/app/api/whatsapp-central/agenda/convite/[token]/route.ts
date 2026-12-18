import { NextRequest, NextResponse } from "next/server";
import { signState } from "@/lib/crypto";
import { buildAuthorizationUrl } from "@/lib/google-calendar/google-oauth-service";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

function pagina(titulo: string, texto: string, status = 200) {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0f14;color:#e5e7eb;font-family:system-ui,sans-serif"><main style="max-width:420px;padding:32px;text-align:center"><h1 style="font-size:20px;margin:0 0 12px">${titulo}</h1><p style="font-size:14px;line-height:1.6;color:#9ca3af;margin:0">${texto}</p></main></body></html>`;
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

/**
 * Link de convite: outra pessoa (o closer) conecta a agenda dela sem entrar na
 * plataforma. Público, mas só vale com o token guardado, dentro da validade, uma vez.
 */
export async function GET(req: NextRequest, { params }: { params: { token: string } }) {
  if (params.token === "pronto") {
    return req.nextUrl.searchParams.get("agenda_conectada")
      ? pagina("Agenda conectada", "Pronto. Sua agenda do Google está ligada ao atendimento da Genesy. Pode fechar esta página.")
      : pagina("Não foi possível conectar", "O Google não liberou o acesso à agenda. Peça um novo link e, na tela do Google, marque as permissões de agenda.", 400);
  }
  if (!/^[\w-]{20,64}$/.test(params.token)) return pagina("Link inválido", "Peça um novo link de conexão.", 404);
  const db = createAdminSupabaseClient();
  const { data } = await db.from("wa_agenda_config").select("owner_id, convite_expira_em").eq("convite_token", params.token).maybeSingle();
  if (!data || !data.convite_expira_em || new Date(String(data.convite_expira_em)).getTime() < Date.now()) {
    return pagina("Link vencido", "Este link já foi usado ou passou da validade. Peça um novo link de conexão.", 410);
  }
  const state = signState({ userId: "", returnTo: "/whatsapp", waAgenda: { ownerId: String(data.owner_id), convite: true } });
  return NextResponse.redirect(buildAuthorizationUrl(state, { escolherConta: true }));
}
