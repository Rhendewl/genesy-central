import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { normalizarAgendaConfig } from "@/lib/whatsapp-central/agenda";
import { AGENDA_COLUNAS, carregarAgendaConfig, disponibilidade } from "@/lib/whatsapp-central/agenda-server";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import { requestOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

/** Agendas conectadas, regras de reunião, próximas reuniões e uma amostra dos horários que a IA ofereceria agora. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const agora = new Date();
  const [config, agendas, reunioes, livre] = await Promise.all([
    carregarAgendaConfig(db, ownerId),
    db.from("wa_agendas").select(AGENDA_COLUNAS).eq("owner_id", ownerId).order("created_at"),
    db.from("wa_reunioes").select("id, inicio, fim, formato, meet_url, google_event_url, status, contato_id, lead_id, wa_contatos(nome, phone), wa_agendas(nome, google_email)").eq("owner_id", ownerId).eq("status", "marcada").gte("fim", agora.toISOString()).order("inicio").limit(50),
    disponibilidade(db, ownerId, agora).catch(() => null),
  ]);
  return NextResponse.json({
    config,
    agendas: agendas.data ?? [],
    reunioes: reunioes.data ?? [],
    horarios: (livre?.livres ?? []).slice(0, 60).map((h) => h.chave),
    falhas: livre?.falhas ?? [],
    google_configurado: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  });
}

/** Salva as regras de reunião. Para ligar, precisa de uma agenda recebendo reuniões. */
export async function PUT(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const config = normalizarAgendaConfig(await req.json().catch(() => null));
  if (config.stage_reuniao_id) {
    const { data } = await db.from("crm_stages").select("id, is_won, is_lost").eq("id", config.stage_reuniao_id).eq("user_id", ownerId).eq("is_active", true).maybeSingle();
    if (!data || data.is_won || data.is_lost) return erro("Escolha uma etapa válida para a reunião marcada", 400);
  }
  if (config.ativa) {
    const { count } = await db.from("wa_agendas").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).eq("recebe_reunioes", true);
    if (!count) return erro("Conecte uma agenda e marque que ela recebe as reuniões antes de ligar", 400);
    if (!Object.values(config.horarios).some(Boolean)) return erro("Defina ao menos um dia com horário de reunião", 400);
  }
  const { error } = await db.from("wa_agenda_config").upsert({ owner_id: ownerId, ...config, updated_at: new Date().toISOString() }, { onConflict: "owner_id" });
  if (error) return erro(error.message);
  return NextResponse.json({ config });
}

/** Ações numa agenda (nome, se recebe reuniões) ou criação do link de convite. */
export async function PATCH(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { acao?: string; id?: string; nome?: unknown; recebe_reunioes?: unknown } | null;
  if (body?.acao === "convite") {
    // Link de uso único, válido por 3 dias, para a outra pessoa entrar com o Google dela.
    const token = randomBytes(24).toString("base64url");
    const { error } = await db.from("wa_agenda_config").upsert({ owner_id: ownerId, convite_token: token, convite_expira_em: new Date(Date.now() + 3 * 86_400_000).toISOString() }, { onConflict: "owner_id" });
    if (error) return erro(error.message);
    return NextResponse.json({ link: `${requestOrigin(req)}/api/whatsapp-central/agenda/convite/${token}` });
  }
  if (!body?.id) return erro("Agenda não encontrada", 404);
  const mudancas: Record<string, unknown> = {};
  if (typeof body.nome === "string") mudancas.nome = body.nome.trim().slice(0, 80);
  if (typeof body.recebe_reunioes === "boolean") mudancas.recebe_reunioes = body.recebe_reunioes;
  if (!Object.keys(mudancas).length) return erro("Nada para mudar", 400);
  const { error } = await db.from("wa_agendas").update(mudancas).eq("id", body.id).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}

/** Desconecta uma agenda. As reuniões já marcadas continuam no Google. */
export async function DELETE(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const { error } = await db.from("wa_agendas").delete().eq("id", id).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  const { count } = await db.from("wa_agendas").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).eq("recebe_reunioes", true);
  if (!count) await db.from("wa_agenda_config").update({ ativa: false }).eq("owner_id", ownerId);
  return NextResponse.json({ ok: true });
}
