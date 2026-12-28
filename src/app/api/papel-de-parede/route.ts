import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { isAdministrativeMember } from "@/lib/user-access";
import { CAMPOS, imagemDe, lerPapel, MAX_BYTES, MAX_BYTES_VIDEO, type CampoDoPapel } from "@/lib/papel-de-parede";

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

/** Grava o campo e apaga o fundo anterior (e a capa, se era vídeo), se nenhum outro campo o usa. */
async function gravar(db: Banco, dono: string, campo: CampoDoPapel, url: string | null) {
  const antes = await ler(db, dono);
  const { error } = await db.from("papel_de_parede").upsert({ owner_id: dono, [campo]: url, updated_at: new Date().toISOString() }, { onConflict: "owner_id" });
  if (error) throw new Error(error.message);
  const depois = await ler(db, dono);
  const velha = antes[campo];
  if (velha && !CAMPOS.some(c => depois[c] === velha)) {
    const caminho = velha.split(`/${BALDE}/`)[1];
    if (caminho?.startsWith(`${dono}/`)) await db.storage.from(BALDE).remove(Array.from(new Set([caminho, imagemDe(caminho)])));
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
  if (!(arquivo instanceof File)) return erro("Selecione uma imagem ou um vídeo", 400);
  const capa = form.get("capa"), video = arquivo.type === "video/mp4";
  if (!video && arquivo.type !== "image/jpeg") return erro("Formato inválido", 400);
  if (video && !(capa instanceof File && capa.type === "image/jpeg" && capa.size <= MAX_BYTES)) return erro("Faltou a capa do vídeo", 400);
  if (arquivo.size > (video ? MAX_BYTES_VIDEO : MAX_BYTES)) return erro(`${video ? "O vídeo" : "A imagem"} ficou grande demais. Use um arquivo menor.`, 400);
  const nome = `${a.dono}/${campo}-${randomUUID()}`, caminho = `${nome}.${video ? "mp4" : "jpg"}`;
  const subir = async (destino: string, f: File) => {
    const { error } = await a.db.storage.from(BALDE).upload(destino, new Uint8Array(await f.arrayBuffer()), { contentType: f.type, cacheControl: "31536000" });
    if (error) throw new Error(error.message);
  };
  if (video) await subir(`${nome}.jpg`, capa as File);
  await subir(caminho, arquivo);
  return gravar(a.db, a.dono, campo, a.db.storage.from(BALDE).getPublicUrl(caminho).data.publicUrl);
});

export const DELETE = (req: NextRequest) => responder(async () => {
  const a = await entrar(true);
  if (a.falha) return a.falha;
  const campo = req.nextUrl.searchParams.get("campo");
  return campoValido(campo) ? gravar(a.db, a.dono, campo, null) : erro("Campo inválido", 400);
});
