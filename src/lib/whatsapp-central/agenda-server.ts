// Central do WhatsApp — agenda de reuniões da IA: conexões com o Google,
// consulta do que está ocupado e criação do evento com Meet.
import { randomUUID } from "node:crypto";
import { decryptToken, encryptToken } from "@/lib/crypto";
import { refreshAccessToken } from "@/lib/google-calendar/google-oauth-service";
import {
  chaveDoHorario, horariosEmTexto, horariosLivres, normalizarAgendaConfig, quandoLegivel,
  type ContextoDeReuniao, type Horario, type Ocupado, type WaAgendaConfig,
} from "./agenda";
import { agendaDoProduto, type WaIaProduto } from "./produtos";
import type { WaDb } from "./server";

const API = "https://www.googleapis.com/calendar/v3";
const FUSO = "America/Fortaleza";
export const AGENDA_COLUNAS = "id, nome, google_email, recebe_reunioes, erro, created_at";

interface AgendaLinha { id: string; owner_id: string; nome: string; google_email: string; access_token: string; refresh_token: string; token_expires_at: string | null; recebe_reunioes: boolean; erro: string | null }

export async function carregarAgendaConfig(db: WaDb, ownerId: string): Promise<WaAgendaConfig> {
  const { data } = await db.from("wa_agenda_config").select("*").eq("owner_id", ownerId).maybeSingle();
  return normalizarAgendaConfig(data ?? {});
}

/** Token válido da agenda, renovando se venceu. Marca a conexão com erro se o Google recusar. */
async function tokenDa(db: WaDb, agenda: AgendaLinha): Promise<string | null> {
  const vence = agenda.token_expires_at ? new Date(agenda.token_expires_at).getTime() : 0;
  if (vence - 5 * 60_000 > Date.now()) return decryptToken(agenda.access_token);
  try {
    const novo = await refreshAccessToken(decryptToken(agenda.refresh_token));
    await db.from("wa_agendas").update({ access_token: encryptToken(novo.access_token), token_expires_at: novo.expires_at, erro: null }).eq("id", agenda.id);
    return novo.access_token;
  } catch (e) {
    console.error("[whatsapp-central/agenda] token", agenda.google_email, e instanceof Error ? e.message : e);
    await db.from("wa_agendas").update({ erro: "O Google recusou o acesso. Conecte esta agenda de novo." }).eq("id", agenda.id);
    return null;
  }
}

/** O que está ocupado na agenda principal da conta, no período. */
async function ocupadosNoGoogle(token: string, de: Date, ate: Date): Promise<Ocupado[] | null> {
  const res = await fetch(`${API}/freeBusy`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ timeMin: de.toISOString(), timeMax: ate.toISOString(), timeZone: FUSO, items: [{ id: "primary" }] }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!res?.ok) return null;
  const json = (await res.json()) as { calendars?: { primary?: { busy?: { start: string; end: string }[] } } };
  return (json.calendars?.primary?.busy ?? []).map((b) => ({ inicio: new Date(b.start), fim: new Date(b.end) }));
}

export interface Disponibilidade {
  config: WaAgendaConfig;
  /** Horário livre → agenda que vai receber (a primeira que estiver livre). */
  porChave: Map<string, { horario: Horario; agenda: AgendaLinha }>;
  livres: Horario[];
  /** Nomes de quem atende, para a IA dizer. */
  com: string;
  /** Agendas que não responderam (token recusado ou Google fora do ar). */
  falhas: string[];
  /** Produto a que esta agenda pertence (null = reunião do serviço mensal). */
  produtoId: string | null;
}

/**
 * Junta as agendas que recebem reunião: um horário está livre se alguma delas estiver.
 * Com um produto, valem as regras de horário dele e, se ele apontar uma, só a agenda dele.
 */
export async function disponibilidade(db: WaDb, ownerId: string, agora: Date, produto: WaIaProduto | null = null): Promise<Disponibilidade> {
  const config = produto ? agendaDoProduto(produto) : await carregarAgendaConfig(db, ownerId);
  const vazia: Disponibilidade = { config, porChave: new Map(), livres: [], com: "", falhas: [], produtoId: produto?.id ?? null };
  const consulta = db.from("wa_agendas").select("*").eq("owner_id", ownerId);
  const { data } = await (produto?.agenda_id ? consulta.eq("id", produto.agenda_id) : consulta.eq("recebe_reunioes", true)).order("created_at", { ascending: true });
  const agendas = (data ?? []) as AgendaLinha[];
  if (!agendas.length) return vazia;
  const ate = new Date(agora.getTime() + 11 * 86_400_000);
  // Reuniões já marcadas pela plataforma contam como ocupado mesmo se o evento sumir do Google.
  const { data: marcadas } = await db.from("wa_reunioes").select("agenda_id, inicio, fim").eq("owner_id", ownerId).eq("status", "marcada").gte("fim", agora.toISOString());
  const nossas = (marcadas ?? []) as { agenda_id: string | null; inicio: string; fim: string }[];

  const porChave = new Map<string, { horario: Horario; agenda: AgendaLinha }>();
  const falhas: string[] = [];
  for (const agenda of agendas) {
    const token = await tokenDa(db, agenda);
    const ocupados = token ? await ocupadosNoGoogle(token, agora, ate) : null;
    if (!ocupados) {
      falhas.push(agenda.nome || agenda.google_email);
      continue;
    }
    const todos = [...ocupados, ...nossas.filter((r) => r.agenda_id === agenda.id).map((r) => ({ inicio: new Date(r.inicio), fim: new Date(r.fim) }))];
    for (const h of horariosLivres(config, agora, todos)) if (!porChave.has(h.chave)) porChave.set(h.chave, { horario: h, agenda });
  }
  const livres = Array.from(porChave.values()).map((v) => v.horario).sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const nomes = Array.from(new Set(Array.from(porChave.values()).map((v) => v.agenda.nome.trim()).filter(Boolean)));
  return { config, porChave, livres, com: nomes.length === 1 ? nomes[0] : "", falhas, produtoId: produto?.id ?? null };
}

/** O que a IA precisa saber sobre reunião nesta conversa. Null: a agenda está desligada. */
export async function contextoDeReuniao(db: WaDb, ownerId: string, contatoId: string | null, agora: Date, produto: WaIaProduto | null = null): Promise<{ contexto: ContextoDeReuniao; disponivel: Disponibilidade } | null> {
  const disponivel = await disponibilidade(db, ownerId, agora, produto);
  if (!disponivel.config.ativa) return null;
  let marcada: string | null = null;
  if (contatoId) {
    const { data } = await db.from("wa_reunioes").select("inicio").eq("contato_id", contatoId).eq("status", "marcada").gte("inicio", agora.toISOString()).order("inicio").limit(1).maybeSingle();
    if (data) marcada = quandoLegivel(new Date(String(data.inicio)));
  }
  return {
    disponivel,
    contexto: { com: disponivel.com, minutos: disponivel.config.reuniao_minutos, endereco: disponivel.config.endereco_presencial, horarios: horariosEmTexto(disponivel.livres), marcada, produto: produto?.nome ?? null },
  };
}

export interface PedidoDeReuniao { inicio: string; formato: "meet" | "presencial"; email: string | null }
export interface ReuniaoMarcada { id: string; inicio: Date; quando: string; formato: "meet" | "presencial"; meet_url: string | null; evento_url: string | null; com: string }

/**
 * Marca a reunião: confere se o horário ainda está livre, cria o evento (com Meet,
 * resumo do lead e link do cartão no CRM) e registra em wa_reunioes.
 * Devolve null se o horário não vale mais ou se o Google recusar.
 */
export async function marcarReuniao(
  db: WaDb,
  ownerId: string,
  disponivel: Disponibilidade,
  pedido: PedidoDeReuniao,
  quem: { contatoId: string; leadId: string | null; nome: string; telefone: string; resumo: string; ficha: [string, string][] },
): Promise<ReuniaoMarcada | null> {
  const chave = chaveDoHorario(pedido.inicio);
  const vaga = chave ? disponivel.porChave.get(chave) : undefined;
  if (!vaga) return null;
  const { horario, agenda } = vaga;
  const token = await tokenDa(db, agenda);
  if (!token) return null;
  const { config } = disponivel;
  const origem = (process.env.NEXT_PUBLIC_APP_URL ?? "https://dash.genesycompany.com").replace(/\/$/, "");
  const descricao = [
    quem.resumo,
    quem.ficha.map(([rotulo, valor]) => `${rotulo}: ${valor}`).join("\n"),
    `WhatsApp: ${quem.telefone}`,
    quem.leadId ? `Lead no CRM Genesy: ${origem}/crm?lead=${quem.leadId}` : "",
    `Conversa: ${origem}/whatsapp?aba=conversas&contato=${quem.contatoId}`,
  ].filter(Boolean).join("\n\n");
  const evento: Record<string, unknown> = {
    summary: `${config.titulo}: ${quem.nome}`.slice(0, 200),
    description: descricao,
    start: { dateTime: horario.inicio.toISOString(), timeZone: FUSO },
    end: { dateTime: horario.fim.toISOString(), timeZone: FUSO },
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 60 }, { method: "popup", minutes: 10 }] },
  };
  if (pedido.email) evento.attendees = [{ email: pedido.email }];
  if (pedido.formato === "presencial") evento.location = config.endereco_presencial || undefined;
  else evento.conferenceData = { createRequest: { requestId: randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } };

  const res = await fetch(`${API}/calendars/primary/events?conferenceDataVersion=1&sendUpdates=${pedido.email ? "all" : "none"}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(evento),
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  if (!res?.ok) {
    console.error("[whatsapp-central/agenda] evento", res?.status, res ? (await res.text().catch(() => "")).slice(0, 300) : "sem resposta");
    return null;
  }
  const criado = (await res.json()) as { id?: string; htmlLink?: string; hangoutLink?: string };
  const { data: linha, error } = await db
    .from("wa_reunioes")
    .insert({ owner_id: ownerId, contato_id: quem.contatoId, lead_id: quem.leadId, agenda_id: agenda.id, inicio: horario.inicio.toISOString(), fim: horario.fim.toISOString(), formato: pedido.formato, produto_id: disponivel.produtoId, google_event_id: criado.id ?? null, google_event_url: criado.htmlLink ?? null, meet_url: criado.hangoutLink ?? null })
    .select("id")
    .single();
  if (error) console.error("[whatsapp-central/agenda] registro", error.message);
  return { id: linha ? String(linha.id) : "", inicio: horario.inicio, quando: quandoLegivel(horario.inicio), formato: pedido.formato, meet_url: criado.hangoutLink ?? null, evento_url: criado.htmlLink ?? null, com: agenda.nome || agenda.google_email };
}
