import { NextRequest, NextResponse } from "next/server";
import { dispatchPushToUser } from "@/lib/notifications/push-dispatcher";
import { comAcesso, contasDoInstagram, erro, lerConfig, lerPautas } from "@/lib/ritmo/servidor";
import { avisoDaPauta, type ConfigAvisos } from "@/lib/ritmo/regras";

export const dynamic = "force-dynamic";

export const PUT = (req: NextRequest) => comAcesso(async ({ db, dono, pessoa, membro }) => {
  // Os avisos e a conta do Instagram da Obra são do dono: quem tem o módulo liberado usa, mas não muda.
  if (membro) return erro("Os avisos e a conta do Instagram da Obra Digital são ajustados pelo dono da conta", 403);
  const c = (await req.json().catch(() => ({}))) as Partial<ConfigAvisos>;
  const atual = await lerConfig(db, pessoa);
  const config: ConfigAvisos = { ...atual };
  for (const k of ["ativo", "relembrar", "domingo", "ideias"] as const) if (typeof c[k] === "boolean") config[k] = c[k];
  if (c.hora !== undefined) { if (!/^(0[89]|1\d|20):[0-5]\d$/.test(c.hora)) return erro("Escolha um horário entre 8h e 20h59", 400); config.hora = c.hora; }
  if (c.tom !== undefined) { if (!["leve", "direto", "firme"].includes(c.tom)) return erro("Tom inválido", 400); config.tom = c.tom; }
  if (c.instagram !== undefined) { if (c.instagram && !(await contasDoInstagram(db, dono)).includes(c.instagram)) return erro("Conta do Instagram não encontrada", 400); config.instagram = c.instagram || null; }
  const { error } = await db.from("ritmo_avisos").upsert({ ...config, user_id: pessoa, owner_id: dono, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  return NextResponse.json({ config });
});

/** Manda agora, para os aparelhos de quem está usando, o aviso da próxima pauta. */
export const POST = () => comAcesso(async ({ db, pessoa, usuario }) => {
  const [pautas, config] = await Promise.all([lerPautas(db, pessoa), lerConfig(db, pessoa)]);
  const p = pautas.find((x) => x.status === "pronta" && x.publicar_em) ?? null;
  const aviso = p ? avisoDaPauta(p, config.tom) : { titulo: "Os avisos da Obra Digital estão ligados", corpo: "A pauta do dia chega por aqui.", url: "/ritmo" };
  const r = await dispatchPushToUser(db, usuario, aviso.titulo, aviso.corpo, { url: aviso.url, tag: "ritmo-teste" });
  if (r.skippedReason === "muted") return erro("Suas notificações foram desligadas pelo administrador da conta.", 409);
  if (!r.accepted) return erro(r.skippedReason === "no_subscriptions" ? "Nenhum aparelho com avisos ligados. Ative neste aparelho primeiro." : "O aviso não foi aceito pelos seus aparelhos. Ative de novo.", 409);
  return NextResponse.json({ aparelhos: r.accepted });
});
