import { NextRequest, NextResponse } from "next/server";
import { lerAutomacao, sincronizarModelosDosPassos } from "@/lib/whatsapp-central/automacoes-server";
import { AUTOMACOES_PRONTAS, normalizarPassos } from "@/lib/whatsapp-central/rules";
import { AUTOMACAO_COLUNAS, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

/** Automações com os números de cada uma e a situação dos modelos dos passos. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const { data, error } = await db.from("wa_automacoes").select(AUTOMACAO_COLUNAS).eq("owner_id", ownerId).order("created_at", { ascending: false });
  if (error) return erro(error.message);
  const ids = (data ?? []).map((a) => String(a.id));
  const metricas = new Map(ids.map((id) => [id, { entraram: 0, concluiram: 0, responderam: 0, envios: 0, falhas: 0 }]));
  const modeloIds = (data ?? []).flatMap((a) => normalizarPassos(a.passos).map((p) => p.modelo_id)).filter((id): id is string => Boolean(id));
  const [execs, mensagens, modelos] = await Promise.all([
    ids.length ? db.from("wa_execucoes").select("automacao_id, status").in("automacao_id", ids).limit(50000) : { data: [] },
    ids.length ? db.from("wa_mensagens").select("automacao_id, status").in("automacao_id", ids).in("status", ["simulada", "enviada", "entregue", "lida", "falhou"]).limit(50000) : { data: [] },
    modeloIds.length ? db.from("wa_modelos").select("id, status, motivo_recusa").in("id", modeloIds) : { data: [] },
  ]);
  for (const e of execs.data ?? []) {
    const m = metricas.get(String(e.automacao_id));
    if (!m) continue;
    m.entraram++;
    if (e.status === "concluida") m.concluiram++;
    if (e.status === "respondeu") m.responderam++;
  }
  for (const msg of mensagens.data ?? []) {
    const m = metricas.get(String(msg.automacao_id));
    if (!m) continue;
    if (msg.status === "falhou") m.falhas++;
    else m.envios++;
  }
  const statusModelo = Object.fromEntries((modelos.data ?? []).map((m) => [String(m.id), { status: m.status, motivo_recusa: m.motivo_recusa }]));
  return NextResponse.json({ automacoes: (data ?? []).map((a) => ({ ...a, passos: normalizarPassos(a.passos), metricas: metricas.get(String(a.id)) })), modelos: statusModelo });
}

/** Cria em rascunho, em branco ou a partir de uma das automações prontas. */
export async function POST(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  const pronta = AUTOMACOES_PRONTAS.find((p) => p.chave === body.pronta);
  const dados = lerAutomacao(
    pronta
      ? { nome: pronta.nome, gatilho_tipo: pronta.gatilho_tipo, gatilho_config: pronta.gatilho_config, passos: pronta.passos.map((p, i) => ({ ...p, id: `p${i + 1}` })) }
      : { nome: body.nome ?? "Nova automação", gatilho_tipo: body.gatilho_tipo ?? "lead_novo", gatilho_config: body.gatilho_config ?? {}, passos: body.passos ?? [{ id: "p1", corpo: "", atraso_minutos: 0 }] },
  );
  if (!dados) return erro("Gatilho desconhecido", 400);
  try {
    const passos = await sincronizarModelosDosPassos(db, ownerId, dados);
    const { data, error } = await db.from("wa_automacoes").insert({ owner_id: ownerId, ...dados, passos, status: "rascunho" }).select(AUTOMACAO_COLUNAS).single();
    if (error) return erro(error.message);
    return NextResponse.json({ automacao: { ...data, passos } });
  } catch (e) {
    return erro(e instanceof Error ? e.message : "Não foi possível criar a automação");
  }
}
