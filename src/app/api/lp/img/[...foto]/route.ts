import { NextRequest, NextResponse } from "next/server";
import { LP_LARGURAS, caminhoValido } from "@/lib/lp/imagem";
import { versaoDaImagem } from "@/lib/lp/imagem-servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Foto da landing page na largura pedida: /api/lp/img/<dono>/<página>/<arquivo>/<largura>. */
export async function GET(req: NextRequest, { params }: { params: { foto: string[] } }) {
  const largura = Number(params.foto[params.foto.length - 1]);
  const caminho = params.foto.slice(0, -1).join("/");
  // Só fotos do módulo e só nas larguras da página: o endereço é público.
  if (!caminhoValido(caminho) || !(LP_LARGURAS as readonly number[]).includes(largura)) {
    return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  }
  try {
    const v = await versaoDaImagem(caminho, largura, (req.headers.get("accept") ?? "").includes("image/avif"));
    if (!v) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
    return new NextResponse(new Uint8Array(v.corpo), {
      headers: {
        "Content-Type": `image/${v.formato}`,
        "Content-Length": String(v.corpo.length),
        // O arquivo enviado tem nome único e nunca muda. A provisória vence logo, para dar lugar à final.
        "Cache-Control": v.definitiva ? "public, max-age=31536000, immutable" : "public, max-age=120",
        Vary: "Accept",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    console.error("[landing-pages] falha ao servir imagem", caminho, largura, e);
    return NextResponse.json({ error: "Não foi possível carregar a imagem" }, { status: 502 });
  }
}
