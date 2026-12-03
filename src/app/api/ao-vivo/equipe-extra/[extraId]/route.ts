import { NextRequest, NextResponse } from "next/server";
import { erro, requireAoVivoAdmin } from "@/lib/aovivo/server";

export const dynamic = "force-dynamic";
type Params = { params: { extraId: string } };

/** Remove o nome. Se ainda assina mensagens do roteiro, avisa antes. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { data: membro } = await db.from("aovivo_equipe_extra").select("id").eq("id", params.extraId).eq("owner_id", ownerId).maybeSingle();
  if (!membro) return erro("Nome não encontrado", 404);

  const { count } = await db.from("aovivo_roteiro").select("id", { count: "exact", head: true }).eq("autor_extra_id", params.extraId);
  if (count) return erro(`Esse nome assina ${count} ${count === 1 ? "mensagem" : "mensagens"} do roteiro. Troque o autor antes de remover.`, 409);

  const { error } = await db.from("aovivo_equipe_extra").delete().eq("id", params.extraId).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
