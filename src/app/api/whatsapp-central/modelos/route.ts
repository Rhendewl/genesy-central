import { NextRequest, NextResponse } from "next/server";
import { submeterModelo } from "@/lib/whatsapp-central/engine";
import { MAX_CORPO, normalizarMidia } from "@/lib/whatsapp-central/rules";
import { MODELO_COLUNAS, carregarConfig, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const [{ data, error }, config] = await Promise.all([
    db.from("wa_modelos").select(MODELO_COLUNAS).eq("owner_id", ownerId).order("updated_at", { ascending: false }).limit(300),
    carregarConfig(db, ownerId),
  ]);
  if (error) return erro(error.message);
  return NextResponse.json({ modelos: data ?? [], modo: config.modo });
}

/** Modelo (precisa de aprovação da Meta) ou resposta rápida (só para a janela de 24h). */
export async function POST(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  const nome = String(body.nome ?? "").trim().slice(0, 120);
  const corpo = String(body.corpo ?? "").slice(0, MAX_CORPO);
  const midia = normalizarMidia(body);
  if (!nome) return erro("Dê um nome ao modelo", 400);
  if (!corpo.trim() && !midia.midia_url) return erro("Escreva a mensagem ou anexe um arquivo", 400);
  const respostaRapida = body.resposta_rapida === true;
  const { data, error } = await db
    .from("wa_modelos")
    .insert({
      owner_id: ownerId,
      nome,
      categoria: body.categoria === "utilidade" ? "utilidade" : "marketing",
      corpo,
      ...midia,
      resposta_rapida: respostaRapida,
      grupo: respostaRapida ? String(body.grupo ?? "").trim().slice(0, 40) || null : null,
      // Resposta rápida só sai dentro da janela de 24h: não passa pela Meta.
      status: respostaRapida ? "aprovado" : body.enviar === true ? "em_analise" : "rascunho",
      origem: "manual",
    })
    .select(MODELO_COLUNAS)
    .single();
  if (error) return erro(error.message);
  if (data.status === "em_analise") {
    const envio = await submeterModelo(db, ownerId, String(data.id));
    const { data: atualizado } = await db.from("wa_modelos").select(MODELO_COLUNAS).eq("id", data.id).single();
    return NextResponse.json({ modelo: atualizado ?? data, aviso: envio.erro ?? null });
  }
  return NextResponse.json({ modelo: data });
}
