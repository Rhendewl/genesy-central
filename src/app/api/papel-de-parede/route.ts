import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { isAdministrativeMember } from "@/lib/user-access";
import { CAMPOS, lerPapel, MAX_BYTES, type CampoDoPapel } from "@/lib/papel-de-parede";

export const dynamic = "force-dynamic";

const BALDE = "papel-de-parede";
const erro = (mensagem: string, status: number) => NextResponse.json({ error: mensagem }, { status });

/** Todos da empresa veem o fundo; só administradores trocam. */
async function entrar(paraMudar: boolean) {
  const sessao = await createServerSupabaseClient();
  const { data: { user } } = await sessao.auth.getUser();
  if (!user) return { falha: erro("Não autenticado", 401) };
  const { data: membro } = await sessao.from("user_profiles").select("owner_id, role, job_title").eq("auth_user_id", user.id).maybeSingle();
  if (paraMudar && !isAdministrativeMember(membro, membro ? membro.owner_id === user.id : true)) return { falha: erro("Acesso restrito a administradores", 403) };
  return { db: createAdminSupabaseClientSemCache(), dono: (membro?.owner_id as string | undefined) ?? user.id };
}

type Banco = ReturnType<typeof createAdminSupabaseClientSemCache>;

async function ler(db: Banco, dono: string) {
  const { data, error } = await db.from("papel_de_parede").select("*").eq("owner_id", dono).maybeSingle();
  if (error) throw new Error(error.message);
  return lerPapel(data);
}

/** Grava o campo e apaga a imagem anterior, se nenhum outro campo a usa. */
async function gravar(db: Banco, dono: string, campo: CampoDoPapel, url: string | null) {
  const antes = await ler(db, dono);
  const { error } = await db.from("papel_de_parede").upsert({ owner_id: dono, [campo]: url, updated_at: new Date().toISOString() }, { onConflict: "owner_id" });
  if (error) throw new Error(error.message);
  const depois = await ler(db, dono);
  const velha = antes[campo];
  if (velha && !CAMPOS.some(c => depois[c] === velha)) {
    const caminho = velha.split(`/${BALDE}/`)[1];
    if (caminho?.startsWith(`${dono}/`)) await db.storage.from(BALDE).remove([caminho]);
  }
  return NextResponse.json({ papel: depois });
}

const campoValido = (v: unknown): v is CampoDoPapel => CAMPOS.includes(v as CampoDoPapel);

async function responder(fn: () => Promise<NextResponse>) {
  try { return await fn(); } catch (e) {
    console.error("[papel-de-parede]", e);
    return erro("Não foi possível concluir. Tente de novo.", 500);
  }
}

export const GET = () => responder(async () => {
  const a = await entrar(false);
  return a.falha ?? NextResponse.json({ papel: await ler(a.db, a.dono) });
});

export const POST = (req: NextRequest) => responder(async () => {
  const a = await entrar(true);
  if (a.falha) return a.falha;
  const form = await req.formData();
  const campo = form.get("campo"), de = form.get("de"), arquivo = form.get("arquivo");
  if (!campoValido(campo)) return erro("Campo inválido", 400);
  // Reaproveita a imagem de outro tema.
  if (campoValido(de)) return gravar(a.db, a.dono, campo, (await ler(a.db, a.dono))[de]);
  if (!(arquivo instanceof File)) return erro("Selecione uma imagem", 400);
  if (arquivo.type !== "image/jpeg") return erro("Formato de imagem inválido", 400);
  if (arquivo.size > MAX_BYTES) return erro("A imagem ficou grande demais. Use uma menor.", 400);
  const caminho = `${a.dono}/${campo}-${randomUUID()}.jpg`;
  const { error } = await a.db.storage.from(BALDE).upload(caminho, new Uint8Array(await arquivo.arrayBuffer()), { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return gravar(a.db, a.dono, campo, a.db.storage.from(BALDE).getPublicUrl(caminho).data.publicUrl);
});

export const DELETE = (req: NextRequest) => responder(async () => {
  const a = await entrar(true);
  if (a.falha) return a.falha;
  const campo = req.nextUrl.searchParams.get("campo");
  return campoValido(campo) ? gravar(a.db, a.dono, campo, null) : erro("Campo inválido", 400);
});
