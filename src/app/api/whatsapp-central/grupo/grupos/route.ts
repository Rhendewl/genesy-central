import { NextResponse } from "next/server";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import { clienteAstra } from "@/lib/whatsapp-grupo/server";

export const dynamic = "force-dynamic";

/** Grupos em que o número do AstraCalls está, para escolher qual recebe as postagens. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const cliente = clienteAstra();
  if (!cliente) return erro("O AstraCalls não está configurado no servidor.", 400);
  try {
    const grupos = (await cliente.listGroups())
      .filter((g) => !g.isCommunity)
      .map((g) => ({
        jid: String(g.jid ?? g.id ?? ""),
        nome: String(g.name ?? g.subject ?? "Grupo sem nome"),
        so_admins: g.announce === true,
        participantes: Array.isArray(g.participants) ? g.participants.length : typeof g.size === "number" ? g.size : null,
      }))
      .filter((g) => g.jid.endsWith("@g.us"))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    return NextResponse.json({ grupos });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Falha ao listar";
    return erro(/not paired/i.test(msg) ? "O WhatsApp do AstraCalls está desconectado. Reconecte o número no painel do AstraCalls." : msg, 502);
  }
}
