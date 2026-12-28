// Fila dos disparos pelo WhatsApp do usuário. Roda no cron da Central (a cada minuto),
// para cada número conectado em Meu WhatsApp.
//
// Para parecer gente: uma mensagem de cada vez, intervalo sorteado pelo ritmo, só dentro
// da janela de horário, no máximo LIMITE_DIA por dia por número, com "digitando…" antes.
// Número caído não gasta tentativa: o item fica na fila e o número é marcado desconectado.

import type { AstraFila, CorretorDb } from "./engine";
import { sessaoCaiu } from "./engine";
import {
  DISPARO_COLUNAS, ITEM_COLUNAS, LIMITE_DIA, MAX_TENTATIVAS, dentroDaJanela, intervaloMs, linhaParaDisparo, linhaParaItem, textoDoItem, type Disparo, type Item,
} from "./disparos-rules";
import { atualizarContadores } from "./disparos-server";

type Cliente = ReturnType<AstraFila["cliente"]> & {
  sendImage?(to: string, input: { url: string; caption: string }, messageId: string): Promise<{ id: string | null }>;
  sendDocument?(to: string, input: { url: string; filename: string; caption?: string }, messageId: string): Promise<{ id: string | null }>;
  sendVideo?(to: string, input: { url: string; caption?: string }, messageId: string): Promise<{ id: string | null }>;
};

export interface ResultadoDisparos { enviados: number; pulados: number; falhas: number; parou: boolean }

export interface OpcoesDisparos {
  agora?: Date;
  esperar?: (ms: number) => Promise<unknown>;
  prazo?: number;
  aleatorio?: () => number;
}

const inicioDoDiaLocal = (d: Date) => {
  const dia = d.toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
  return new Date(`${dia}T00:00:00-03:00`);
};

async function enviadosHoje(db: CorretorDb, profileId: string, agora: Date) {
  const { data } = await db.from("wa_corretor_disparo_itens").select("id").eq("profile_id", profileId).eq("status", "enviado").gte("enviado_em", inicioDoDiaLocal(agora).toISOString()).limit(LIMITE_DIA + 1);
  return (data ?? []).length;
}

async function ultimoEnvio(db: CorretorDb, profileId: string): Promise<Date | null> {
  const { data } = await db.from("wa_corretor_disparo_itens").select("enviado_em").eq("profile_id", profileId).eq("status", "enviado").order("enviado_em", { ascending: false }).limit(1).maybeSingle();
  const iso = (data as { enviado_em?: string | null } | null)?.enviado_em;
  return iso ? new Date(iso) : null;
}

async function marcarItem(db: CorretorDb, item: Item, patch: Record<string, unknown>, agora: Date) {
  await db.from("wa_corretor_disparo_itens").update({ ...patch, updated_at: agora.toISOString() }).eq("id", item.id);
}

async function enviarItem(db: CorretorDb, wa: Cliente, disparo: Disparo, item: Item, agora: Date, esperar: (ms: number) => Promise<unknown>): Promise<"enviado" | "pulado" | "falhou" | "parar"> {
  try {
    let jid = item.jid;
    if (!jid) {
      const contato = await wa.checkContact(item.telefone);
      if (!contato.exists || !contato.jid) {
        await marcarItem(db, item, { status: "pulado", motivo: "Número sem WhatsApp." }, agora);
        return "pulado";
      }
      jid = contato.jid;
      await marcarItem(db, item, { jid }, agora);
    }
    const texto = textoDoItem(disparo.variacoes, item.variacao, item.nome);
    const messageId = await wa.newMessageId();
    await wa.typing(jid).catch(() => undefined);
    await esperar(Math.min(5000, 1200 + texto.length * 15));
    const a = disparo.anexo;
    if (a?.tipo === "imagem" && wa.sendImage) await wa.sendImage(jid, { url: a.url, caption: texto }, messageId);
    else if (a?.tipo === "documento" && wa.sendDocument) await wa.sendDocument(jid, { url: a.url, filename: a.nome, caption: texto }, messageId);
    else if (a?.tipo === "video" && wa.sendVideo) await wa.sendVideo(jid, { url: a.url, caption: texto }, messageId);
    else if (texto) await wa.sendText(jid, texto, messageId);
    else {
      await marcarItem(db, item, { status: "pulado", motivo: "Mensagem vazia." }, agora);
      return "pulado";
    }
    await marcarItem(db, item, { status: "enviado", enviado_em: new Date().toISOString(), mensagem_id: messageId, motivo: null }, agora);
    return "enviado";
  } catch (e) {
    if (sessaoCaiu(e)) return "parar";
    const tentativas = item.tentativas + 1;
    const motivo = (e instanceof Error ? e.message : "Erro ao enviar").slice(0, 300);
    await marcarItem(db, item, tentativas >= MAX_TENTATIVAS ? { status: "falhou", tentativas, motivo } : { tentativas, motivo }, agora);
    return "falhou";
  }
}

/**
 * Uma rodada dos disparos de um número conectado. Devolve `parou: true` quando a sessão
 * caiu (quem chama marca o número como desconectado).
 */
export async function runDisparosDoCorretor(db: CorretorDb, astra: AstraFila, conexao: { profile_id: string; sessao_id: string }, opcoes: OpcoesDisparos = {}): Promise<ResultadoDisparos> {
  const agora = opcoes.agora ?? new Date();
  const esperar = opcoes.esperar ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const prazo = opcoes.prazo ?? Date.now() + 25_000;
  const aleatorio = opcoes.aleatorio ?? Math.random;
  const resultado: ResultadoDisparos = { enviados: 0, pulados: 0, falhas: 0, parou: false };

  // Agendados que chegaram na hora começam.
  await db.from("wa_corretor_disparos").update({ status: "enviando", iniciado_em: agora.toISOString(), updated_at: agora.toISOString() })
    .eq("profile_id", conexao.profile_id).eq("status", "agendado").lte("agendado_para", agora.toISOString());

  const { data } = await db.from("wa_corretor_disparos").select(DISPARO_COLUNAS).eq("profile_id", conexao.profile_id).eq("status", "enviando").order("agendado_para").limit(1);
  const disparo = data?.[0] ? linhaParaDisparo(data[0] as Record<string, unknown>) : null;
  if (!disparo) return resultado;
  if (!dentroDaJanela(agora, disparo.janela_inicio, disparo.janela_fim)) return resultado;

  let hoje = await enviadosHoje(db, conexao.profile_id, agora);
  if (hoje >= LIMITE_DIA) {
    await db.from("wa_corretor_disparos").update({ ultimo_erro: `Limite de ${LIMITE_DIA} mensagens por dia atingido. Continua amanhã.`, updated_at: agora.toISOString() }).eq("id", disparo.id);
    return resultado;
  }
  // Respeita o intervalo sorteado desde a última mensagem deste número.
  const ultimo = await ultimoEnvio(db, conexao.profile_id);
  let proximoEm = ultimo ? ultimo.getTime() + intervaloMs(disparo.ritmo, aleatorio) : agora.getTime();
  const wa = astra.cliente(conexao.sessao_id) as Cliente;

  for (;;) {
    const faltaMs = proximoEm - Date.now();
    if (faltaMs > 0) {
      if (Date.now() + faltaMs > prazo) break; // espera no próximo minuto
      await esperar(faltaMs);
    }
    if (Date.now() > prazo || hoje >= LIMITE_DIA) break;
    const { data: fila } = await db.from("wa_corretor_disparo_itens").select(ITEM_COLUNAS).eq("disparo_id", disparo.id).eq("status", "fila").order("ordem").limit(1);
    const item = fila?.[0] ? linhaParaItem(fila[0] as Record<string, unknown>) : null;
    if (!item) break;
    const r = await enviarItem(db, wa, disparo, item, agora, esperar);
    if (r === "parar") { resultado.parou = true; break; }
    if (r === "enviado") { resultado.enviados++; hoje++; proximoEm = Date.now() + intervaloMs(disparo.ritmo, aleatorio); }
    else if (r === "pulado") resultado.pulados++;
    else resultado.falhas++;
  }
  const fila = await atualizarContadores(db, disparo.id, agora);
  if (resultado.parou) {
    await db.from("wa_corretor_disparos").update({ ultimo_erro: "O WhatsApp desconectou. Conecte de novo em Meu WhatsApp; o disparo continua de onde parou.", updated_at: agora.toISOString() }).eq("id", disparo.id);
  } else if (fila > 0 && disparo.ultimo_erro) {
    await db.from("wa_corretor_disparos").update({ ultimo_erro: null, updated_at: agora.toISOString() }).eq("id", disparo.id);
  }
  return resultado;
}
