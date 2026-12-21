import { AstraCallsClient, AstraCallsError, astraCallsConfig } from "@/lib/whatsapp-nurture/astracalls";
import type { WaDb } from "@/lib/whatsapp-central/server";
import {
  CONFIG_COLUNAS,
  POST_COLUNAS,
  INTERVALO_SEQUENCIA_MS,
  depoisDaFalha,
  horaDasBoasVindas,
  linhaParaGrupoConfig,
  linhaParaPost,
  mensagemDaSala,
  normalizarParticipantes,
  novosParticipantes,
  relogioLocal,
  salaDeveEstarAberta,
  textoBoasVindas,
  textoConviteAgenda,
  type GrupoConfig,
  type GrupoPost,
} from "./rules";

// ─────────────────────────────────────────────────────────────────────────────
// Fila do grupo de WhatsApp. Roda no cron da Central (a cada minuto):
// 1. devolve à fila postagens presas em "enviando" (o id da mensagem é o mesmo,
//    então o AstraCalls não duplica);
// 2. abre ou fecha a sala (só administradores enviam / todos enviam);
// 3. envia UMA postagem vencida por minuto (ou uma sequência inteira, em ordem);
// 4. uma vez por dia, dá boas-vindas a quem entrou.
// Sessão do AstraCalls caída (503 / not paired) não gasta tentativa.
// ─────────────────────────────────────────────────────────────────────────────

type Cliente = Pick<AstraCallsClient, "newMessageId" | "sendText" | "sendImage" | "sendPoll" | "sendEvent" | "groupParticipants" | "setGroupAnnounce">;

export interface ResultadoGrupo { contas: number; enviadas: number; falhas: number; sala?: string; boas_vindas?: number; erro?: string }

const sessaoCaiu = (e: unknown) => e instanceof AstraCallsError && (e.status === 503 || /not paired|not connected|desconect/i.test(e.message));
const mensagemDeErro = (e: unknown) => (e instanceof Error ? e.message : "Falha desconhecida").slice(0, 300);

export async function enviarPostagem(cliente: Cliente, jid: string, post: GrupoPost, messageId: string) {
  switch (post.tipo) {
    case "texto":
      return cliente.sendText(jid, post.texto, messageId);
    case "imagem":
      return cliente.sendImage(jid, { url: String(post.imagem_url), caption: post.texto }, messageId);
    case "enquete":
      return cliente.sendPoll(jid, { name: post.texto, options: post.enquete_opcoes ?? [], multipleAnswers: post.enquete_multipla }, messageId);
    case "evento": {
      const seg = (iso: string | null) => (iso ? Math.floor(new Date(iso).getTime() / 1000) : undefined);
      const inicio = seg(post.evento_inicio) ?? Math.floor(Date.now() / 1000);
      return cliente.sendEvent(jid, {
        name: String(post.evento_nome ?? post.titulo),
        description: post.texto || undefined,
        startTime: inicio,
        // Sem horário de término o card não apareceu no WhatsApp (teste de 20/12);
        // com término, apareceu. Por isso vai sempre: 1 hora depois do início se ficou em branco.
        endTime: seg(post.evento_fim) ?? inicio + 3600,
        joinLink: post.evento_link ?? undefined,
        location: post.evento_local ?? undefined,
      }, messageId);
    }
  }
}

async function anotarErro(db: WaDb, ownerId: string, erro: string | null, agora: Date) {
  await db.from("wa_grupo_config").update({ ultimo_erro: erro, ultimo_erro_em: erro ? agora.toISOString() : null }).eq("owner_id", ownerId);
}

async function cuidarDaSala(db: WaDb, cliente: Cliente, ownerId: string, config: GrupoConfig, agora: Date): Promise<string | undefined> {
  const jid = String(config.grupo_jid);
  const deveAbrir = salaDeveEstarAberta(config, agora);
  const aberta = Boolean(config.sala_aberta_em);
  if (deveAbrir && !aberta) {
    await cliente.setGroupAnnounce(jid, false);
    await db.from("wa_grupo_config").update({ sala_aberta_em: agora.toISOString() }).eq("owner_id", ownerId);
    const texto = mensagemDaSala(config.sala_msg_abrir, config);
    if (texto) await cliente.sendText(jid, texto, await cliente.newMessageId());
    return "aberta";
  }
  if (!deveAbrir && aberta) {
    await cliente.setGroupAnnounce(jid, true);
    await db.from("wa_grupo_config").update({ sala_aberta_em: null }).eq("owner_id", ownerId);
    const texto = mensagemDaSala(config.sala_msg_fechar, config);
    if (texto) await cliente.sendText(jid, texto, await cliente.newMessageId());
    return "fechada";
  }
  return undefined;
}

type Resultado = "enviada" | "falhou" | "sessao";

/** Reserva e envia uma postagem. Evento com convite de agenda manda também o texto com o link. */
async function enviarUma(db: WaDb, cliente: Cliente, jid: string, id: string, agora: Date): Promise<{ resultado: Resultado | null; post?: GrupoPost; depois?: ReturnType<typeof depoisDaFalha> }> {
  // Reserva: só quem trocar "agendada" por "enviando" envia (evita envio duplo).
  const { data: reservada } = await db.from("wa_grupo_posts").update({ status: "enviando" }).eq("id", id).eq("status", "agendada").select(POST_COLUNAS);
  if (!reservada?.length) return { resultado: null };
  const post = linhaParaPost(reservada[0]);
  try {
    let messageId = post.mensagem_id;
    if (!messageId) {
      messageId = await cliente.newMessageId();
      await db.from("wa_grupo_posts").update({ mensagem_id: messageId }).eq("id", post.id);
    }
    const enviada = await enviarPostagem(cliente, jid, post, messageId);
    await db.from("wa_grupo_posts").update({ status: "enviada", enviada_em: agora.toISOString(), erro: null, mensagem_id: enviada.id ?? messageId }).eq("id", post.id);
    if (post.tipo === "evento" && post.evento_link_agenda) {
      const convite = textoConviteAgenda(post);
      // O evento já saiu: falha no convite não desfaz nem repete o evento.
      if (convite) await cliente.sendText(jid, convite, await cliente.newMessageId()).catch(() => undefined);
    }
    return { resultado: "enviada", post };
  } catch (e) {
    if (sessaoCaiu(e)) {
      await db.from("wa_grupo_posts").update({ status: "agendada", erro: "WhatsApp do AstraCalls desconectado. Sai quando reconectar." }).eq("id", post.id);
      return { resultado: "sessao", post };
    }
    const tentativas = post.tentativas + 1;
    const depois = depoisDaFalha(tentativas, agora);
    await db.from("wa_grupo_posts").update({ tentativas, erro: mensagemDeErro(e), ...depois }).eq("id", post.id);
    return { resultado: "falhou", post, depois };
  }
}

/**
 * Envia a postagem vencida mais antiga. Se ela é de uma sequência, envia os blocos
 * que faltam, em ordem, com uma pausa curta entre eles. Bloco que falha segura os
 * seguintes: eles voltam junto com ele (ou ficam como falha, se ele desistir).
 */
async function enviarProxima(db: WaDb, cliente: Cliente, ownerId: string, jid: string, agora: Date, esperar: (ms: number) => Promise<void>): Promise<{ enviadas: number; falhas: number; sessao: boolean }> {
  const placar = { enviadas: 0, falhas: 0, sessao: false };
  const { data: vencidas } = await db
    .from("wa_grupo_posts")
    .select(POST_COLUNAS)
    .eq("owner_id", ownerId)
    .eq("status", "agendada")
    .lte("agendada_para", agora.toISOString())
    .order("agendada_para", { ascending: true })
    .order("sequencia_ordem", { ascending: true })
    .limit(1);
  const linha = vencidas?.[0];
  if (!linha) return placar;

  let fila: GrupoPost[] = [linhaParaPost(linha)];
  if (linha.sequencia_id) {
    const { data: blocos } = await db
      .from("wa_grupo_posts")
      .select(POST_COLUNAS)
      .eq("owner_id", ownerId)
      .eq("sequencia_id", linha.sequencia_id)
      .eq("status", "agendada")
      .lte("agendada_para", agora.toISOString())
      .order("sequencia_ordem", { ascending: true });
    fila = (blocos ?? []).map(linhaParaPost);
  }

  for (let i = 0; i < fila.length; i++) {
    if (i > 0) await esperar(INTERVALO_SEQUENCIA_MS);
    const { resultado, post, depois } = await enviarUma(db, cliente, jid, fila[i].id, agora);
    if (resultado === null) continue;
    if (resultado === "enviada") {
      placar.enviadas += 1;
      continue;
    }
    // Parou no meio: os blocos seguintes não podem passar na frente deste.
    const resto = fila.slice(i + 1).map((p) => p.id);
    if (resultado === "sessao") placar.sessao = true;
    if (resultado === "falhou") {
      placar.falhas += 1;
      if (resto.length) {
        const ordem = (post?.sequencia_ordem ?? i) + 1;
        const mudanca = depois?.status === "falhou"
          ? { status: "falhou", erro: `Não saiu porque o bloco ${ordem} falhou. Agende a sequência de novo.` }
          : { agendada_para: depois?.agendada_para };
        await db.from("wa_grupo_posts").update(mudanca).in("id", resto);
      }
    }
    break;
  }
  return placar;
}

async function darBoasVindas(db: WaDb, cliente: Cliente, ownerId: string, config: GrupoConfig, vistos: string[] | null, agora: Date): Promise<number> {
  const jid = String(config.grupo_jid);
  const atuais = normalizarParticipantes(await cliente.groupParticipants(jid));
  const novos = novosParticipantes(vistos, atuais);
  const texto = textoBoasVindas(config.boas_vindas_texto, novos);
  if (texto) await cliente.sendText(jid, texto, await cliente.newMessageId());
  await db
    .from("wa_grupo_config")
    .update({ participantes_vistos: atuais.map((p) => p.chave), boas_vindas_ultima: relogioLocal(agora).data })
    .eq("owner_id", ownerId);
  return novos.length;
}

export async function runGrupo(db: WaDb, opcoes: { cliente?: Cliente; agora?: Date; esperar?: (ms: number) => Promise<void> } = {}): Promise<ResultadoGrupo> {
  const agora = opcoes.agora ?? new Date();
  const esperar = opcoes.esperar ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));
  const { data: linhas, error } = await db.from("wa_grupo_config").select(`owner_id, participantes_vistos, ${CONFIG_COLUNAS}`).eq("ativo", true).not("grupo_jid", "is", null);
  if (error) return { contas: 0, enviadas: 0, falhas: 0, erro: error.message };
  if (!linhas?.length) return { contas: 0, enviadas: 0, falhas: 0 };
  const cfg = astraCallsConfig();
  if (!opcoes.cliente && !cfg) return { contas: linhas.length, enviadas: 0, falhas: 0, erro: "AstraCalls não configurado (ASTRACALLS_URL, ASTRACALLS_API_KEY, ASTRACALLS_SESSION_ID)" };
  const cliente: Cliente = opcoes.cliente ?? new AstraCallsClient(cfg!);
  const resultado: ResultadoGrupo = { contas: linhas.length, enviadas: 0, falhas: 0 };

  for (const linha of linhas) {
    const ownerId = String(linha.owner_id);
    const config = linhaParaGrupoConfig(linha);
    const jid = String(config.grupo_jid);
    try {
      // Postagem presa em "enviando" há mais de 10 min volta para a fila (mesmo id: sem duplicar).
      await db
        .from("wa_grupo_posts")
        .update({ status: "agendada" })
        .eq("owner_id", ownerId)
        .eq("status", "enviando")
        .lt("updated_at", new Date(agora.getTime() - 10 * 60_000).toISOString());

      const sala = await cuidarDaSala(db, cliente, ownerId, config, agora);
      if (sala) resultado.sala = sala;

      const envio = await enviarProxima(db, cliente, ownerId, jid, agora, esperar);
      resultado.enviadas += envio.enviadas;
      resultado.falhas += envio.falhas;
      if (envio.sessao) {
        await anotarErro(db, ownerId, "O WhatsApp do AstraCalls está desconectado. Reconecte o número no painel do AstraCalls.", agora);
        continue;
      }

      if (horaDasBoasVindas(config, agora)) {
        const vistos = Array.isArray(linha.participantes_vistos) ? (linha.participantes_vistos as unknown[]).map(String) : null;
        resultado.boas_vindas = await darBoasVindas(db, cliente, ownerId, config, vistos, agora);
      }
      if (config.ultimo_erro) await anotarErro(db, ownerId, null, agora);
    } catch (e) {
      await anotarErro(db, ownerId, sessaoCaiu(e) ? "O WhatsApp do AstraCalls está desconectado. Reconecte o número no painel do AstraCalls." : mensagemDeErro(e), agora);
      resultado.erro = mensagemDeErro(e);
    }
  }
  return resultado;
}
