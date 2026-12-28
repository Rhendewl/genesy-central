// Central do WhatsApp — lembretes antes da chamada de um produto: entram na fila
// quando a chamada é marcada e saem sozinhos no horário de cada um.
import { quandoLegivel } from "./agenda";
import type { WaIaProduto } from "./produtos";
import { renderizar } from "./rules";
import type { WaDb } from "./server";

/**
 * Agenda os lembretes do produto para uma chamada marcada. O que já teria passado
 * não entra. Devolve quantos foram agendados.
 */
export async function agendarLembretes(
  db: WaDb,
  ownerId: string,
  produto: Pick<WaIaProduto, "lembretes">,
  reuniao: { id: string; inicio: Date; meet_url: string | null },
  contato: { id: string; lead_id: string | null; nome: string | null },
  agora: Date,
): Promise<number> {
  if (!reuniao.id) return 0;
  const variaveis = { nome: contato.nome, horario: quandoLegivel(reuniao.inicio), link: reuniao.meet_url };
  const linhas = produto.lembretes
    .map((l) => ({ l, quando: new Date(reuniao.inicio.getTime() - l.minutos_antes * 60_000) }))
    .filter(({ quando }) => quando.getTime() > agora.getTime() + 60_000)
    .map(({ l, quando }) => ({
      owner_id: ownerId, contato_id: contato.id, lead_id: contato.lead_id, direcao: "saida", origem: "lembrete", reuniao_id: reuniao.id,
      modelo_id: l.modelo_id, corpo: renderizar(l.corpo, variaveis), variaveis, status: "fila", agendada_para: quando.toISOString(),
    }));
  if (!linhas.length) return 0;
  const { error } = await db.from("wa_mensagens").insert(linhas);
  if (error) {
    console.error("[whatsapp-central/lembretes] agendar", error.message);
    return 0;
  }
  return linhas.length;
}

/** A chamada foi desmarcada: os lembretes que ainda não saíram são cancelados. */
export async function cancelarLembretes(db: WaDb, reuniaoId: string): Promise<void> {
  await db.from("wa_mensagens").update({ status: "cancelada", motivo: "A chamada foi desmarcada" }).eq("reuniao_id", reuniaoId).in("status", ["fila", "aguardando_aprovacao"]);
}
