import { TIPOS, type Fonte, type TipoPauta } from "./regras";

// O Revisor: barra texto com cara de IA, número sem fonte e formato que não cabe na gravação.
// Roda no servidor antes de a ideia chegar à tela; o agente recebe a lista e reescreve.

export interface PautaDoAgente { tipo: TipoPauta; titulo: string; aberturas: string[]; roteiro: string; porque: string; observacao: string; fontes: Fonte[]; segundos: number | null }

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Sem acento e em minúsculas. */
const CARA_DE_IA: Array<[RegExp, string]> = [
  [/no cenario atual|nos dias de hoje|no mundo de hoje|em um mundo (em )?que/, "abertura genérica de época"],
  [/cada vez mais/, "\"cada vez mais\""],
  [/\be (fundamental|essencial|crucial|imprescindivel)\b/, "\"é fundamental\" e parecidos"],
  [/\balavan(c|qu)|\bpotencializ|\bimpulsione\b|\brevolucion/, "verbo de anúncio (alavancar, potencializar, revolucionar)"],
  [/\bdesbloque(ie|ar) (o|a|os|as|seu|sua|todo)\b|\bjornada\b|game.?changer|virada de chave|proximo nivel|outro patamar/, "clichê de coach"],
  [/o segredo (para|pra|de|do|da)\b|estrategias? poderosas?|dicas? infalive|descubra (como|os?|as?|\d)/, "chamada de curso"],
  [/nao (e|se trata) (so |apenas )?(sobre|de) .{3,60}[,.;] ?(e|mas|se trata) (sim )?(sobre|de)\b/, "\"não é sobre X, é sobre Y\""],
  [/[—–]/, "travessão"],
  [/na mesma proporcao|\bconta(m)? contra\b/, "expressão que ninguém diz em voz alta"],
  [/na minha (opiniao|visao)|\beu acho que\b|\bpra mim\b/, "amaciador de opinião: afirme direto"],
  [/\becossistema\b|gerar valor|solucao personalizada|estrategia assertiva|\bassertiv/, "jargão de agência"],
  [/isso muda tudo|muda tudo quando|quando (eu )?entendi isso|depois que (eu )?percebi/, "frase-gatilho de transformação"],
  [/me segue (pra|para) mais|curta e compartilhe|gostou\? (curta|segue|comenta)/, "CTA genérico"],
  [/mergulh(e|ar) (no|na|em)|vamos explorar|em resumo|em suma|vale ressaltar|cabe destacar|e importante destacar|no final do dia|a grande questao e|nesse contexto|diante disso/, "frase de texto escrito"],
];

export const palavras = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
/** Números que afirmam alguma coisa. Numeração de tela ou de slide e hora do dia não contam. */
const temNumero = (t: string) => /\d/.test(t.replace(/^\s*(tela|slide)?\s*\d{1,2}[.:)]/gim, "").replace(/\b\d{1,2}(h\d{0,2}|:\d{2})\b/g, ""));

const chaves = (t: string) => new Set(semAcento(t).split(/[^a-z0-9]+/).filter((p) => p.length > 3));
export function parecidos(a: string, b: string): boolean {
  const x = chaves(a), y = chaves(b);
  if (!x.size || !y.size) return semAcento(a).trim() === semAcento(b).trim();
  const comuns = Array.from(x).filter((p) => y.has(p)).length;
  return comuns / Math.min(x.size, y.size) >= 0.75 && comuns >= 2;
}

/** Problemas da pauta, em frases que o agente entende. Lista vazia = aprovada. */
export function revisar(p: PautaDoAgente, recentes: string[]): string[] {
  const falhas: string[] = [];
  const tudo = [p.titulo, ...p.aberturas, p.roteiro].join("\n");
  if (p.aberturas.length !== 3) falhas.push("mande exatamente 3 aberturas");
  if (p.aberturas.some((a) => palavras(a) > 22)) falhas.push("abertura com mais de 22 palavras: não cabe num fôlego");
  if (!p.porque) falhas.push("falta o \"porque\" (por que agora, em uma frase)");
  if (!p.observacao) falhas.push("falta a \"observacao\" (o que conferir antes de gravar)");
  const n = palavras(p.roteiro);
  if (p.tipo === "reel" && (n < 55 || n > 110)) falhas.push(`roteiro com ${n} palavras: o reel pede de 55 a 110`);
  if (p.tipo === "reel" && !p.roteiro.includes("\n\n")) falhas.push("separe as falas do roteiro com uma linha em branco");
  if (p.tipo === "carrossel" && (p.roteiro.match(/^\s*\d{1,2}\./gm)?.length ?? 0) < 4) falhas.push("carrossel precisa de pelo menos 4 slides numerados (1., 2., ...)");
  if (p.tipo === "stories" && (p.roteiro.match(/^\s*tela \d/gim)?.length ?? 0) < 2) falhas.push("stories precisa de pelo menos 2 telas (Tela 1., Tela 2., ...)");
  const limpo = semAcento(tudo);
  for (const [regra, nome] of CARA_DE_IA) { const m = limpo.match(regra); if (m) falhas.push(`${nome}: "${m[0].slice(0, 60)}"`); }
  if (/#\w/.test(tudo)) falhas.push("sem hashtag no texto falado");
  if (/[\u2600-\u27BF]|[\uD83C-\uD83E][\uDC00-\uDFFF]/.test(tudo)) falhas.push("sem emoji no texto falado");
  if (temNumero(tudo) && !p.fontes.length) falhas.push("tem número e nenhuma fonte");
  const igual = recentes.find((r) => parecidos(r, p.titulo));
  if (igual) falhas.push(`tema repetido das últimas semanas: "${igual}"`);
  return falhas;
}

export const nomeDa = (p: { tipo: TipoPauta; titulo: string }) => `${TIPOS[p.tipo].nome} "${p.titulo}"`;
