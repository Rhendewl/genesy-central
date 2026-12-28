import { NextResponse } from "next/server";
import { comAcesso, erro } from "@/lib/ritmo/servidor";

export const dynamic = "force-dynamic";

/** Botões da Leitura: mudar a hora de postar das pautas da fila ou deixar um pedido para a próxima rodada do agente. */
export const POST = (req: Request) => comAcesso(async ({ db, dono, pessoa }) => {
  const corpo = (await req.json().catch(() => null)) as { tipo?: string; hora?: number; texto?: string; media_id?: string } | null;
  if (corpo?.tipo === "horario") {
    const hora = Math.round(Number(corpo.hora));
    if (!(hora >= 5 && hora <= 23)) return erro("Hora inválida", 400);
    const { data, error } = await db.from("ritmo_pautas").select("id, publicar_em").eq("user_id", pessoa).in("status", ["pronta", "gravada"]).gte("publicar_em", new Date().toISOString());
    if (error) return erro(error.message, 500);
    let n = 0;
    for (const p of data ?? []) {
      const dia = new Date(p.publicar_em as string).toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
      const novo = new Date(`${dia}T${String(hora).padStart(2, "0")}:00:00-03:00`).toISOString();
      const { error: e } = await db.from("ritmo_pautas").update({ publicar_em: novo }).eq("id", p.id).eq("user_id", pessoa);
      if (!e) n++;
    }
    return NextResponse.json({ ok: true, mudadas: n });
  }
  if (corpo?.tipo === "pedido") {
    const texto = (corpo.texto ?? "").trim().slice(0, 300);
    if (!texto) return erro("Pedido vazio", 400);
    const media = typeof corpo.media_id === "string" && /^[0-9a-f-]{36}$/i.test(corpo.media_id) ? corpo.media_id : null;
    const { data: cfg, error } = await db.from("ritmo_avisos").select("user_id, pedidos").eq("user_id", pessoa).maybeSingle();
    if (error) return erro(error.message, 500);
    const atuais = (Array.isArray(cfg?.pedidos) ? cfg!.pedidos : []) as Array<{ texto: string; media_id?: string | null; em: string }>;
    const lista = [...atuais.filter((p) => p.texto !== texto), { texto, media_id: media, em: new Date().toISOString() }].slice(-10);
    const r = cfg ? await db.from("ritmo_avisos").update({ pedidos: lista }).eq("user_id", pessoa) : await db.from("ritmo_avisos").insert({ user_id: pessoa, owner_id: dono, ativo: false, pedidos: lista });
    if (r.error) return erro(r.error.message, 500);
    return NextResponse.json({ ok: true, pedidos: lista.length });
  }
  return erro("Ação desconhecida", 400);
});
