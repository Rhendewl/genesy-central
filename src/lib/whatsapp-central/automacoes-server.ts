import { passoPrecisaDeModelo, submeterModelo } from "./engine";
import { normalizarGatilhoConfig, normalizarPassos, pendenciasDaAutomacao } from "./rules";
import type { WaDb } from "./server";
import type { WaGatilhoTipo, WaPasso } from "./types";

export const GATILHOS: WaGatilhoTipo[] = ["lead_novo", "entrou_etapa", "tag_adicionada", "mensagem_recebida", "sem_resposta", "fora_horario"];

export function lerAutomacao(body: Record<string, unknown>) {
  const gatilho = GATILHOS.includes(body.gatilho_tipo as WaGatilhoTipo) ? (body.gatilho_tipo as WaGatilhoTipo) : null;
  if (!gatilho) return null;
  return {
    nome: String(body.nome ?? "").trim().slice(0, 120),
    gatilho_tipo: gatilho,
    gatilho_config: normalizarGatilhoConfig(gatilho, body.gatilho_config),
    passos: normalizarPassos(body.passos),
    parar_ao_responder: body.parar_ao_responder !== false,
  };
}

/**
 * Mensagem de automação que sai sem o lead ter escrito antes precisa de modelo
 * aprovado. Cada passo ganha o seu; mudar o texto devolve o modelo para análise.
 */
export async function sincronizarModelosDosPassos(db: WaDb, ownerId: string, automacao: { nome: string; gatilho_tipo: WaGatilhoTipo; passos: WaPasso[] }): Promise<WaPasso[]> {
  if (!passoPrecisaDeModelo(automacao.gatilho_tipo)) return automacao.passos.map((p) => ({ ...p, modelo_id: null }));
  const ids = automacao.passos.map((p) => p.modelo_id).filter((id): id is string => Boolean(id));
  const { data } = ids.length ? await db.from("wa_modelos").select("id, corpo, midia_url, origem").eq("owner_id", ownerId).in("id", ids) : { data: [] };
  const existentes = new Map((data ?? []).map((m) => [String(m.id), m]));
  const passos: WaPasso[] = [];
  for (let i = 0; i < automacao.passos.length; i++) {
    const passo = automacao.passos[i];
    if (!passo.corpo.trim() && !passo.midia_url) {
      passos.push({ ...passo, modelo_id: null });
      continue;
    }
    const midia = { midia_tipo: passo.midia_tipo, midia_url: passo.midia_url, midia_nome: passo.midia_nome };
    const nome = `${automacao.nome || "Automação"}: mensagem ${i + 1}`.slice(0, 120);
    const atual = passo.modelo_id ? existentes.get(passo.modelo_id) : null;
    if (atual && atual.origem === "automacao") {
      if (atual.corpo !== passo.corpo || atual.midia_url !== passo.midia_url) {
        await db.from("wa_modelos").update({ nome, corpo: passo.corpo, ...midia, status: "em_analise", motivo_recusa: null }).eq("id", atual.id);
        await submeterModelo(db, ownerId, String(atual.id));
      }
      passos.push(passo);
      continue;
    }
    const { data: novo, error } = await db
      .from("wa_modelos")
      .insert({ owner_id: ownerId, nome, categoria: "marketing", corpo: passo.corpo, ...midia, status: "em_analise", origem: "automacao" })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await submeterModelo(db, ownerId, String(novo.id));
    passos.push({ ...passo, modelo_id: String(novo.id) });
  }
  return passos;
}

export { pendenciasDaAutomacao };
