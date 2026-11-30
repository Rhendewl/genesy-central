import { NextRequest, NextResponse } from "next/server";
import { requireMembrosAdmin } from "@/lib/membros/server";

export const dynamic = "force-dynamic";

function cleanUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const raw = value.trim();
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).toString();
  } catch {
    return null;
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireMembrosAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido" }, { status: 400 });

  const nome = typeof body.nome_area === "string" && body.nome_area.trim() ? body.nome_area.trim().slice(0, 80) : "Genesy Academy";
  const values = {
    owner_id: ownerId,
    nome_area: nome,
    link_comunidade: cleanUrl(body.link_comunidade),
    link_suporte: cleanUrl(body.link_suporte),
  };

  const { data, error } = await db.from("membros_config").upsert(values, { onConflict: "owner_id" }).select("nome_area, link_comunidade, link_suporte").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ config: data });
}
