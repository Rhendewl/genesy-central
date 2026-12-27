import { NextResponse } from "next/server";
import { comAcesso } from "@/lib/ritmo/servidor";

export const dynamic = "force-dynamic";

/** Fotos da torre para o card do Início: a própria cena tira uma de dia e uma de noite, num ângulo fixo, quando algo muda. */
const BALDE = "ritmo";
const PERIODOS = ["dia", "noite"] as const;
type Periodo = (typeof PERIODOS)[number];

export const GET = () => comAcesso(async ({ db, pessoa }) => {
  const { data } = await db.storage.from(BALDE).list(pessoa, { limit: 10 });
  const fotos: Partial<Record<Periodo, string>> = {};
  for (const f of data ?? []) {
    const p = f.name.replace(/^torre-|\.jpg$/g, "") as Periodo;
    if (!PERIODOS.includes(p)) continue;
    const v = Date.parse(f.updated_at ?? f.created_at ?? "") || 0;
    fotos[p] = `${db.storage.from(BALDE).getPublicUrl(`${pessoa}/${f.name}`).data.publicUrl}?v=${v}`;
  }
  return NextResponse.json(fotos);
});

export const POST = (req: Request) => comAcesso(async ({ db, pessoa }) => {
  const corpo = (await req.json().catch(() => null)) as { periodo?: string; imagem?: string } | null;
  const periodo = corpo?.periodo as Periodo;
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(corpo?.imagem ?? "");
  if (!PERIODOS.includes(periodo) || !m) return NextResponse.json({ erro: "Foto inválida" }, { status: 400 });
  const bytes = Buffer.from(m[1], "base64");
  if (bytes.length > 1_500_000) return NextResponse.json({ erro: "Foto grande demais" }, { status: 413 });
  const enviar = () => db.storage.from(BALDE).upload(`${pessoa}/torre-${periodo}.jpg`, bytes, { contentType: "image/jpeg", upsert: true, cacheControl: "60" });
  let { error } = await enviar();
  if (error && /bucket/i.test(error.message)) {
    await db.storage.createBucket(BALDE, { public: true, fileSizeLimit: 2_000_000, allowedMimeTypes: ["image/jpeg"] });
    ({ error } = await enviar());
  }
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
});
