import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { COMMERCIAL_LONG_TEXT_MIN_LENGTH, calculateCommercialScore, cleanCommercialBrokerName, findCommercialBrokerByName, isCommercialAnswerValid, isValidCommercialBrokerName } from "@/lib/clientes/commercial-intelligence";
import { brokerCommercialAccounts, resolveCurrentCommercialCollection } from "@/lib/clientes/commercial-current-collection";
import { commercialQuestionPath } from "@/lib/clientes/commercial-question-logic";
import { notifyCommercialAnalysisResponse } from "@/lib/notifications/marketing-alerts";
import type { CommercialDevelopment } from "@/types/commercial-intelligence";
import type { FormStep, LogicRule } from "@/types";

type Context = { params: Promise<{ slug: string }> };

const NO_CAMPAIGNS = "Nenhuma campanha esteve ativa e gerou leads nos últimos 7 dias. Quando houver, ela aparece aqui.";

async function resolveForm(supabase: ReturnType<typeof createAdminSupabaseClient>, slug: string) {
  const { data: direct } = await supabase.from("commercial_collections").select("client_id").eq("slug", slug).eq("status", "published").maybeSingle();
  const { data: settings } = direct ? { data: direct } : await supabase.from("commercial_intelligence_settings").select("client_id").eq("public_slug", slug).eq("is_active", true).maybeSingle();
  return settings ? resolveCurrentCommercialCollection(supabase, settings.client_id) : null;
}

function developmentsForBroker(accountIds: string[], developments: CommercialDevelopment[], broker: { meta_account_ids?: string[] | null }) {
  const allowed = brokerCommercialAccounts(broker.meta_account_ids, accountIds);
  return developments.filter((development) => development.platformAccountIds?.some((accountId) => allowed.includes(accountId)));
}

function unavailable(error: unknown) {
  console.error("[commercial-collections] falha ao carregar as campanhas", error);
  return NextResponse.json({ error: "Não foi possível carregar as campanhas agora. Tente de novo em instantes." }, { status: 503 });
}

export async function GET(_request: NextRequest, context: Context) {
  const { slug } = await context.params;
  const supabase = createAdminSupabaseClient();
  let form: Awaited<ReturnType<typeof resolveForm>>;
  try { form = await resolveForm(supabase, slug); } catch (error) { return unavailable(error); }
  if (!form) return NextResponse.json({ error: "Coleta não encontrada ou encerrada" }, { status: 404 });
  const { collection, developments, accountIds } = form;
  if (!developments.length) return NextResponse.json({ error: NO_CAMPAIGNS }, { status: 404 });
  const { data: brokers } = await supabase.from("commercial_brokers").select("id,name,meta_account_ids").eq("client_id", collection.client_id).eq("is_active", true).order("name");
  return NextResponse.json({
    collection: {
      id: collection.id, name: collection.name, period_start: collection.period_start, period_end: collection.period_end,
      developments,
      questions: (collection.meta_snapshot as { questions?: FormStep[] })?.questions ?? [],
      logicRules: (collection.meta_snapshot as { logic_rules?: LogicRule[] })?.logic_rules ?? [],
      clientName: Array.isArray(collection.agency_clients) ? collection.agency_clients[0]?.name : (collection.agency_clients as { name?: string } | null)?.name,
    },
    brokers: (brokers ?? []).map((broker) => ({ id: broker.id, name: broker.name, developmentNames: developmentsForBroker(accountIds, developments, broker).map((development) => development.name) })).filter((broker) => broker.developmentNames.length),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: NextRequest, context: Context) {
  const { slug } = await context.params;
  const supabase = createAdminSupabaseClient();
  const body = await request.json().catch(() => null) as { action?: "skip"; broker_id?: string; broker_name?: string; development_name?: string; answers?: Record<string, unknown>; respondent_key?: string } | null;
  const typedName = cleanCommercialBrokerName(body?.broker_name);
  if (!body || (!body.broker_id && !typedName) || !body.development_name || (body.action !== "skip" && !body.answers)) return NextResponse.json({ error: "Resposta incompleta" }, { status: 400 });
  if (!body.broker_id && !isValidCommercialBrokerName(typedName)) return NextResponse.json({ error: "Digite seu nome completo" }, { status: 400 });

  let form: Awaited<ReturnType<typeof resolveForm>>;
  try { form = await resolveForm(supabase, slug); } catch (error) { return unavailable(error); }
  if (!form) return NextResponse.json({ error: "Coleta encerrada" }, { status: 410 });
  const { collection, developments, accountIds } = form;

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
  const brokerForCheck = broker ?? { meta_account_ids: [] };
  if (!developmentsForBroker(accountIds, developments, brokerForCheck).some((item) => item.name === body.development_name)) return NextResponse.json({ error: "Empreendimento inválido para este corretor" }, { status: 400 });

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
