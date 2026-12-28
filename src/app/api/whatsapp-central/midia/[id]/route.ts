import { NextRequest } from "next/server";
import { baixarMidia } from "@/lib/whatsapp-central/meta";
import { conexaoDaLinha, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

/** Abre a foto ou o documento que o lead mandou (ex.: um comprovante). O arquivo fica na Meta. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { data: mensagem } = await db.from("wa_mensagens").select("midia_provedor_id, midia_nome").eq("id", params.id).eq("owner_id", ownerId).maybeSingle();
  if (!mensagem?.midia_provedor_id) return erro("Arquivo não encontrado", 404);
  const { data: linha } = await db.from("wa_config").select("*").eq("owner_id", ownerId).maybeSingle();
  const conexao = conexaoDaLinha(linha);
  if (!conexao) return erro("A conta não está conectada à API oficial", 400);
  const arquivo = await baixarMidia(conexao, String(mensagem.midia_provedor_id));
  if (!arquivo?.corpo) return erro("A Meta não tem mais este arquivo (ela guarda por cerca de 30 dias)", 404);
  const nome = String(mensagem.midia_nome ?? "").replace(/[^\w. -]/g, "_");
  return new Response(arquivo.corpo, {
    headers: {
      "Content-Type": arquivo.tipo,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      // Só imagem abre na página; o resto é baixado.
      "Content-Disposition": `${arquivo.tipo.startsWith("image/") ? "inline" : "attachment"}${nome ? `; filename="${nome}"` : ""}`,
    },
  });
}
