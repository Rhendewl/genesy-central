// Tráfego — ações na conta de anúncios (pausar, ativar, orçamento). Regras puras:
// o que pode ser feito em cada item, o que vai para a Meta e como ler o erro dela.

export type NivelAcao = "campanha" | "conjunto" | "anuncio";
export type AcaoTrafego = "pausar" | "ativar" | "orcamento";
export type TipoOrcamento = "dia" | "total";

export const TABELA_DO_NIVEL: Record<NivelAcao, "campaigns" | "meta_adsets" | "meta_ads"> = { campanha: "campaigns", conjunto: "meta_adsets", anuncio: "meta_ads" };
export const NOME_DO_NIVEL: Record<NivelAcao, string> = { campanha: "campanha", conjunto: "conjunto", anuncio: "anúncio" };

/** O status guardado (da Meta ou o traduzido das campanhas) como ligado, pausado ou encerrado. */
export function situacao(status: string | null | undefined): "ligado" | "pausado" | "encerrado" {
  const s = (status ?? "").toUpperCase();
  if (s === "ACTIVE" || s === "ATIVA") return "ligado";
  if (s === "PAUSED" || s === "PAUSADA") return "pausado";
  return "encerrado";
}

/** Dá para pausar o que está ligado e ativar o que está pausado. Encerrado não muda por aqui. */
export function acaoDeStatus(status: string | null | undefined): "pausar" | "ativar" | null {
  const s = situacao(status);
  return s === "ligado" ? "pausar" : s === "pausado" ? "ativar" : null;
}

export interface PedidoDeAcao { nivel: NivelAcao; acao: AcaoTrafego; valor?: number; tipo?: TipoOrcamento }

/** Maior orçamento aceito pela tela: acima disso é quase sempre um zero a mais. */
export const ORCAMENTO_MAXIMO = 100_000;

/**
 * Confere o pedido e devolve os campos que vão para a Meta. Orçamento em centavos,
 * como a API pede. Anúncio não tem orçamento. Devolve o erro em texto quando não vale.
 */
export function camposParaMeta(p: PedidoDeAcao): { campos: Record<string, string> } | { erro: string } {
  if (p.acao === "pausar") return { campos: { status: "PAUSED" } };
  if (p.acao === "ativar") return { campos: { status: "ACTIVE" } };
  if (p.nivel === "anuncio") return { erro: "Anúncio não tem orçamento próprio: ele fica no conjunto ou na campanha." };
  const valor = Number(p.valor);
  if (!Number.isFinite(valor) || valor <= 0) return { erro: "Informe um orçamento maior que zero." };
  if (valor > ORCAMENTO_MAXIMO) return { erro: `Orçamento acima de R$ ${ORCAMENTO_MAXIMO.toLocaleString("pt-BR")}: confira o valor. Para valores assim, use o Gerenciador da Meta.` };
  if (p.tipo !== "dia" && p.tipo !== "total") return { erro: "Tipo de orçamento inválido." };
  return { campos: { [p.tipo === "dia" ? "daily_budget" : "lifetime_budget"]: String(Math.round(valor * 100)) } };
}

/** Mudança de orçamento em porcentagem (20 = subiu 20%). Null quando não havia valor antes. */
export function variacao(antes: number | null | undefined, depois: number): number | null {
  return antes && antes > 0 ? Math.round(((depois - antes) / antes) * 100) : null;
}

/** O erro da Meta em português claro, com o que fazer. */
export function traduzirErroDaMeta(mensagem: string, codigo?: number | null): string {
  const m = mensagem.toLowerCase();
  if (codigo === 190 || m.includes("access token") || m.includes("session has")) return "A conexão com a Meta venceu. Reconecte a conta em Integrações e tente de novo.";
  if (codigo === 200 || codigo === 10 || m.includes("permission") || m.includes("not authorized")) return "A conta conectada não tem permissão para alterar anúncios nesta conta. Quem conectou precisa ser anunciante ou administrador dela na Meta.";
  if (codigo === 17 || codigo === 4 || codigo === 80000 || codigo === 80004 || m.includes("rate limit") || m.includes("too many")) return "A Meta limitou as chamadas por alguns minutos. Espere um pouco e tente de novo.";
  if (m.includes("budget") && (m.includes("minimum") || m.includes("too low") || m.includes("at least"))) return `A Meta recusou: o orçamento está abaixo do mínimo para este item. (${mensagem})`;
  if (m.includes("budget") && (m.includes("less than") || m.includes("spent") || m.includes("lower than"))) return `A Meta recusou: o orçamento total não pode ficar abaixo do que já foi gasto. (${mensagem})`;
  if (m.includes("budget")) return `A Meta recusou o orçamento. (${mensagem})`;
  if (m.includes("does not exist") || m.includes("unsupported post")) return "Este item não existe mais na Meta. Sincronize a conta para atualizar a lista.";
  return `A Meta recusou a mudança: ${mensagem}`;
}
