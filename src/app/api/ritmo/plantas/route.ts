import { NextRequest, NextResponse } from "next/server";
import { comAcesso, erro } from "@/lib/ritmo/servidor";
import { partesDaPauta } from "@/lib/ritmo/prancheta";
import type { Pauta } from "@/lib/ritmo/regras";

export const dynamic = "force-dynamic";

/** Plantas novas e rascunhos abertos (as escritas e descartadas saem da lista). */
export const GET = () => comAcesso(async ({ db, pessoa }) => {
  const { data, error } = await db.from("ritmo_plantas").select("*").eq("user_id", pessoa).eq("status", "nova").order("created_at", { ascending: false }).limit(60);
  if (error) {
    // Antes do SQL da prancheta a tela só fica vazia.
    if (/ritmo_plantas/.test(error.message)) return NextResponse.json({ plantas: [], semTabela: true });
    throw new Error(error.message);
  }
  return NextResponse.json({ plantas: data ?? [] });
});

/** Abre (ou reabre) a reescrita de uma ideia do canteiro: guarda as partes com o texto de antes. */
export const POST = (req: NextRequest) => comAcesso(async ({ db, dono, pessoa }) => {
  const corpo = (await req.json().catch(() => null)) as { pauta_id?: unknown } | null;
  const id = typeof corpo?.pauta_id === "string" ? corpo.pauta_id : "";
  if (!id) return erro("Informe a pauta.", 400);
  const { data: ja } = await db.from("ritmo_plantas").select("*").eq("user_id", pessoa).eq("pauta_id", id).eq("origem", "caixote").maybeSingle();
  if (ja && ja.status === "nova") return NextResponse.json({ planta: ja });
  const { data: p, error: e } = await db.from("ritmo_pautas").select("*").eq("id", id).eq("user_id", pessoa).maybeSingle();
  if (e) throw new Error(e.message);
  if (!p) return erro("Pauta não encontrada", 404);
  const pauta = p as Pauta;
  if (pauta.tipo === "stories") return erro("Stories não passa pela prancheta.", 400);
  const linha = { owner_id: dono, user_id: pessoa, tipo: pauta.tipo, headline: pauta.titulo, tese: pauta.porque ?? "", partes: partesDaPauta(pauta), ctas: [], origem: "caixote", pauta_id: pauta.id, status: "nova", rascunho: null, updated_at: new Date().toISOString() };
  const { data, error } = ja
    ? await db.from("ritmo_plantas").update(linha).eq("id", ja.id).select("*").single()
    : await db.from("ritmo_plantas").insert(linha).select("*").single();
  if (error) throw new Error(error.message);
  return NextResponse.json({ planta: data }, { status: 201 });
});
