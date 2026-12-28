// Meu WhatsApp: a fila da resposta rápida. Roda no cron da Central (a cada minuto).
//
// 1. Confere no AstraCalls quais números dos corretores estão conectados.
// 2. Procura leads que caíram para cada corretor nos últimos minutos e põe na fila.
// 3. Manda os 2 blocos pelo WhatsApp do próprio corretor, com "digitando…" antes.
//
// A roleta grava o lead direto no banco (sem evento), por isso a busca é pelo
// próprio lead e não por evento do CRM.

import type { SupabaseClient } from "@supabase/supabase-js";
import { AstraCallsError, type AstraSessao } from "@/lib/whatsapp-nurture/astracalls";
import { normalizeBrazilPhone, phoneMatchKey } from "@/lib/whatsapp-nurture/rules";
import {
  JANELA_LEAD_MIN, MAX_POR_HORA, MAX_TENTATIVAS, MODELO_COLUNAS, REPETIDO_DIAS, VALIDADE_FILA_MIN,
  aplicarNome, escolherModelo, linhaParaModelo, type LeadDoCorretor, type Modelo,
} from "./rules";
import { runDisparosDoCorretor } from "./disparos-engine";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CorretorDb = SupabaseClient<any, any, any>;

/** O que a fila usa do AstraCalls (permite trocar por um falso nos testes). */
export interface AstraFila {
  listar(): Promise<AstraSessao[]>;
  cliente(sessionId: string): {
    checkContact(phone: string): Promise<{ exists: boolean; jid: string | null }>;
    newMessageId(): Promise<string>;
    typing(to: string, typing?: boolean): Promise<void>;
    sendText(to: string, text: string, messageId: string): Promise<{ id: string | null }>;
  };
}

interface Conexao {
  profile_id: string;
  owner_id: string;
  sessao_id: string | null;
  estado: string;
  ativo: boolean;
}

interface Envio {
  id: string;
  lead_id: string;
  profile_id: string;
  owner_id: string;
  lead_nome: string | null;
  telefone: string | null;
  jid: string | null;
  mensagem_ids: string[] | null;
  blocos_enviados: number;
  tentativas: number;
  created_at: string;
}

const ENVIO_COLUNAS = "id, lead_id, profile_id, owner_id, lead_nome, telefone, jid, mensagem_ids, blocos_enviados, tentativas, created_at";

export function sessaoCaiu(e: unknown) {
  if (!(e instanceof AstraCallsError)) return false;
  return e.status === 503 || /not paired|not connected|disconnected|logged out|não pareado|desconectad/i.test(e.message);
}

const esperarPadrao = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface OpcoesFila {
  agora?: Date;
  esperar?: (ms: number) => Promise<unknown>;
  /** Tempo máximo da rodada (o cron tem 60 s e divide com a Central e o grupo). */
  orcamentoMs?: number;
}

/** Atualiza o estado dos números conforme o AstraCalls. Devolve só as conexões prontas para enviar. */
async function sincronizarEstados(db: CorretorDb, astra: AstraFila, conexoes: Conexao[], agora: Date): Promise<Conexao[]> {
  const sessoes = new Map((await astra.listar()).map((s) => [s.id, s]));
  const prontas: Conexao[] = [];
  for (const c of conexoes) {
    const s = c.sessao_id ? sessoes.get(c.sessao_id) : undefined;
    const conectado = Boolean(s && s.state === "open" && s.paired);
    const estado = conectado ? "conectado" : c.estado === "aguardando" && s && s.state !== "logged_out" ? "aguardando" : "desconectado";
    if (estado !== c.estado) {
      await db.from("wa_corretor_conexoes").update({
        estado,
        ...(conectado ? { numero: s?.numero ?? null, conectado_em: agora.toISOString(), ultimo_erro: null } : {}),
        updated_at: agora.toISOString(),
      }).eq("profile_id", c.profile_id);
    }
    if (conectado) prontas.push({ ...c, estado });
  }
  return prontas;
}

/** Leads novos do corretor que ainda não estão na fila. */
async function enfileirar(db: CorretorDb, c: Conexao, donoDaConta: boolean, agora: Date): Promise<number> {
  const desde = new Date(agora.getTime() - JANELA_LEAD_MIN * 60_000).toISOString();
  const campos = "id, name, contact, form_id, form_name, created_at";
  const consultas = [
    db.from("leads").select(campos).eq("user_id", c.owner_id).eq("assigned_to", c.profile_id).gte("created_at", desde).limit(50),
  ];
  // O dono da conta também recebe os leads sem responsável.
  if (donoDaConta) consultas.push(db.from("leads").select(campos).eq("user_id", c.owner_id).is("assigned_to", null).gte("created_at", desde).limit(50));
  const resultados = await Promise.all(consultas);
  const leads = resultados.flatMap((r) => (r.data ?? []) as (LeadDoCorretor & { created_at: string })[]);
  if (!leads.length) return 0;
  const { data: jaNaFila } = await db.from("wa_corretor_envios").select("lead_id").in("lead_id", leads.map((l) => l.id));
  const vistos = new Set(((jaNaFila ?? []) as { lead_id: string }[]).map((r) => r.lead_id));
  const novos = leads.filter((l) => !vistos.has(l.id));
  if (!novos.length) return 0;
  const linhas = novos.map((l) => ({
    lead_id: l.id, profile_id: c.profile_id, owner_id: c.owner_id, lead_nome: l.name ?? null,
    telefone: normalizeBrazilPhone(l.contact), status: "fila", proxima_em: agora.toISOString(),
  }));
  const { error } = await db.from("wa_corretor_envios").upsert(linhas, { onConflict: "lead_id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return linhas.length;
}

async function finalizar(db: CorretorDb, id: string, patch: Record<string, unknown>, agora: Date) {
  await db.from("wa_corretor_envios").update({ ...patch, updated_at: agora.toISOString() }).eq("id", id);
}

/** Manda os blocos de um lead. "parar" = a sessão caiu: não mexe nos outros leads deste corretor. */
async function enviarUm(db: CorretorDb, astra: AstraFila, c: Conexao, envio: Envio, modelos: Modelo[], agora: Date, esperar: (ms: number) => Promise<unknown>): Promise<"enviada" | "pulada" | "falhou" | "parar"> {
  const idadeMin = (agora.getTime() - new Date(envio.created_at).getTime()) / 60_000;
  if (idadeMin > VALIDADE_FILA_MIN && envio.blocos_enviados === 0) {
    await finalizar(db, envio.id, { status: "pulada", motivo: "Passou de 1 hora sem conseguir enviar (número desconectado ou fora do ar)." }, agora);
    return "pulada";
  }
  const { data: leadData } = await db.from("leads").select("id, name, contact, form_id, form_name").eq("id", envio.lead_id).maybeSingle();
  const lead = leadData as LeadDoCorretor | null;
  if (!lead) {
    await finalizar(db, envio.id, { status: "pulada", motivo: "Lead apagado do CRM." }, agora);
    return "pulada";
  }
  const modelo = escolherModelo(modelos, lead);
  if (!modelo) {
    await finalizar(db, envio.id, { status: "pulada", motivo: "Sem modelo ativo para o formulário deste lead (e sem modelo padrão)." }, agora);
    return "pulada";
  }
  const telefone = envio.telefone ?? normalizeBrazilPhone(lead.contact);
  if (!telefone) {
    await finalizar(db, envio.id, { status: "pulada", motivo: "Telefone do lead inválido.", modelo_id: modelo.id }, agora);
    return "pulada";
  }
  // Mesma pessoa cadastrada de novo: não manda outra vez.
  const chave = phoneMatchKey(telefone);
  if (envio.blocos_enviados === 0 && chave) {
    const desde = new Date(agora.getTime() - REPETIDO_DIAS * 86_400_000).toISOString();
    const { data: recentes } = await db.from("wa_corretor_envios").select("id, telefone").eq("profile_id", c.profile_id).eq("status", "enviada").gte("enviada_em", desde).limit(500);
    if (((recentes ?? []) as { id: string; telefone: string | null }[]).some((r) => r.id !== envio.id && phoneMatchKey(r.telefone) === chave)) {
      await finalizar(db, envio.id, { status: "pulada", motivo: `Esse número já recebeu sua mensagem nos últimos ${REPETIDO_DIAS} dias.`, modelo_id: modelo.id }, agora);
      return "pulada";
    }
  }

  const wa = astra.cliente(String(c.sessao_id));
  try {
    let jid = envio.jid;
    if (!jid) {
      const contato = await wa.checkContact(telefone);
      if (!contato.exists || !contato.jid) {
        await finalizar(db, envio.id, { status: "pulada", motivo: "O número do lead não tem WhatsApp.", modelo_id: modelo.id, telefone }, agora);
        return "pulada";
      }
      jid = contato.jid;
      await db.from("wa_corretor_envios").update({ jid, telefone, modelo_id: modelo.id }).eq("id", envio.id);
    }
    const blocos = [modelo.bloco1, modelo.bloco2].map((t) => aplicarNome(t, lead.name ?? envio.lead_nome));
    const ids = [...(envio.mensagem_ids ?? [])];
    for (let i = envio.blocos_enviados; i < blocos.length; i++) {
      // Id gravado antes do envio: numa nova tentativa o WhatsApp não duplica a mensagem.
      if (!ids[i]) {
        ids[i] = await wa.newMessageId();
        await db.from("wa_corretor_envios").update({ mensagem_ids: ids }).eq("id", envio.id);
      }
      await wa.typing(jid).catch(() => undefined);
      await esperar(Math.min(4500, 1500 + blocos[i].length * 18));
      await wa.sendText(jid, blocos[i], ids[i]);
      await db.from("wa_corretor_envios").update({ blocos_enviados: i + 1 }).eq("id", envio.id);
    }
    await finalizar(db, envio.id, { status: "enviada", enviada_em: new Date().toISOString(), motivo: null }, agora);
    return "enviada";
  } catch (e) {
    if (sessaoCaiu(e)) {
      await finalizar(db, envio.id, { status: "fila" }, agora);
      await db.from("wa_corretor_conexoes").update({
        estado: "desconectado", ultimo_erro: "O WhatsApp desconectou. Conecte de novo em Meu WhatsApp.", ultimo_erro_em: agora.toISOString(),
      }).eq("profile_id", c.profile_id);
      return "parar";
    }
    const tentativas = envio.tentativas + 1;
    const motivo = e instanceof Error ? e.message.slice(0, 300) : "Erro ao enviar";
    await finalizar(db, envio.id, tentativas >= MAX_TENTATIVAS
      ? { status: "falhou", tentativas, motivo }
      : { status: "fila", tentativas, motivo, proxima_em: new Date(agora.getTime() + 2 * 60_000).toISOString() }, agora);
    return "falhou";
  }
}

async function processarCorretor(db: CorretorDb, astra: AstraFila, c: Conexao, agora: Date, prazo: number, esperar: (ms: number) => Promise<unknown>) {
  const resultado = { enviadas: 0, puladas: 0, falhas: 0 };
  // Reserva esquecida (rodada que caiu no meio): volta para a fila.
  await db.from("wa_corretor_envios").update({ status: "fila" })
    .eq("profile_id", c.profile_id).eq("status", "enviando").lt("updated_at", new Date(agora.getTime() - 5 * 60_000).toISOString());
  const { data: fila } = await db
    .from("wa_corretor_envios").select(ENVIO_COLUNAS)
    .eq("profile_id", c.profile_id).eq("status", "fila").lte("proxima_em", agora.toISOString())
    .order("created_at").limit(5);
  const envios = (fila ?? []) as Envio[];
  if (!envios.length) return resultado;
  const umaHora = new Date(agora.getTime() - 3600_000).toISOString();
  const { data: ultimaHora } = await db.from("wa_corretor_envios").select("id").eq("profile_id", c.profile_id).eq("status", "enviada").gte("enviada_em", umaHora).limit(MAX_POR_HORA);
  let livres = MAX_POR_HORA - (ultimaHora ?? []).length;
  const { data: modelosData } = await db.from("wa_corretor_modelos").select(MODELO_COLUNAS).eq("profile_id", c.profile_id);
  const modelos = ((modelosData ?? []) as Record<string, unknown>[]).map(linhaParaModelo);
  for (const envio of envios) {
    if (Date.now() > prazo) break;
    if (livres <= 0) {
      await finalizar(db, envio.id, { proxima_em: new Date(agora.getTime() + 5 * 60_000).toISOString(), motivo: `Limite de ${MAX_POR_HORA} mensagens por hora neste número.` }, agora);
      continue;
    }
    // Reserva: outro cron rodando ao mesmo tempo não pega o mesmo lead.
    const { data: reservado } = await db.from("wa_corretor_envios").update({ status: "enviando", updated_at: agora.toISOString() }).eq("id", envio.id).eq("status", "fila").select("id").maybeSingle();
    if (!reservado) continue;
    const r = await enviarUm(db, astra, c, envio, modelos, agora, esperar);
    if (r === "enviada") { resultado.enviadas++; livres--; }
    else if (r === "pulada") resultado.puladas++;
    else if (r === "falhou") resultado.falhas++;
    else break;
  }
  return resultado;
}

/** Uma rodada da resposta rápida. Sem conta conectada, não chama o AstraCalls. */
export async function runCorretores(db: CorretorDb, astra: AstraFila | null, opcoes: OpcoesFila = {}) {
  const agora = opcoes.agora ?? new Date();
  const esperar = opcoes.esperar ?? esperarPadrao;
  const prazo = Date.now() + (opcoes.orcamentoMs ?? 30_000);
  const resumo = { corretores: 0, enfileirados: 0, enviadas: 0, puladas: 0, falhas: 0, disparos: { enviados: 0, pulados: 0, falhas: 0 } };
  if (!astra) return resumo;
  const { data } = await db.from("wa_corretor_conexoes").select("profile_id, owner_id, sessao_id, estado, ativo").not("sessao_id", "is", null);
  const conexoes = (data ?? []) as Conexao[];
  if (!conexoes.length) return resumo;
  const prontas = await sincronizarEstados(db, astra, conexoes, agora);
  if (!prontas.length) return resumo;
  const { data: perfis } = await db.from("user_profiles").select("id, owner_id, auth_user_id, is_active").in("id", prontas.map((c) => c.profile_id));
  const perfilPorId = new Map(((perfis ?? []) as { id: string; owner_id: string; auth_user_id: string | null; is_active: boolean }[]).map((p) => [p.id, p]));
  const conectados = prontas.filter((c) => perfilPorId.get(c.profile_id)?.is_active !== false);
  resumo.corretores = conectados.length;
  // Números em paralelo (são aparelhos diferentes); dentro de cada um, uma mensagem por vez:
  // primeiro a resposta rápida (lead quente), depois a fila de disparos.
  const parciais = await Promise.all(conectados.map(async (c) => {
    const vazio = { enfileirados: 0, enviadas: 0, puladas: 0, falhas: 0, disparos: { enviados: 0, pulados: 0, falhas: 0 } };
    try {
      const perfil = perfilPorId.get(c.profile_id);
      let rapida = { enfileirados: 0, enviadas: 0, puladas: 0, falhas: 0 };
      if (c.ativo) {
        const enfileirados = await enfileirar(db, c, Boolean(perfil && perfil.auth_user_id === c.owner_id), agora);
        rapida = { enfileirados, ...(await processarCorretor(db, astra, c, agora, prazo, esperar)) };
      }
      const d = await runDisparosDoCorretor(db, astra, { profile_id: c.profile_id, sessao_id: String(c.sessao_id) }, { agora, esperar, prazo });
      if (d.parou) {
        await db.from("wa_corretor_conexoes").update({ estado: "desconectado", ultimo_erro: "O WhatsApp desconectou. Conecte de novo em Meu WhatsApp.", ultimo_erro_em: agora.toISOString() }).eq("profile_id", c.profile_id);
      }
      return { ...rapida, disparos: { enviados: d.enviados, pulados: d.pulados, falhas: d.falhas } };
    } catch (e) {
      console.error("[meu-whatsapp] rodada do corretor falhou", c.profile_id, e);
      return { ...vazio, falhas: 1 };
    }
  }));
  for (const p of parciais) {
    resumo.enfileirados += p.enfileirados;
    resumo.enviadas += p.enviadas;
    resumo.puladas += p.puladas;
    resumo.falhas += p.falhas;
    resumo.disparos.enviados += p.disparos.enviados;
    resumo.disparos.pulados += p.disparos.pulados;
    resumo.disparos.falhas += p.disparos.falhas;
  }
  return resumo;
}
