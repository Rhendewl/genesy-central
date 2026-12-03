import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { COMMERCIAL_LONG_TEXT_MIN_LENGTH, calculateCommercialScore, cleanCommercialBrokerName, filterLeadGenerationDevelopments, findCommercialBrokerByName, isCommercialAnswerValid, isValidCommercialBrokerName } from "@/lib/clientes/commercial-intelligence";
import { commercialQuestionPath } from "@/lib/clientes/commercial-question-logic";
import { notifyCommercialAnalysisResponse } from "@/lib/notifications/marketing-alerts";
import type { CommercialDevelopment } from "@/types/commercial-intelligence";
import type { FormStep, LogicRule } from "@/types";

type Context = { params: Promise<{ slug: string }> };

async function resolveCollection(supabase: ReturnType<typeof createAdminSupabaseClient>, slug: string) {
  const fields = "id,user_id,client_id,name,slug,period_start,period_end,status,developments,meta_snapshot,agency_clients(name)";
  const { data: direct } = await supabase.from("commercial_collections").select(fields).eq("slug", slug).eq("status", "published").maybeSingle();
  if (direct) return direct;
  const { data: settings } = await supabase.from("commercial_intelligence_settings").select("client_id").eq("public_slug", slug).eq("is_active", true).maybeSingle();
  if (!settings) return null;
  const { data } = await supabase.from("commercial_collections").select(fields).eq("client_id", settings.client_id).eq("status", "published").order("period_end", { ascending: false }).limit(1).maybeSingle();
  return data;
}

async function getEligibleDevelopments(supabase: ReturnType<typeof createAdminSupabaseClient>, collection: { developments: unknown }) {
  const developments = collection.developments as CommercialDevelopment[];
  const campaignIds = Array.from(new Set(developments.flatMap((development) => development.campaignIds)));
  const { data: campaigns } = campaignIds.length
    ? await supabase.from("campaigns").select("id,objective,platform_account_id").in("id", campaignIds)
    : { data: [] };
  const accountByCampaign = new Map((campaigns ?? []).map((campaign) => [campaign.id, campaign.platform_account_id as string | null]));
  return filterLeadGenerationDevelopments(developments, new Map((campaigns ?? []).map((campaign) => [campaign.id, campaign.objective]))).map((development) => ({
    ...development,
    platformAccountIds: development.platformAccountIds?.length
      ? development.platformAccountIds
      : Array.from(new Set(development.campaignIds.flatMap((campaignId) => accountByCampaign.get(campaignId) ? [accountByCampaign.get(campaignId)!] : []))),
  }));
}

function developmentsForBroker(collection: { meta_snapshot: unknown }, developments: CommercialDevelopment[], broker: { id: string; meta_account_ids?: string[] | null }) {
  const snapshot = (collection.meta_snapshot ?? {}) as Record<string, unknown>;
  const brokerAccounts = (snapshot.broker_account_ids ?? {}) as Record<string, string[]>;
  const defaultAccounts = (snapshot.accounts ?? []) as string[];
  const accountIds = brokerAccounts[broker.id]?.length
    ? brokerAccounts[broker.id]
    : broker.meta_account_ids?.length ? broker.meta_account_ids : defaultAccounts;
  return developments.filter((development) => !accountIds.length || development.platformAccountIds?.some((accountId) => accountIds.includes(accountId)));
}

export async function GET(_request: NextRequest, context: Context) {
  const { slug } = await context.params;
  const supabase = createAdminSupabaseClient();
  const collection = await resolveCollection(supabase, slug);
  if (!collection) return NextResponse.json({ error: "Coleta não encontrada ou encerrada" }, { status: 404 });
  const developments = await getEligibleDevelopments(supabase, collection);
  if (!developments.length) return NextResponse.json({ error: "Nenhuma campanha de captação com leads está disponível nesta coleta" }, { status: 404 });
  const { data: brokers } = await supabase.from("commercial_brokers").select("id,name,meta_account_ids").eq("client_id", collection.client_id).eq("is_active", true).order("name");
  return NextResponse.json({
    collection: {
      id: collection.id, name: collection.name, period_start: collection.period_start, period_end: collection.period_end,
      developments,
      questions: (collection.meta_snapshot as { questions?: FormStep[] })?.questions ?? [],
      logicRules: (collection.meta_snapshot as { logic_rules?: LogicRule[] })?.logic_rules ?? [],
      clientName: Array.isArray(collection.agency_clients) ? collection.agency_clients[0]?.name : (collection.agency_clients as { name?: string } | null)?.name,
    },
    brokers: (brokers ?? []).map((broker) => ({ id: broker.id, name: broker.name, developmentNames: developmentsForBroker(collection, developments, broker).map((development) => development.name) })).filter((broker) => broker.developmentNames.length),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: NextRequest, context: Context) {
  const { slug } = await context.params;
  const supabase = createAdminSupabaseClient();
  const body = await request.json().catch(() => null) as { action?: "skip"; broker_id?: string; broker_name?: string; development_name?: string; answers?: Record<string, unknown>; respondent_key?: string } | null;
  const typedName = cleanCommercialBrokerName(body?.broker_name);
  if (!body || (!body.broker_id && !typedName) || !body.development_name || (body.action !== "skip" && !body.answers)) return NextResponse.json({ error: "Resposta incompleta" }, { status: 400 });
  if (!body.broker_id && !isValidCommercialBrokerName(typedName)) return NextResponse.json({ error: "Digite seu nome completo" }, { status: 400 });

  const collection = await resolveCollection(supabase, slug);
  if (!collection || collection.status !== "published") return NextResponse.json({ error: "Coleta encerrada" }, { status: 410 });
  const developments = await getEligibleDevelopments(supabase, collection);

  // Corretor: pelo id lembrado no aparelho, pelo nome digitado (mesmo nome = mesma pessoa) ou novo, criado na primeira resposta.
  const { data: clientBrokers } = await supabase.from("commercial_brokers").select("id,name,meta_account_ids,is_active").eq("client_id", collection.client_id);
  const knownBrokers = clientBrokers ?? [];
  let broker: { id: string; name: string; meta_account_ids: string[] | null; is_active: boolean } | undefined = body.broker_id
    ? knownBrokers.find((item) => item.id === body.broker_id && item.is_active)
    : undefined;
  if (!broker && typedName) {
    broker = findCommercialBrokerByName(knownBrokers.filter((item) => item.is_active), typedName)
      ?? findCommercialBrokerByName(knownBrokers.filter((item) => !item.is_active), typedName);
  }
  if (!broker && !isValidCommercialBrokerName(typedName)) return NextResponse.json({ error: "Corretor inválido" }, { status: 400 });
  const brokerForCheck = broker ?? { id: "", meta_account_ids: [] };
  if (!developmentsForBroker(collection, developments, brokerForCheck).some((item) => item.name === body.development_name)) return NextResponse.json({ error: "Empreendimento inválido para este corretor" }, { status: 400 });

  let answeredPath: FormStep[] = [];
  let sanitizedAnswers: Record<string, unknown> = {};
  if (body.action !== "skip") {
    const answers = body.answers ?? {};
    const questions = ((collection.meta_snapshot as { questions?: FormStep[] })?.questions ?? []);
    const logicRules = ((collection.meta_snapshot as { logic_rules?: LogicRule[] })?.logic_rules ?? []);
    answeredPath = commercialQuestionPath(questions, logicRules, answers);
    const invalid = answeredPath.find((question) => !isCommercialAnswerValid(question, answers[question.id]));
    if (invalid?.type === "long_text") return NextResponse.json({ error: `Escreva pelo menos ${COMMERCIAL_LONG_TEXT_MIN_LENGTH} caracteres em: ${invalid.title}` }, { status: 400 });
    if (invalid) return NextResponse.json({ error: `Responda: ${invalid.title}` }, { status: 400 });
    sanitizedAnswers = Object.fromEntries(answeredPath
      .filter((question) => Object.prototype.hasOwnProperty.call(answers, question.id))
      .map((question) => [question.id, answers[question.id]]));
  }

  if (broker && !broker.is_active) {
    const { error } = await supabase.from("commercial_brokers").update({ is_active: true }).eq("id", broker.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (!broker) {
    const { data: created, error } = await supabase.from("commercial_brokers").insert({
      user_id: collection.user_id,
      client_id: collection.client_id,
      name: typedName,
      email: null,
      phone: null,
      meta_account_ids: [],
      is_active: true,
      self_registered: true,
    }).select("id,name,meta_account_ids,is_active").single();
    if (error || !created) return NextResponse.json({ error: error?.message ?? "Não foi possível registrar seu nome" }, { status: 400 });
    broker = created;
  }
  const brokerPayload = { id: broker.id, name: broker.name };

  if (body.action === "skip") {
    const { error } = await supabase.from("commercial_collection_skips").upsert({
      user_id: collection.user_id,
      collection_id: collection.id,
      broker_id: broker.id,
      development_name: body.development_name,
    }, { onConflict: "collection_id,broker_id,development_name" });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await supabase.from("commercial_responses").delete().eq("collection_id", collection.id).eq("broker_id", broker.id).eq("development_name", body.development_name);
    return NextResponse.json({ skipped: true, broker: brokerPayload });
  }

  const score = calculateCommercialScore(answeredPath, sanitizedAnswers);
  const objectionQuestion = answeredPath.find((question) => /obje[cç][aã]o|barreira|dificuldade|sinal/i.test(`${question.id} ${question.title}`));
  const objectionValue = objectionQuestion ? sanitizedAnswers[objectionQuestion.id] : null;
  const objection = typeof objectionValue === "string" && objectionValue.trim() ? objectionValue.trim().slice(0, 300) : null;

  const { data, error } = await supabase.from("commercial_responses").upsert({
    user_id: collection.user_id, collection_id: collection.id, broker_id: broker.id,
    development_name: body.development_name, answers: sanitizedAnswers, score, objection,
    respondent_key: body.respondent_key?.slice(0, 100) || null, completed_at: new Date().toISOString(),
  }, { onConflict: "collection_id,broker_id,development_name" }).select("id,completed_at").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await supabase.from("commercial_collection_skips").delete().eq("collection_id", collection.id).eq("broker_id", broker.id).eq("development_name", body.development_name);
  const clientName = Array.isArray(collection.agency_clients)
    ? collection.agency_clients[0]?.name
    : (collection.agency_clients as { name?: string } | null)?.name;
  try {
    await notifyCommercialAnalysisResponse(supabase, {
      ownerUserId: collection.user_id,
      responseId: data.id,
      completedAt: data.completed_at,
      brokerName: broker.name,
      clientName: clientName ?? "Cliente",
      clientId: collection.client_id,
      developmentName: body.development_name,
    });
  } catch (notificationError) {
    console.error("[commercial-collections] resposta salva, mas a notificação falhou", notificationError);
  }
  return NextResponse.json({ response_id: data.id, broker: brokerPayload });
}
