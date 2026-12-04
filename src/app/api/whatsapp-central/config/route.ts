import { NextRequest, NextResponse } from "next/server";
import { carregarConfig, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  return NextResponse.json({ config: await carregarConfig(auth.db, auth.ownerId) });
}

/** Regras de envio. O modo (simulação ou ativo) só muda quando a API oficial for conectada. */
export async function PUT(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  const inteiro = (v: unknown, min: number, max: number, padrao: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
  };
  const preco = (v: unknown) => {
    if (v == null || v === "") return null;
    const n = Number(String(v).replace(",", "."));
    return Number.isFinite(n) && n >= 0 && n < 100 ? Math.round(n * 10000) / 10000 : null;
  };
  const horaInicio = inteiro(body.hora_inicio, 0, 23, 9);
  const horaFim = inteiro(body.hora_fim, 1, 24, 19);
  if (horaFim <= horaInicio) return erro("O fim do horário de envio precisa ser depois do início", 400);
  const { error } = await db.from("wa_config").upsert(
    {
      owner_id: ownerId,
      remetente: String(body.remetente ?? "").trim().slice(0, 80),
      hora_inicio: horaInicio,
      hora_fim: horaFim,
      envia_domingo: body.envia_domingo !== false,
      max_por_minuto: inteiro(body.max_por_minuto, 1, 600, 20),
      limite_contato_dia: inteiro(body.limite_contato_dia, 1, 50, 3),
      preco_marketing: preco(body.preco_marketing),
      preco_utilidade: preco(body.preco_utilidade),
      preco_servico: preco(body.preco_servico),
    },
    { onConflict: "owner_id" },
  );
  if (error) return erro(error.message);
  return NextResponse.json({ config: await carregarConfig(db, ownerId) });
}
