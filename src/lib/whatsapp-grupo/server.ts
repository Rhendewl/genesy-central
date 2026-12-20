import type { WaDb } from "@/lib/whatsapp-central/server";
import { AstraCallsClient, astraCallsConfig } from "@/lib/whatsapp-nurture/astracalls";
import { CONFIG_COLUNAS, ErroGrupo, MAX_TEXTO_GRUPO, POST_COLUNAS, linhaParaGrupoConfig, linhaParaPost, validarPost, type GrupoConfig, type GrupoPost } from "./rules";

export function clienteAstra(): AstraCallsClient | null {
  const cfg = astraCallsConfig();
  return cfg ? new AstraCallsClient(cfg) : null;
}

export async function carregarGrupoConfig(db: WaDb, ownerId: string): Promise<GrupoConfig> {
  const { data } = await db.from("wa_grupo_config").select(CONFIG_COLUNAS).eq("owner_id", ownerId).maybeSingle();
  return linhaParaGrupoConfig(data);
}

/** Postagens dos últimos 30 dias e todas as futuras, em ordem de envio. */
export async function listarPosts(db: WaDb, ownerId: string, opcoes: { de?: Date; ate?: Date; limite?: number } = {}): Promise<GrupoPost[]> {
  const de = opcoes.de ?? new Date(Date.now() - 30 * 86_400_000);
  let consulta = db.from("wa_grupo_posts").select(POST_COLUNAS).eq("owner_id", ownerId).gte("agendada_para", de.toISOString());
  if (opcoes.ate) consulta = consulta.lte("agendada_para", opcoes.ate.toISOString());
  const { data, error } = await consulta.order("agendada_para", { ascending: true }).limit(opcoes.limite ?? 400);
  if (error) throw new Error(error.message);
  return (data ?? []).map(linhaParaPost);
}

export async function criarPosts(db: WaDb, ownerId: string, itens: Record<string, unknown>[], origem: "manual" | "claude"): Promise<GrupoPost[]> {
  const linhas = itens.map((item, i) => {
    try {
      return { owner_id: ownerId, origem, ...validarPost(item) };
    } catch (e) {
      if (e instanceof ErroGrupo && itens.length > 1) throw new ErroGrupo(`Postagem ${i + 1}: ${e.message}`);
      throw e;
    }
  });
  const { data, error } = await db.from("wa_grupo_posts").insert(linhas).select(POST_COLUNAS);
  if (error) throw new Error(error.message);
  return (data ?? []).map(linhaParaPost).sort((a, b) => a.agendada_para.localeCompare(b.agendada_para));
}

/** Campos de configuração que o painel pode mudar (o resto é estado da fila). */
export function lerConfigDoPainel(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const txt = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").slice(0, MAX_TEXTO_GRUPO) : "");
  const inteiro = (v: unknown, min: number, max: number, nome: string) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) throw new ErroGrupo(`${nome} fora do intervalo.`);
    return n;
  };
  if ("grupo_jid" in body) {
    const jid = String(body.grupo_jid ?? "").trim();
    if (jid && !/@g\.us$/.test(jid)) throw new ErroGrupo("Escolha um grupo da lista.");
    out.grupo_jid = jid || null;
    out.grupo_nome = String(body.grupo_nome ?? "").trim().slice(0, 120) || null;
    // Trocou de grupo: a contagem de quem já foi recebido recomeça.
    out.participantes_vistos = null;
    out.sala_aberta_em = null;
  }
  if ("ativo" in body) out.ativo = body.ativo === true;
  if ("sala_ativa" in body) out.sala_ativa = body.sala_ativa === true;
  if ("sala_dia" in body) out.sala_dia = inteiro(body.sala_dia, 0, 6, "Dia da sala");
  if ("sala_inicio_min" in body) out.sala_inicio_min = inteiro(body.sala_inicio_min, 0, 1439, "Início da sala");
  if ("sala_fim_min" in body) out.sala_fim_min = inteiro(body.sala_fim_min, 1, 1440, "Fim da sala");
  if ("sala_msg_abrir" in body) out.sala_msg_abrir = txt(body.sala_msg_abrir);
  if ("sala_msg_fechar" in body) out.sala_msg_fechar = txt(body.sala_msg_fechar);
  if ("boas_vindas_ativa" in body) out.boas_vindas_ativa = body.boas_vindas_ativa === true;
  if ("boas_vindas_hora" in body) out.boas_vindas_hora = inteiro(body.boas_vindas_hora, 0, 23, "Hora das boas-vindas");
  if ("boas_vindas_texto" in body) out.boas_vindas_texto = txt(body.boas_vindas_texto);
  if (out.sala_inicio_min !== undefined && out.sala_fim_min !== undefined && Number(out.sala_fim_min) <= Number(out.sala_inicio_min)) {
    throw new ErroGrupo("A sala precisa fechar depois de abrir.");
  }
  return out;
}
