import { NextRequest, NextResponse } from "next/server";
import { aulaLiberada, BUCKET_MATERIAIS, getMembroSession } from "@/lib/membros/server";

export const dynamic = "force-dynamic";

/** Abre o material da aula: link externo ou arquivo privado com link temporário. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getMembroSession();
  if (!session) return NextResponse.json({ error: "Sessão expirada. Entre de novo." }, { status: 401 });

  const { data: material } = await session.db
    .from("membros_materiais")
    .select("id, owner_id, aula_id, tipo, url, storage_path, nome_arquivo")
    .eq("id", params.id)
    .maybeSingle();
  if (!material || material.owner_id !== session.ownerId) {
    return NextResponse.json({ error: "Material não encontrado" }, { status: 404 });
  }
  if (!(await aulaLiberada(session, material.aula_id))) {
    return NextResponse.json({ error: "Material não liberado" }, { status: 403 });
  }

  if (material.tipo === "link" && material.url) return NextResponse.redirect(material.url, 302);
  if (!material.storage_path) return NextResponse.json({ error: "Arquivo indisponível" }, { status: 404 });

  const { data, error } = await session.db.storage
    .from(BUCKET_MATERIAIS)
    .createSignedUrl(material.storage_path, 60 * 10, { download: material.nome_arquivo ?? true });
  if (error || !data?.signedUrl) return NextResponse.json({ error: "Não foi possível abrir o arquivo" }, { status: 500 });
  return NextResponse.redirect(data.signedUrl, 302);
}
