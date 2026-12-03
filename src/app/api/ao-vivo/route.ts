import { NextRequest, NextResponse } from "next/server";
import { EVENTO_COLUNAS, erro, linhaParaEvento, novoToken, requireAoVivoAdmin, slugificar } from "@/lib/aovivo/server";

export const dynamic = "force-dynamic";

/** Eventos da conta, com inscritos e próxima sessão. */
export async function GET() {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { data, error } = await db.from("aovivo_eventos").select(EVENTO_COLUNAS).eq("owner_id", ownerId).order("updated_at", { ascending: false });
  if (error) return erro(error.message);
  const eventos = (data ?? []).map(linhaParaEvento);
  const ids = eventos.map((e) => e.id);
  const contagem = new Map<string, { inscritos: number; entraram: number }>();
  if (ids.length) {
    const { data: insc } = await db.from("aovivo_inscricoes").select("evento_id, entrou_em").in("evento_id", ids).limit(20000);
    for (const i of insc ?? []) {
      const c = contagem.get(i.evento_id) ?? { inscritos: 0, entraram: 0 };
      c.inscritos += 1;
      if (i.entrou_em) c.entraram += 1;
      contagem.set(i.evento_id, c);
    }
  }
  const proximas = new Map<string, string>();
  if (ids.length) {
    const { data: sess } = await db
      .from("aovivo_sessoes")
      .select("evento_id, inicio")
      .in("evento_id", ids)
      .gt("fim", new Date().toISOString())
      .order("inicio");
    for (const s of sess ?? []) if (!proximas.has(s.evento_id)) proximas.set(s.evento_id, s.inicio);
  }
  return NextResponse.json({
    eventos: eventos.map((e) => ({
      ...e,
      inscritos: contagem.get(e.id)?.inscritos ?? 0,
      entraram: contagem.get(e.id)?.entraram ?? 0,
      proxima: proximas.get(e.id) ?? null,
    })),
  });
}

/** Cria um evento em rascunho. */
export async function POST(req: NextRequest) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { titulo?: string } | null;
  const titulo = (body?.titulo ?? "").trim().slice(0, 160);
  if (!titulo) return erro("Dê um nome ao evento", 400);
  const base = slugificar(titulo) || "aula";
  let slug = base;
  for (let i = 0; i < 5; i++) {
    const { data: usado } = await db.from("aovivo_eventos").select("id").eq("slug", slug).maybeSingle();
    if (!usado) break;
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }
  const { data, error } = await db
    .from("aovivo_eventos")
    .insert({ owner_id: ownerId, titulo, slug, selo: "Ao vivo", webhook_chave: novoToken() + novoToken() })
    .select(EVENTO_COLUNAS)
    .single();
  if (error) return erro(error.message);
  return NextResponse.json({ evento: linhaParaEvento(data) });
}
