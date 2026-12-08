import { NextRequest, NextResponse } from "next/server";
import { IA_MAX_DOCUMENTOS_CARACTERES, IA_MAX_DOCUMENTO_BYTES, limparTextoDeDocumento, tipoDoDocumento } from "@/lib/whatsapp-central/ia";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const COLUNAS = "id, nome, tipo, caracteres, ativo, created_at";

async function listar(db: Extract<Awaited<ReturnType<typeof requireWaAdmin>>, { db: unknown }>["db"], ownerId: string) {
  const { data, error } = await db.from("wa_ia_documentos").select(COLUNAS).eq("owner_id", ownerId).order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  const documentos = (data ?? []) as { id: string; nome: string; tipo: string; caracteres: number; ativo: boolean; created_at: string }[];
  return { documentos, em_uso: documentos.filter((d) => d.ativo).reduce((t, d) => t + d.caracteres, 0), limite: IA_MAX_DOCUMENTOS_CARACTERES };
}

/** Documentos de referência da IA (sem o texto, que pode ser grande). */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await listar(auth.db, auth.ownerId));
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Erro ao carregar");
  }
}

/** Recebe um .md, .txt ou .pdf, extrai o texto e guarda. O arquivo em si não fica salvo. */
export async function POST(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const form = await req.formData().catch(() => null);
  const arquivo = form?.get("arquivo");
  if (!(arquivo instanceof File)) return erro("Envie um arquivo", 400);
  const nome = arquivo.name.trim().slice(0, 160) || "documento";
  const tipo = tipoDoDocumento(nome);
  if (!tipo) return erro("Envie um arquivo .md, .txt ou .pdf", 400);
  if (arquivo.size > IA_MAX_DOCUMENTO_BYTES) return erro(`Arquivo maior que ${Math.round(IA_MAX_DOCUMENTO_BYTES / 1024 / 1024)} MB`, 400);

  let texto = "";
  try {
    if (tipo === "pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(await arquivo.arrayBuffer()));
      texto = (await extractText(pdf, { mergePages: true })).text;
    } else {
      texto = await arquivo.text();
    }
  } catch (e) {
    console.error("[whatsapp-central/ia] documento", e instanceof Error ? e.message : e);
    return erro("Não foi possível ler este arquivo. Se for um PDF protegido por senha, remova a proteção e envie de novo.", 400);
  }
  texto = limparTextoDeDocumento(texto);
  if (texto.length < 20) return erro(tipo === "pdf" ? "Este PDF não tem texto para ler: parece ser só imagem (escaneado). Envie a versão com texto ou um .md." : "O arquivo está vazio.", 400);

  const atual = await listar(db, ownerId);
  if (atual.em_uso + texto.length > IA_MAX_DOCUMENTOS_CARACTERES) {
    const livre = Math.max(0, IA_MAX_DOCUMENTOS_CARACTERES - atual.em_uso);
    return erro(`Este documento tem ${texto.length.toLocaleString("pt-BR")} caracteres e só cabem mais ${livre.toLocaleString("pt-BR")}. Desative ou remova outro documento, ou envie uma versão resumida.`, 400);
  }
  const { error } = await db.from("wa_ia_documentos").insert({ owner_id: ownerId, nome, tipo, texto, caracteres: texto.length });
  if (error) return erro(error.message);
  return NextResponse.json(await listar(db, ownerId));
}

/** Liga ou desliga a leitura de um documento. */
export async function PATCH(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { id?: unknown; ativo?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id || typeof body?.ativo !== "boolean") return erro("Dados inválidos", 400);
  if (body.ativo) {
    const atual = await listar(db, ownerId);
    const doc = atual.documentos.find((d) => d.id === id);
    if (!doc) return erro("Documento não encontrado", 404);
    if (!doc.ativo && atual.em_uso + doc.caracteres > IA_MAX_DOCUMENTOS_CARACTERES) return erro("Não cabe: desative outro documento antes.", 400);
  }
  const { error } = await db.from("wa_ia_documentos").update({ ativo: body.ativo }).eq("id", id).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  return NextResponse.json(await listar(db, ownerId));
}

export async function DELETE(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!id) return erro("Dados inválidos", 400);
  const { error } = await db.from("wa_ia_documentos").delete().eq("id", id).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  return NextResponse.json(await listar(db, ownerId));
}
