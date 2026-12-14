import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { erro, requireApresentacoesAdmin } from "@/lib/apresentacoes/server";

export const dynamic = "force-dynamic";

type Ctx = { params: { id: string } };
const UUID = /^[0-9a-f-]{36}$/i;

/** Endereço público da apresentação (domínio de compartilhamento). */
const urlPublica = (token: string) => `https://go.genesycompany.com/apresentar/${token}`;

/** Cria (ou devolve) o link público da apresentação. */
export async function POST(_req: NextRequest, { params }: Ctx) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Apresentação não encontrada", 404);
  const { data, error } = await auth.db.from("apresentacoes").select("id, link_token").eq("owner_id", auth.ownerId).eq("id", params.id).maybeSingle();
  if (error) return erro(error.message);
  if (!data) return erro("Apresentação não encontrada", 404);
  let token = (data.link_token as string | null) ?? "";
  if (!token) {
    token = randomBytes(18).toString("base64url");
    const { error: e2 } = await auth.db.from("apresentacoes").update({ link_token: token }).eq("id", params.id).eq("owner_id", auth.ownerId);
    if (e2) return erro(e2.message);
  }
  return NextResponse.json({ token, url: urlPublica(token) });
}

/** Desativa o link público. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const auth = await requireApresentacoesAdmin();
  if ("response" in auth) return auth.response;
  if (!UUID.test(params.id)) return erro("Apresentação não encontrada", 404);
  const { error } = await auth.db.from("apresentacoes").update({ link_token: null }).eq("id", params.id).eq("owner_id", auth.ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
