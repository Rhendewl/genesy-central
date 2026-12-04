import { NextRequest, NextResponse } from "next/server";
import { normalizarIaConfig, pendenciasDaIa } from "@/lib/whatsapp-central/ia";
import { IA_MODELO, carregarIa, iaTemChave } from "@/lib/whatsapp-central/ia-server";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

async function numeros(db: Parameters<typeof carregarIa>[0], ownerId: string) {
  const conta = async (estado: string) => (await db.from("wa_contatos").select("id", { count: "exact", head: true }).eq("owner_id", ownerId).eq("ia_estado", estado)).count ?? 0;
  const [ativa, nutricao, transferida] = await Promise.all([conta("ativa"), conta("nutricao"), conta("transferida")]);
  return { em_qualificacao: ativa, em_nutricao: nutricao, com_pessoa: transferida };
}

/** Configuração do atendimento por IA e o que falta para ligar. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const config = await carregarIa(auth.db, auth.ownerId);
  return NextResponse.json({ config, pendencias: pendenciasDaIa(config, { temChave: iaTemChave() }), tem_chave: iaTemChave(), modelo: IA_MODELO(), numeros: await numeros(auth.db, auth.ownerId) });
}

export async function PUT(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return erro("Dados inválidos", 400);
  const config = normalizarIaConfig(body);

  // As etapas precisam ser do CRM desta conta e não podem ser de venda ganha ou perdida.
  const ids = Array.from(new Set([...config.stage_ids, config.stage_em_contato_id, config.stage_qualificado_id, config.stage_nutricao_id].filter((x): x is string => Boolean(x))));
  if (ids.length) {
    const { data } = await db.from("crm_stages").select("id, is_won, is_lost").eq("user_id", ownerId).eq("is_active", true).in("id", ids);
    const validas = new Map((data ?? []).map((s) => [String(s.id), s]));
    if (ids.some((id) => !validas.has(id))) return erro("Uma das etapas escolhidas não existe mais no CRM", 400);
    const destino = [config.stage_em_contato_id, config.stage_qualificado_id, config.stage_nutricao_id].filter((x): x is string => Boolean(x));
    if (destino.some((id) => validas.get(id)?.is_won || validas.get(id)?.is_lost)) return erro("A IA não move leads para etapas de venda ganha ou perdida", 400);
  }
  const pendencias = pendenciasDaIa(config, { temChave: iaTemChave() });
  if (config.ativa && pendencias.length) return erro(`Para ligar, falta: ${pendencias.join(" ")}`, 400);

  const { error } = await db.from("wa_ia_config").upsert({ owner_id: ownerId, ...config, updated_at: new Date().toISOString() }, { onConflict: "owner_id" });
  if (error) return erro(error.message);
  if (!config.ativa) await db.from("wa_contatos").update({ ia_pendente_desde: null }).eq("owner_id", ownerId).not("ia_pendente_desde", "is", null);
  return NextResponse.json({ config, pendencias });
}
