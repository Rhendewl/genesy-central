import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro, lerPautas } from "@/lib/ritmo/servidor";
import { montarPauta, prontaPraFila, type Planta } from "@/lib/ritmo/prancheta";
import { proximaVaga, type Pauta } from "@/lib/ritmo/regras";

type Params = { params: Promise<{ id: string }> };

/** Termina a escrita: o texto dele vira pauta na fila, com o próximo dia livre. */
export const POST = (req: NextRequest, { params }: Params) => comAcesso(async ({ db, dono, pessoa }) => {
  const { id } = await params;
  const { data: pl, error: e } = await db.from("ritmo_plantas").select("*").eq("id", id).eq("user_id", pessoa).maybeSingle();
  if (e) throw new Error(e.message);
  if (!pl) return erro("Planta não encontrada", 404);
  const planta = pl as Planta;
  const corpo = (await req.json().catch(() => null)) as { headline?: unknown; textos?: unknown } | null;
  const textos = Array.isArray(corpo?.textos) ? corpo.textos.slice(0, 16).map((t) => (typeof t === "string" ? t.slice(0, 3000) : "")) : [];
  if (!prontaPraFila(planta.tipo, textos)) return erro("Escreva a primeira parte e pelo menos mais uma.", 400);
  const headline = (typeof corpo?.headline === "string" && corpo.headline.trim() ? corpo.headline : planta.headline).trim().slice(0, 200);
  const { aberturas, roteiro, segundos } = montarPauta(planta.tipo, textos);
  const agora = new Date();
  const todas = await lerPautas(db, pessoa);
  let pauta: Pauta;
  if (planta.origem === "caixote" && planta.pauta_id) {
    const atual = todas.find((x) => x.id === planta.pauta_id);
    if (!atual) return erro("A ideia do canteiro não existe mais.", 404);
    const muda: Record<string, unknown> = { titulo: headline, aberturas, abertura: 0, roteiro, segundos, updated_at: agora.toISOString() };
    if (!atual.original) muda.original = { aberturas: atual.aberturas, roteiro: atual.roteiro };
    if (atual.status === "sugerida") { muda.status = "pronta"; muda.publicar_em = proximaVaga(atual.tipo, todas, agora); }
    const { data, error } = await db.from("ritmo_pautas").update(muda).eq("id", atual.id).eq("user_id", pessoa).select("*").single();
    if (error) throw new Error(error.message);
    pauta = data as Pauta;
  } else {
    // O "antes" de uma planta é o roteiro-guia: é a diferença entre a sugestão e a fala dele que ensina o agente.
    const original = { aberturas: [planta.headline], roteiro: planta.partes.map((p) => `${p.rot}: ${p.guia}`).join("\n\n") };
    const { data, error } = await db.from("ritmo_pautas").insert({
      owner_id: dono, user_id: pessoa, tipo: planta.tipo, titulo: headline, aberturas, abertura: 0, roteiro, segundos,
      porque: planta.tese || null, status: "pronta", publicar_em: proximaVaga(planta.tipo, todas, agora), origem: "prancheta", original,
    }).select("*").single();
    if (error) throw new Error(error.message);
    pauta = data as Pauta;
  }
  await db.from("ritmo_plantas").update({ status: "escrita", pauta_id: pauta.id, rascunho: { headline, textos }, updated_at: agora.toISOString() }).eq("id", planta.id);
  return NextResponse.json({ pauta });
});
