import { NextRequest, NextResponse } from "next/server";
import { sessoesAbertas } from "@/lib/aovivo/agenda";
import {
  EVENTO_COLUNAS,
  camposEvento,
  carregarEventoDoDono,
  carregarRoteiro,
  erro,
  linhaParaEvento,
  requireAoVivoAdmin,
} from "@/lib/aovivo/server";

export const dynamic = "force-dynamic";
type Params = { params: { id: string } };

/** Evento completo: roteiro, sessões com números, equipe (para "Enviar como") e pipelines do CRM. */
export async function GET(_req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);

  const [roteiro, { data: sessoes }, { data: equipe }, { data: pipelines }] = await Promise.all([
    carregarRoteiro(db, evento.id),
    db.from("aovivo_sessoes").select("id, inicio, fim").eq("evento_id", evento.id).order("inicio", { ascending: false }).limit(60),
    db.from("user_profiles").select("id, full_name, is_active").eq("owner_id", ownerId).eq("is_active", true).order("full_name"),
    db
      .from("crm_pipelines")
      .select("id,name,is_active,crm_stages(id,name,order_index,is_active)")
      .eq("user_id", ownerId)
      .eq("is_active", true)
      .order("created_at"),
  ]);

  const ids = (sessoes ?? []).map((s) => s.id);
  const numeros = new Map<string, { inscritos: number; entraram: number; presentes: number }>();
  if (ids.length) {
    const { data: insc } = await db.from("aovivo_inscricoes").select("sessao_id, entrou_em, ultimo_ping").in("sessao_id", ids).limit(20000);
    const limite = Date.now() - 45_000;
    for (const i of insc ?? []) {
      const n = numeros.get(i.sessao_id) ?? { inscritos: 0, entraram: 0, presentes: 0 };
      n.inscritos += 1;
      if (i.entrou_em) n.entraram += 1;
      if (i.ultimo_ping && Date.parse(i.ultimo_ping) > limite) n.presentes += 1;
      numeros.set(i.sessao_id, n);
    }
  }

  return NextResponse.json({
    evento,
    roteiro,
    sessoes: (sessoes ?? []).map((s) => ({ ...s, ...(numeros.get(s.id) ?? { inscritos: 0, entraram: 0, presentes: 0 }) })),
    proximas: sessoesAbertas(evento, Date.now(), 6).map((d) => d.toISOString()),
    equipe: (equipe ?? []).map((p) => ({ id: String(p.id), nome: String(p.full_name ?? "").trim() || "Sem nome" })),
    pipelines: pipelines ?? [],
  });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Corpo inválido", 400);

  const campos = camposEvento(body);
  if ("slug" in campos) {
    if (!campos.slug || String(campos.slug).length < 3) return erro("O endereço precisa ter ao menos 3 letras", 400);
    if (campos.slug === "s" || campos.slug === "sala") return erro("Esse endereço é reservado", 400);
    const { data: usado } = await db.from("aovivo_eventos").select("id").eq("slug", campos.slug).neq("id", evento.id).maybeSingle();
    if (usado) return erro("Esse endereço já está em uso", 400);
  }
  if ("crm_stage_id" in body) {
    const stageId = typeof body.crm_stage_id === "string" && body.crm_stage_id ? body.crm_stage_id : null;
    if (stageId) {
      const { data: stage } = await db
        .from("crm_stages")
        .select("id,pipeline_id,crm_pipelines!inner(user_id)")
        .eq("id", stageId)
        .eq("crm_pipelines.user_id", ownerId)
        .maybeSingle();
      if (!stage) return erro("Etapa do CRM inválida", 400);
      campos.crm_stage_id = stage.id;
      campos.crm_pipeline_id = stage.pipeline_id;
    } else {
      campos.crm_stage_id = null;
      campos.crm_pipeline_id = null;
    }
  }
  if (campos.publicado === true) {
    const final = { ...evento, ...campos } as typeof evento;
    if (!final.video_url) return erro("Coloque o vídeo antes de publicar", 400);
    if (!final.video_duracao_seg) return erro("Informe a duração do vídeo antes de publicar", 400);
  }

  const { data, error } = await db.from("aovivo_eventos").update(campos).eq("id", evento.id).select(EVENTO_COLUNAS).single();
  if (error) return erro(error.message);
  return NextResponse.json({ evento: linhaParaEvento(data) });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { error } = await auth.db.from("aovivo_eventos").delete().eq("owner_id", auth.ownerId).eq("id", params.id);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
