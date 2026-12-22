// Fila das rotinas de WhatsApp. Roda no cron da Central (a cada minuto).
//
// Para cada rotina ativa vencida: abre um envio, manda os blocos para cada grupo
// (3 s entre blocos, 4 s entre grupos), grava o resultado por grupo e marca a
// próxima vez. Se o minuto acabar no meio, o envio fica "enviando" e a próxima
// rodada continua de onde parou (os grupos já atendidos não recebem de novo).
// Número caído (503 / not paired) não conta como falha: tenta de novo em 5 min,
// por até 2 horas; depois pula para a próxima vez.

import { AstraCallsClient, AstraCallsError } from "@/lib/whatsapp-nurture/astracalls";
import type { WaDb } from "@/lib/whatsapp-central/server";
import { enviarPostagem } from "@/lib/whatsapp-grupo/engine";
import type { GrupoPost } from "@/lib/whatsapp-grupo/rules";
import {
  ENVIO_COLUNAS, INTERVALO_BLOCOS_MS, INTERVALO_DESTINOS_MS, ROTINA_COLUNAS, TOLERANCIA_MIN,
  aplicarVariaveis, linhaParaEnvio, linhaParaRotina, proximaExecucao, statusDoEnvio, type DetalheEnvio, type Rotina, type RotinaEnvio,
} from "./rules";

type Cliente = Pick<AstraCallsClient, "newMessageId" | "sendText" | "sendImage" | "sendPoll" | "sendEvent" | "groupParticipants" | "setGroupAnnounce">;

export interface ResultadoRotinas { rotinas: number; grupos_enviados: number; grupos_falhos: number; erro?: string }

const sessaoCaiu = (e: unknown) => e instanceof AstraCallsError && (e.status === 503 || /not paired|not connected|desconect/i.test(e.message));
const mensagemDeErro = (e: unknown) => (e instanceof Error ? e.message : "Falha desconhecida").slice(0, 300);
const esperarPadrao = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function comoPost(bloco: Rotina["blocos"][number], texto: string): GrupoPost {
  return {
    id: "", status: "enviando", tentativas: 0, erro: null, mensagem_id: null, enviada_em: null, origem: "manual",
    created_at: "", sequencia_id: null, sequencia_ordem: 0, agendada_para: "",
    ...bloco, texto,
  };
}

async function abrirEnvio(db: WaDb, rotina: Rotina, ownerId: string, agendada: string): Promise<RotinaEnvio | null> {
  // Um envio inacabado (faltou tempo ou o número caiu) continua de onde parou, mesmo que a
  // hora prevista tenha sido empurrada para a nova tentativa.
  const { data: inacabado } = await db.from("wa_rotina_envios").select(ENVIO_COLUNAS).eq("rotina_id", rotina.id).eq("status", "enviando").maybeSingle();
  if (inacabado) return linhaParaEnvio(inacabado as Record<string, unknown>);
  const { data: aberto } = await db.from("wa_rotina_envios").select(ENVIO_COLUNAS).eq("rotina_id", rotina.id).eq("agendada_para", agendada).maybeSingle();
  if (aberto) return linhaParaEnvio(aberto as Record<string, unknown>);
  const { data, error } = await db.from("wa_rotina_envios")
    .insert({ rotina_id: rotina.id, owner_id: ownerId, agendada_para: agendada, status: "enviando", total: rotina.destinos.length })
    .select(ENVIO_COLUNAS).maybeSingle();
  if (error || !data) return null; // outra rodada abriu ao mesmo tempo
  return linhaParaEnvio(data as Record<string, unknown>);
}

async function gravarEnvio(db: WaDb, envio: RotinaEnvio, detalhes: DetalheEnvio[], agora: Date, erro: string | null = null) {
  const enviados = detalhes.filter((d) => d.ok).length;
  const falhas = detalhes.length - enviados;
  const status = statusDoEnvio(envio.total, enviados, falhas);
  await db.from("wa_rotina_envios").update({
    detalhes, enviados, falhas, status, erro,
    concluida_em: status === "enviando" ? null : agora.toISOString(),
    updated_at: agora.toISOString(),
  }).eq("id", envio.id);
  return status;
}

async function marcarRotina(db: WaDb, rotina: Rotina, patch: Record<string, unknown>, agora: Date) {
  await db.from("wa_rotinas").update({ ...patch, updated_at: agora.toISOString() }).eq("id", rotina.id);
}

/** Avança a rotina para a próxima vez (ou desliga, se não houver). */
async function avancar(db: WaDb, rotina: Rotina, status: string, erro: string | null, agora: Date) {
  const proxima = proximaExecucao(rotina, agora);
  await marcarRotina(db, rotina, {
    ultima_em: agora.toISOString(), ultimo_status: status, ultimo_erro: erro,
    proxima_em: proxima ? proxima.toISOString() : null, ativa: proxima ? rotina.ativa : false,
  }, agora);
}

interface Opcoes { cliente?: Cliente; agora?: Date; esperar?: (ms: number) => Promise<void>; orcamentoMs?: number }

export async function runRotinas(db: WaDb, cliente: Cliente | null, opcoes: Opcoes = {}): Promise<ResultadoRotinas> {
  const agora = opcoes.agora ?? new Date();
  const esperar = opcoes.esperar ?? esperarPadrao;
  const prazo = Date.now() + (opcoes.orcamentoMs ?? 40_000);
  const resumo: ResultadoRotinas = { rotinas: 0, grupos_enviados: 0, grupos_falhos: 0 };
  if (!cliente) return resumo;

  const { data } = await db.from("wa_rotinas").select(`${ROTINA_COLUNAS}, owner_id`).eq("ativa", true).lte("proxima_em", agora.toISOString()).order("proxima_em").limit(10);
  const vencidas = ((data ?? []) as Record<string, unknown>[]).map((r) => ({ rotina: linhaParaRotina(r), ownerId: String(r.owner_id) }));

  for (const { rotina, ownerId } of vencidas) {
    if (Date.now() > prazo) break;
    const agendada = rotina.proxima_em ?? agora.toISOString();
    // Vencida há mais de 2 horas sem sair (número caído o tempo todo): pula para a próxima vez.
    if (agora.getTime() - new Date(agendada).getTime() > TOLERANCIA_MIN * 60_000) {
      await avancar(db, rotina, "pulada", "Não saiu no horário: o WhatsApp ficou desconectado por mais de 2 horas.", agora);
      continue;
    }
    const envio = await abrirEnvio(db, rotina, ownerId, agendada);
    if (!envio) continue;
    // Intervalo longo entre grupos: o próximo grupo só sai quando der a hora.
    if (envio.continuar_em && new Date(envio.continuar_em).getTime() > agora.getTime()) continue;
    resumo.rotinas++;
    const detalhes: DetalheEnvio[] = [...envio.detalhes];
    const feitos = new Set(detalhes.map((d) => d.jid));
    let caiu = false;

    for (const destino of rotina.destinos) {
      if (feitos.has(destino.jid)) continue;
      if (Date.now() > prazo) break;
      try {
        for (let i = 0; i < rotina.blocos.length; i++) {
          const bloco = rotina.blocos[i];
          const texto = aplicarVariaveis(bloco.texto, destino, agora);
          await enviarPostagem(cliente, destino.jid, comoPost(bloco, texto), await cliente.newMessageId());
          if (i < rotina.blocos.length - 1) await esperar(INTERVALO_BLOCOS_MS);
        }
        detalhes.push({ jid: destino.jid, nome: destino.nome, ok: true });
        resumo.grupos_enviados++;
      } catch (e) {
        if (sessaoCaiu(e)) { caiu = true; break; }
        detalhes.push({ jid: destino.jid, nome: destino.nome, ok: false, erro: mensagemDeErro(e) });
        resumo.grupos_falhos++;
      }
      await gravarEnvio(db, envio, detalhes, agora);
      const faltam = rotina.destinos.some((d) => !feitos.has(d.jid) && !detalhes.some((x) => x.jid === d.jid));
      if (!faltam) break;
      const intervalo = Math.max(INTERVALO_DESTINOS_MS, rotina.intervalo_seg * 1000);
      if (intervalo >= 30_000) {
        // Deixa marcado quando o próximo grupo pode sair e devolve o controle ao cron.
        await db.from("wa_rotina_envios").update({ continuar_em: new Date(agora.getTime() + intervalo).toISOString() }).eq("id", envio.id);
        break;
      }
      await esperar(intervalo);
    }

    if (caiu) {
      // Nada marcado como falha: volta em 5 min, com o mesmo envio (grupos já atendidos não repetem).
      await gravarEnvio(db, envio, detalhes, agora, "WhatsApp desconectado. Tentando de novo em 5 minutos.");
      await marcarRotina(db, rotina, { ultimo_status: "aguardando", ultimo_erro: "O WhatsApp está desconectado. Conecte de novo em Meu WhatsApp.", proxima_em: new Date(agora.getTime() + 5 * 60_000).toISOString() }, agora);
      continue;
    }
    const status = await gravarEnvio(db, envio, detalhes, agora);
    if (status === "enviando") {
      // Faltou tempo nesta rodada: a próxima continua deste envio.
      await marcarRotina(db, rotina, { ultimo_status: "enviando" }, agora);
      continue;
    }
    const falhas = detalhes.filter((d) => !d.ok);
    await avancar(db, rotina, status, falhas.length ? `${falhas.length} grupo${falhas.length > 1 ? "s" : ""} sem receber: ${falhas[0].erro ?? ""}`.slice(0, 300) : null, agora);
  }
  return resumo;
}
