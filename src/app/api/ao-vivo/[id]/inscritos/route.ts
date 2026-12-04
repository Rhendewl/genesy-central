import { NextRequest, NextResponse } from "next/server";
import { rotuloSessao } from "@/lib/aovivo/agenda";
import { carregarEventoDoDono, enviarParaCrm, erro, requireAoVivoAdmin } from "@/lib/aovivo/server";
import type { AoVivoInscrito } from "@/lib/aovivo/types";

export const dynamic = "force-dynamic";
type Params = { params: { id: string } };

const LIMITE = 5000;

/** Inscritos do evento (mais recentes primeiro). */
export async function GET(_req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);

  const [{ data: linhas, error }, { data: sessoes }] = await Promise.all([
    db
      .from("aovivo_inscricoes")
      .select("id, sessao_id, nome, whatsapp, email, crm_lead_id, created_at, entrou_em, assistiu_ate_seg, clicou_oferta_em, comprou_em, valor_compra")
      .eq("evento_id", evento.id)
      .order("created_at", { ascending: false })
      .limit(LIMITE),
    db.from("aovivo_sessoes").select("id, inicio").eq("evento_id", evento.id),
  ]);
  if (error) return erro(error.message);
  const inicioPorSessao = new Map((sessoes ?? []).map((s) => [String(s.id), String(s.inicio)]));

  const inscritos: AoVivoInscrito[] = (linhas ?? []).map((l) => ({
    id: String(l.id),
    nome: String(l.nome ?? ""),
    whatsapp: String(l.whatsapp ?? ""),
    email: (l.email as string | null) ?? null,
    crm_lead_id: (l.crm_lead_id as string | null) ?? null,
    inscrito_em: String(l.created_at),
    sessao_id: String(l.sessao_id),
    sessao_inicio: inicioPorSessao.get(String(l.sessao_id)) ?? null,
    entrou_em: (l.entrou_em as string | null) ?? null,
    assistiu_ate_seg: Number(l.assistiu_ate_seg ?? 0),
    clicou_oferta_em: (l.clicou_oferta_em as string | null) ?? null,
    comprou_em: (l.comprou_em as string | null) ?? null,
    valor_compra: l.valor_compra === null || l.valor_compra === undefined ? null : Number(l.valor_compra),
  }));

  return NextResponse.json({
    inscritos,
    limite: inscritos.length >= LIMITE,
    crm_configurado: Boolean(evento.crm_stage_id),
    origem_configurada: Boolean(evento.crm_origin_id),
  });
}

/**
 * Ações em lote, sempre pedidas pelo painel:
 * - "enviar_crm": cria o lead de quem ainda não está no CRM (etapa e origem do evento);
 * - "aplicar_origem": põe a origem do evento nos leads que já vieram dele.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const evento = await carregarEventoDoDono(db, ownerId, params.id);
  if (!evento) return erro("Evento não encontrado", 404);
  const body = (await req.json().catch(() => null)) as { acao?: unknown } | null;

  if (body?.acao === "aplicar_origem") {
    if (!evento.crm_origin_id) return erro("Escolha e publique a origem do CRM antes", 400);
    const { data } = await db.from("aovivo_inscricoes").select("crm_lead_id").eq("evento_id", evento.id).not("crm_lead_id", "is", null).limit(LIMITE);
    const ids = Array.from(new Set((data ?? []).map((l) => String(l.crm_lead_id))));
    let atualizados = 0;
    for (let i = 0; i < ids.length; i += 300) {
      const lote = ids.slice(i, i + 300);
      const { data: feitos, error } = await db.from("leads").update({ origin_id: evento.crm_origin_id }).in("id", lote).eq("user_id", ownerId).select("id");
      if (error) return erro(error.message);
      atualizados += feitos?.length ?? 0;
    }
    return NextResponse.json({ atualizados });
  }

  if (body?.acao === "enviar_crm") {
    if (!evento.crm_stage_id) return erro("Escolha a etapa do CRM em Integrações e publique antes", 400);
    const [{ data: pendentes }, { data: sessoes }] = await Promise.all([
      db.from("aovivo_inscricoes").select("id, sessao_id, nome, whatsapp, email").eq("evento_id", evento.id).is("crm_lead_id", null).order("created_at").limit(300),
      db.from("aovivo_sessoes").select("id, inicio").eq("evento_id", evento.id),
    ]);
    const inicioPorSessao = new Map((sessoes ?? []).map((s) => [String(s.id), String(s.inicio)]));
    let enviados = 0;
    for (const p of pendentes ?? []) {
      const inicio = inicioPorSessao.get(String(p.sessao_id));
      const leadId = await enviarParaCrm(db, ownerId, evento, {
        nome: String(p.nome ?? ""),
        whatsapp: String(p.whatsapp ?? ""),
        email: (p.email as string | null) ?? null,
        sessaoRotulo: inicio ? rotuloSessao(inicio) : "—",
      });
      if (!leadId) continue;
      await db.from("aovivo_inscricoes").update({ crm_lead_id: leadId }).eq("id", p.id);
      enviados++;
    }
    return NextResponse.json({ enviados, restantes: Math.max(0, (pendentes?.length ?? 0) - enviados) });
  }

  return erro("Ação inválida", 400);
}
