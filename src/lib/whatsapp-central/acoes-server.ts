// Central do WhatsApp: o que o disparo faz no CRM depois que a mensagem sai.
// Mover o lead de etapa e deixar um lembrete no cartão dele.
import { createHash, randomUUID } from "node:crypto";
import { moverLead } from "./ia-server";
import { comNonoDigito, diasComFalha, disparoTemAcoes, falhaDeEntrega, normalizarAcoesDoDisparo, normalizarFiltros } from "./rules";
import type { WaDb } from "./server";
import type { WaDisparoAcoes } from "./types";

export interface DisparoComAcoes {
  id: string;
  nome: string;
  acoes: WaDisparoAcoes;
  /** Etapas do filtro do disparo: quem já saiu delas não é movido. */
  etapasDoFiltro: string[];
  criadoPor: string | null;
  /** Perfil de quem criou o disparo: é quem vê e recebe o lembrete. */
  perfilId: string | null;
}

/** Lê as ações de um disparo. Devolve null quando não há nada a fazer. */
export async function carregarAcoesDoDisparo(db: WaDb, ownerId: string, disparoId: string): Promise<DisparoComAcoes | null> {
  const { data } = await db.from("wa_disparos").select("id, nome, acoes, filtros, criado_por").eq("id", disparoId).eq("owner_id", ownerId).maybeSingle();
  if (!data) return null;
  const acoes = normalizarAcoesDoDisparo(data.acoes);
  if (!disparoTemAcoes(acoes)) return null;
  const criadoPor = (data.criado_por as string | null) ?? null;
  let perfilId: string | null = null;
  if (acoes.lembrete && criadoPor) {
    const { data: perfil } = await db.from("user_profiles").select("id").eq("auth_user_id", criadoPor).eq("owner_id", ownerId).eq("is_active", true).maybeSingle();
    perfilId = perfil ? String(perfil.id) : null;
  }
  return { id: String(data.id), nome: String(data.nome ?? ""), acoes, etapasDoFiltro: normalizarFiltros(data.filtros).stage_ids, criadoPor, perfilId };
}

/** Aplica as ações em um lead. Roda logo depois de a mensagem dele sair. */
export async function aplicarAcoesDoDisparo(db: WaDb, ownerId: string, disparo: DisparoComAcoes, leadId: string, agora: Date): Promise<void> {
  const { acoes } = disparo;
  if (acoes.mover_para_stage_id) {
    const { data: lead } = await db.from("leads").select("stage_id").eq("id", leadId).eq("user_id", ownerId).maybeSingle();
    const etapaAtual = (lead?.stage_id as string | null | undefined) ?? null;
    // Se o disparo filtrou por etapa e o lead já saiu dela (alguém moveu, ele respondeu), fica onde está.
    const aindaNoFiltro = !disparo.etapasDoFiltro.length || (etapaAtual !== null && disparo.etapasDoFiltro.includes(etapaAtual));
    if (lead && aindaNoFiltro && etapaAtual !== acoes.mover_para_stage_id) {
      await moverLead(db, ownerId, leadId, acoes.mover_para_stage_id, `Movido pelo disparo "${disparo.nome}" no WhatsApp`);
    }
  }

  if (acoes.etiqueta) {
    const { data: lead } = await db.from("leads").select("id, pipeline_id, tags").eq("id", leadId).eq("user_id", ownerId).maybeSingle();
    if (lead?.pipeline_id) await etiquetarLead(db, ownerId, { id: String(lead.id), pipeline_id: String(lead.pipeline_id), tags: (lead.tags as string[] | null) ?? [] }, acoes.etiqueta);
  }

  const lembrete = acoes.lembrete;
  if (!lembrete || !disparo.criadoPor || !disparo.perfilId) return;
  const inicio = new Date(lembrete.quando);
  if (inicio.getTime() <= agora.getTime()) return; // a mensagem saiu depois do horário do lembrete
  const marca = createHash("sha256").update(`wa-disparo:${disparo.id}:${leadId}`).digest("hex");
  // Mensagem reenviada (número corrigido) não cria o lembrete de novo.
  const { data: jaExiste } = await db.from("crm_lead_reminders").select("id").eq("google_event_id", `wa-${marca}`).maybeSingle();
  if (jaExiste) return;
  // Um lembrete por lead, no cartão dele. Só o primeiro avisa no horário, para
  // não chegar um aviso por lead ao mesmo tempo.
  const { data: primeiro } = await db.from("wa_disparos").update({ lembrete_avisado: true }).eq("id", disparo.id).eq("lembrete_avisado", false).select("id").maybeSingle();
  const { error } = await db.from("crm_lead_reminders").insert({
    id: randomUUID(),
    lead_id: leadId,
    owner_id: ownerId,
    creator_auth_id: disparo.criadoPor,
    recipient_profile_id: disparo.perfilId,
    title: (primeiro ? `${lembrete.titulo} (leads do disparo "${disparo.nome}")` : lembrete.titulo).slice(0, 240),
    description: `Criado pelo disparo "${disparo.nome}" no WhatsApp.`,
    start_at: inicio.toISOString(),
    end_at: new Date(inicio.getTime() + 30 * 60_000).toISOString(),
    timezone: "America/Fortaleza",
    notice_minutes: 0,
    notify_at: inicio.toISOString(),
    status: "scheduled",
    // Sem evento no Google Agenda: o prefixo avisa o cancelamento para não procurar um.
    google_event_id: `wa-${marca}`,
    payload_hash: marca,
    notified_at: primeiro ? null : agora.toISOString(),
  });
  if (error) console.error("[whatsapp-central/acoes] lembrete", error.message);
}

// ── Mensagem que a Meta não conseguiu entregar ───────────────────────────────

export const ETIQUETA_NAO_ENTREGUE = "WhatsApp não entregue";
export const ETAPA_NUMERO_ERRADO = "Número errado";

/** Acha a etapa "Número errado" do pipeline ou cria no fim dele. */
async function etapaNumeroErrado(db: WaDb, ownerId: string, pipelineId: string): Promise<string | null> {
  const { data: etapas } = await db.from("crm_stages").select("id, name, order_index, is_active").eq("pipeline_id", pipelineId).eq("user_id", ownerId);
  const lista = (etapas ?? []) as { id: string; name: string; order_index: number; is_active: boolean }[];
  const igual = (nome: string) => nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase() === "numero errado";
  const existente = lista.find((e) => e.is_active && igual(e.name));
  if (existente) return existente.id;
  const { data: nova, error } = await db
    .from("crm_stages")
    .insert({ pipeline_id: pipelineId, user_id: ownerId, name: ETAPA_NUMERO_ERRADO, color: "#94a3b8", order_index: Math.max(-1, ...lista.map((e) => e.order_index)) + 1 })
    .select("id")
    .single();
  if (error) console.error("[whatsapp-central/acoes] etapa número errado", error.message);
  return nova ? String(nova.id) : null;
}

/** Põe uma etiqueta do CRM no lead, criando-a no pipeline dele se faltar. */
export async function etiquetarLead(db: WaDb, ownerId: string, lead: { id: string; pipeline_id: string; tags: string[] | null }, nome: string, cor = "#4a8fd4") {
  let { data: tag } = await db.from("crm_pipeline_tags").select("id").eq("pipeline_id", lead.pipeline_id).eq("name", nome).maybeSingle();
  if (!tag) ({ data: tag } = await db.from("crm_pipeline_tags").insert({ pipeline_id: lead.pipeline_id, user_id: ownerId, name: nome, color: cor }).select("id").single());
  if (!tag) return;
  const atuais = lead.tags ?? [];
  if (!atuais.includes(String(tag.id))) await db.from("leads").update({ tags: [...atuais, String(tag.id)] }).eq("id", lead.id);
}

/**
 * A Meta avisou que não entregou. Em ordem:
 * 1. número do CRM sem o nono dígito: corrige e reenvia uma vez (devolve true);
 * 2. primeira falha: etiqueta "WhatsApp não entregue" no lead;
 * 3. falha em dois dias diferentes: lead vai para "Número errado", com nota.
 * Quem já recebeu ou já escreveu tem WhatsApp: nada muda.
 */
export async function tratarNaoEntregue(db: WaDb, mensagemId: string): Promise<boolean> {
  const { data: m } = await db.from("wa_mensagens").select("id, owner_id, contato_id").eq("id", mensagemId).maybeSingle();
  if (!m) return false;
  const ownerId = String(m.owner_id);
  const { data: contato } = await db.from("wa_contatos").select("id, phone, lead_id, last_inbound_at").eq("id", m.contato_id).maybeSingle();
  if (!contato || contato.last_inbound_at) return false;

  const corrigido = comNonoDigito(String(contato.phone));
  if (corrigido !== contato.phone) {
    await db.from("wa_contatos").update({ phone: corrigido }).eq("id", contato.id);
    await db.from("wa_mensagens").update({ status: "fila", agendada_para: new Date().toISOString(), motivo: "Número corrigido com o nono dígito: reenviando", provedor_msg_id: null, erro_codigo: null }).eq("id", mensagemId);
    return true;
  }
  if (!contato.lead_id) return false;

  const { data: historico } = await db.from("wa_mensagens").select("status, motivo, erro_codigo, enviada_em, created_at").eq("contato_id", contato.id).eq("direcao", "saida").limit(500);
  const linhas = (historico ?? []) as { status: string; motivo: string | null; erro_codigo: number | null; enviada_em: string | null; created_at: string }[];
  if (linhas.some((l) => l.status === "entregue" || l.status === "lida")) return false;
  const dias = diasComFalha(linhas.filter((l) => l.status === "falhou" && falhaDeEntrega(l.erro_codigo, l.motivo)).map((l) => l.enviada_em ?? l.created_at));

  const { data: lead } = await db.from("leads").select("id, pipeline_id, stage_id, tags").eq("id", contato.lead_id).eq("user_id", ownerId).maybeSingle();
  if (!lead?.pipeline_id) return false;
  await etiquetarLead(db, ownerId, { id: String(lead.id), pipeline_id: String(lead.pipeline_id), tags: (lead.tags as string[] | null) ?? [] }, ETIQUETA_NAO_ENTREGUE, "#f59e0b");
  if (dias < 2) return false;

  const etapaId = await etapaNumeroErrado(db, ownerId, String(lead.pipeline_id));
  if (!etapaId || lead.stage_id === etapaId) return false;
  const nota = `O WhatsApp não entregou mensagens para ${contato.phone} em ${dias} dias diferentes. O número provavelmente não tem WhatsApp ou foi digitado errado.`;
  if (await moverLead(db, ownerId, String(lead.id), etapaId, "WhatsApp não entregue em dois dias: número errado")) {
    await db.from("crm_lead_notes").insert({ lead_id: lead.id, owner_id: ownerId, author_name: "Central do WhatsApp", body: nota });
  }
  return false;
}

// ── Depois do disparo: mover quem recebeu ────────────────────────────────────

/** Move para uma etapa os leads que receberam o disparo. Quem já saiu da etapa filtrada fica onde está. */
export async function moverQuemRecebeu(db: WaDb, ownerId: string, disparoId: string, stageId: string): Promise<{ movidos: number; ja_estavam: number; fora_da_etapa: number; sem_lead: number }> {
  const r = { movidos: 0, ja_estavam: 0, fora_da_etapa: 0, sem_lead: 0 };
  const { data: disparo } = await db.from("wa_disparos").select("nome, filtros").eq("id", disparoId).eq("owner_id", ownerId).maybeSingle();
  if (!disparo) return r;
  const etapasDoFiltro = normalizarFiltros(disparo.filtros).stage_ids;
  const { data: mensagens } = await db.from("wa_mensagens").select("wa_contatos(lead_id)").eq("disparo_id", disparoId).in("status", ["enviada", "entregue", "lida"]).limit(20000);
  const leadIds = Array.from(new Set(((mensagens ?? []) as unknown as { wa_contatos: { lead_id: string | null } | { lead_id: string | null }[] | null }[]).map((m) => (Array.isArray(m.wa_contatos) ? m.wa_contatos[0] : m.wa_contatos)?.lead_id ?? null)));
  r.sem_lead = leadIds.filter((id) => !id).length;
  const ids = leadIds.filter((id): id is string => Boolean(id));
  const etapaDe = new Map<string, string | null>();
  for (let i = 0; i < ids.length; i += 300) {
    const { data } = await db.from("leads").select("id, stage_id").eq("user_id", ownerId).in("id", ids.slice(i, i + 300));
    for (const l of data ?? []) etapaDe.set(String(l.id), (l.stage_id as string | null) ?? null);
  }
  const mover: string[] = [];
  for (const id of ids) {
    const atual = etapaDe.get(id);
    if (atual === undefined) r.sem_lead++;
    else if (atual === stageId) r.ja_estavam++;
    else if (etapasDoFiltro.length && (atual === null || !etapasDoFiltro.includes(atual))) r.fora_da_etapa++;
    else mover.push(id);
  }
  const nota = `Recebeu o disparo "${String(disparo.nome ?? "")}" no WhatsApp`;
  for (let i = 0; i < mover.length; i += 6) {
    const feitos = await Promise.all(mover.slice(i, i + 6).map((id) => moverLead(db, ownerId, id, stageId, nota).catch(() => false)));
    r.movidos += feitos.filter(Boolean).length;
  }
  return r;
}

// ── Disparo com objetivo: o contato entra na linha do produto ────────────────

/**
 * O disparo aponta para um produto: quem recebeu passa a ser atendido pela IA na
 * linha dele, em qualquer etapa do CRM. Uma conversa antiga da IA com este contato
 * (encerrada ou em nutrição) recomeça, e a resposta dele sobre o produto zera.
 * `cache` guarda o produto de cada disparo durante a rodada.
 */
export async function porNaLinhaDoDisparo(db: WaDb, ownerId: string, disparoId: string, contatoId: string, cache: Map<string, string | null>): Promise<void> {
  if (!cache.has(disparoId)) {
    const { data } = await db.from("wa_disparos").select("produto_id").eq("id", disparoId).eq("owner_id", ownerId).maybeSingle();
    cache.set(disparoId, (data?.produto_id as string | null | undefined) ?? null);
  }
  const produtoId = cache.get(disparoId);
  if (!produtoId) return;
  const { data: contato } = await db.from("wa_contatos").select("ia_ficha, ia_estado, assumido_por").eq("id", contatoId).maybeSingle();
  if (!contato) return;
  const ficha = (contato.ia_ficha && typeof contato.ia_ficha === "object" ? contato.ia_ficha : {}) as Record<string, unknown>;
  await db
    .from("wa_contatos")
    .update({ ia_produto_id: produtoId, ia_ficha: { ...ficha, aceita_produto: "desconhecido" }, ...(contato.ia_estado === "transferida" || contato.ia_estado === "nutricao" ? { ia_estado: null } : {}) })
    .eq("id", contatoId);
}
