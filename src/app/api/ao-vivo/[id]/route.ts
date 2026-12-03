import { NextRequest, NextResponse } from "next/server";
import { astraCallsConfig } from "@/lib/whatsapp-nurture/astracalls";
import { validarAudiencia, type AudienciaSimulada } from "@/lib/aovivo/audiencia";
import {
  EVENTO_COLUNAS,
  camposEvento,
  carregarEventoDoDono,
  carregarEquipeExtra,
  carregarRoteiro,
  erro,
  linhaParaEvento,
  requireAoVivoAdmin,
} from "@/lib/aovivo/server";

export const dynamic = "force-dynamic";
type Params = { params: { id: string } };

const SLUGS_RESERVADOS = new Set(["s", "sala", "venda"]);

interface LinhaInscricao {
  sessao_id: string;
  entrou_em: string | null;
  ultimo_ping: string | null;
  assistiu_ate_seg: number | null;
  clicou_oferta_em: string | null;
  comprou_em: string | null;
  valor_compra: number | string | null;
}

/** Evento completo: roteiro, sessões com números, resultados, equipe e pipelines do CRM. */
export async function GET(_req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);

  const [roteiro, equipeExtra, { data: sessoes }, { data: equipe }, { data: pipelines }, { data: insc }] = await Promise.all([
    carregarRoteiro(db, evento.id),
    carregarEquipeExtra(db, ownerId),
    db.from("aovivo_sessoes").select("id, inicio, fim").eq("evento_id", evento.id).order("inicio").limit(200),
    db.from("user_profiles").select("id, full_name, avatar_url, is_active").eq("owner_id", ownerId).eq("is_active", true).order("full_name"),
    db
      .from("crm_pipelines")
      .select("id,name,is_active,crm_stages(id,name,order_index,is_active)")
      .eq("user_id", ownerId)
      .eq("is_active", true)
      .order("created_at"),
    db
      .from("aovivo_inscricoes")
      .select("sessao_id, entrou_em, ultimo_ping, assistiu_ate_seg, clicou_oferta_em, comprou_em, valor_compra")
      .eq("evento_id", evento.id)
      .limit(50000),
  ]);

  const linhas = (insc ?? []) as LinhaInscricao[];
  const ofertaSeg = roteiro.find((r) => r.tipo === "fixar")?.segundo ?? null;
  const limitePresenca = Date.now() - 45_000;

  function numeros(lista: LinhaInscricao[]) {
    const entraram = lista.filter((i) => i.entrou_em);
    return {
      inscritos: lista.length,
      entraram: entraram.length,
      presentes: lista.filter((i) => i.ultimo_ping && Date.parse(i.ultimo_ping) > limitePresenca).length,
      ate_oferta: ofertaSeg === null ? null : entraram.filter((i) => (i.assistiu_ate_seg ?? 0) >= ofertaSeg).length,
      clicaram: lista.filter((i) => i.clicou_oferta_em).length,
      compraram: lista.filter((i) => i.comprou_em).length,
      receita: lista.reduce((t, i) => t + (Number(i.valor_compra) || 0), 0),
    };
  }

  // Retenção: % de quem entrou que ainda estava em cada ponto do vídeo.
  const duracao = Math.max(1, evento.video_duracao_seg);
  const entraram = linhas.filter((i) => i.entrou_em);
  const PONTOS = 30;
  const retencao = Array.from({ length: PONTOS }, (_, k) => {
    const seg = Math.round((k / PONTOS) * duracao);
    const ficou = entraram.filter((i) => (i.assistiu_ate_seg ?? 0) >= seg).length;
    return { seg, pct: entraram.length ? Math.round((ficou / entraram.length) * 100) : 0 };
  });

  return NextResponse.json({
    evento,
    roteiro,
    sessoes: (sessoes ?? []).map((s) => ({ ...s, ...numeros(linhas.filter((i) => i.sessao_id === s.id)) })),
    resultados: { ...numeros(linhas), oferta_seg: ofertaSeg, retencao },
    equipe: (equipe ?? []).map((p) => ({ id: String(p.id), nome: String(p.full_name ?? "").trim() || "Sem nome", avatar: (p.avatar_url as string | null) ?? null })),
    equipe_extra: equipeExtra,
    pipelines: pipelines ?? [],
    whatsapp_configurado: Boolean(astraCallsConfig()),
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
    if (SLUGS_RESERVADOS.has(String(campos.slug))) return erro("Esse endereço é reservado", 400);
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
  // Simulação de audiência: só em evento de demonstração e com números coerentes.
  if ("demonstracao" in campos || "audiencia_simulada" in campos) {
    const demonstracao = (campos.demonstracao ?? evento.demonstracao) as boolean;
    const audiencia = (campos.audiencia_simulada ?? evento.audiencia_simulada) as AudienciaSimulada;
    if (audiencia.ativo && !demonstracao) campos.audiencia_simulada = { ...audiencia, ativo: false };
    else if (audiencia.ativo) {
      const problema = validarAudiencia(audiencia);
      if (problema) return erro(problema, 400);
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
