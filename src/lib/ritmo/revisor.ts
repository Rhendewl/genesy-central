import { TIPOS, type Fonte, type TipoPauta } from "./regras";

// O Revisor: barra texto com cara de IA, número sem fonte e formato que não cabe na gravação.
// Roda no servidor antes de a ideia chegar à tela; o agente recebe a lista e reescreve.

export interface PautaDoAgente { tipo: TipoPauta; titulo: string; aberturas: string[]; roteiro: string; porque: string; observacao: string; fontes: Fonte[]; segundos: number | null; legenda?: string | null }

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Sem acento e em minúsculas. */
const CARA_DE_IA: Array<[RegExp, string]> = [
  [/no cenario atual|nos dias de hoje|no mundo de hoje|em um mundo (em )?que/, "abertura genérica de época"],
  [/\be (fundamental|essencial|crucial|imprescindivel)\b/, "\"é fundamental\" e parecidos"],
  [/\balavan(c|qu)|\bpotencializ|\bimpulsione\b|\brevolucion/, "verbo de anúncio (alavancar, potencializar, revolucionar)"],
  [/\bdesbloque(ie|ar) (o|a|os|as|seu|sua|todo)\b|\bjornada\b|game.?changer|virada de chave|proximo nivel|outro patamar/, "clichê de coach"],
  [/o segredo (para|pra|de|do|da)\b|estrategias? poderosas?|dicas? infalive|descubra (como|os?|as?|\d)/, "chamada de curso"],
  [/nao (e|se trata) (so |apenas )?(sobre|de) .{3,60}[,.;] ?(e|mas|se trata) (sim )?(sobre|de)\b/, "\"não é sobre X, é sobre Y\""],
  [/[—–]/, "travessão"],
  [/na mesma proporcao|\bconta(m)? contra\b/, "expressão que ninguém diz em voz alta"],
  [/na minha (opiniao|visao)|\beu acho que\b/, "amaciador de opinião: afirme direto"],
  [/\becossistema\b|gerar valor|solucao personalizada|estrategia assertiva|\bassertiv/, "jargão de agência"],
  [/isso muda tudo|muda tudo quando|quando (eu )?entendi isso|depois que (eu )?percebi/, "frase-gatilho de transformação"],
  [/curta e compartilhe|gostou\? (curta|segue|comenta)/, "CTA genérico"],
  [/aplaus|aplaude|plateia|outro departamento|placar favorito/, "metáfora vazia de copy (ele rejeitou: aplauso, plateia, \"outro departamento\"); diga o literal"],
  [/mergulh(e|ar) (no|na|em)|vamos explorar|em resumo|em suma|vale ressaltar|cabe destacar|e importante destacar|no final do dia|a grande questao e|nesse contexto|diante disso/, "frase de texto escrito"],
];

/** Frases que o guia usa como exemplo de tom. Copiar o molde vira bordão e ele percebe na hora. */
const MOLDES: Array<[RegExp, string]> = [
  [/se tem (uma|um) (coisa|crenca|habito|erro|pratica)[^.?!]{0,40}\b(odeio|detesto)/, "\"se tem uma coisa que eu odeio\""],
  [/mais alguem (percebeu|reparou|notou)/, "\"mais alguém percebeu\""],
  [/por que .{0,50} virou (aceitavel|normal)/, "\"por que X virou aceitável\""],
];
/** Cena genérica: "o corretor liga", "o gestor olha", "o cliente some"... encenar o comportamento dos outros. */
const CENA = /\b(o|a|seu|sua|teu|tua|esse|essa) (corretor|corretora|gestor|gestora|dono|dona|cliente|lead|time|equipe|comprador|pessoa|gerente)( dele| dela| da imobiliaria)? (liga|olha|ve|acha|manda|abre|responde|some|sumiu|entra|chega|pergunta|tenta|visualiza|demora|demorou|entende|volta|recebe|conclui|clica|desiste|pede|marca|esquece|esqueceu|abriu|mandou|ligou|olhou|viu|achou)\b/g;
/** Frase do caderno presa ao imobiliário. */
const NICHO = /imobili|corretor|\blead|\bcrm\b|\bimove(l|is)\b|\bvgv\b|anuncio|trafego|captacao/;

/** Expressões dele que valem uma vez por rodada: repetidas, viram bordão. */
const BORDOES: Array<[RegExp, string]> = [
  [/so que tem um problema/, "\"só que tem um problema\""],
  [/\be e ai que\b/, "\"e é aí que\""],
  [/dinheiro na mesa/, "\"dinheiro na mesa\""],
  [/queima(r|ndo)? (o )?lead/, "\"queimar lead\""],
  [/lead barato tambem nao paga boleto/, "\"lead barato não paga boleto\""],
  [/tente me convencer do contrario/, "\"tente me convencer do contrário\""],
  [/me segue (pra|para) mais/, "\"me segue pra mais\""],
  [/comenta aqui/, "\"comenta aqui\""],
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

/** Hashtags que não trazem público de verdade pro nicho dele. */
const HASHTAG_VAZIA = /^#(instagood|love|follow|followme|like4like|likeforlike|reels|reel|reelsinstagram|viral|fyp|foryou|explore|explorepage|instadaily|photooftheday|trend|trending|sucesso|motivacao)$/;

/** Problemas da legenda: corpo curto e humano, de 3 a 5 hashtags do nicho no fim. Lista vazia = aprovada. */
export function revisarLegenda(legenda: string, fontes: Fonte[]): string[] {
  const falhas: string[] = [];
  const t = legenda.trim();
  if (!t) return ["falta a \"legenda\" do post (com 3 a 5 hashtags no fim)"];
  if (t.length > 2200) falhas.push("legenda passa de 2.200 caracteres");
  const linhas = t.split("\n");
  let fim = linhas.length;
  while (fim > 0 && (/^\s*(#[^\s#]+\s*)+$/.test(linhas[fim - 1]) || !linhas[fim - 1].trim())) fim--;
  const corpo = linhas.slice(0, fim).join("\n"), tags = linhas.slice(fim).join(" ").match(/#[^\s#]+/g) ?? [];
  if (/#[^\s#]/.test(corpo)) falhas.push("hashtag no meio da legenda: deixe todas na última linha");
  if (tags.length < 3 || tags.length > 5) falhas.push(`legenda com ${tags.length} hashtags: use de 3 a 5, no fim`);
  const ruins = tags.filter((h) => !/^#[a-z0-9_]{3,30}$/.test(h));
  if (ruins.length) falhas.push(`hashtag com acento, maiúscula ou símbolo (${ruins.slice(0, 3).join(" ")}): só letras minúsculas sem acento e números`);
  const vazias = tags.filter((h) => HASHTAG_VAZIA.test(h));
  if (vazias.length) falhas.push(`hashtag genérica que não traz o público dele (${vazias.join(" ")}): use do nicho (mercado imobiliário, imobiliária, corretor, João Pessoa) e do tema`);
  if (new Set(tags).size !== tags.length) falhas.push("hashtag repetida");
  const n = palavras(corpo);
  if (n < 20 || n > 160) falhas.push(`legenda com ${n} palavras sem as hashtags: escreva de 20 a 160`);
  const limpo = semAcento(corpo);
  for (const [regra, nome] of CARA_DE_IA) { const m = limpo.match(regra); if (m) falhas.push(`legenda: ${nome}: "${m[0].slice(0, 60)}"`); }
  if ((corpo.match(/[\u2600-\u27BF]|[\uD83C-\uD83E][\uDC00-\uDFFF]/g)?.length ?? 0) > 2) falhas.push("legenda com emoji demais: no máximo 2, com função");
  if (temNumero(corpo) && !fontes.length) falhas.push("legenda tem número e a pauta não tem fonte");
  return falhas;
}

/** Problemas da pauta, em frases que o agente entende. Lista vazia = aprovada. */
export function revisar(p: PautaDoAgente, recentes: string[], irmas: string[] = []): string[] {
  const falhas: string[] = [];
  const tudo = [p.titulo, ...p.aberturas, p.roteiro].join("\n");
  if (p.tipo === "frase") {
    if (p.aberturas.length < 5 || p.aberturas.length > 8) falhas.push("frase: mande de 5 a 8 frases diferentes para o caderno");
    if (p.aberturas.some((a) => palavras(a) > 20)) falhas.push("frase com mais de 20 palavras: não cabe numa página de caderno");
    if (p.aberturas.some((a, i) => p.aberturas.some((b, j) => j < i && parecidos(a, b)))) falhas.push("frases parecidas demais entre si: cada uma precisa ser outra ideia");
    for (const f of revisarLegenda(p.roteiro, p.fontes)) if (!/^legenda com \d+ palavras/.test(f)) falhas.push(f);
    const n = palavras(p.roteiro.replace(/#[^\s#]+/g, ""));
    if (n < 20 || n > 120) falhas.push(`legenda com ${n} palavras: a frase pede de 20 a 120`);
    const presas = p.aberturas.filter((a) => NICHO.test(semAcento(a)));
    if (presas.length > 1) falhas.push(`frases presas ao mercado imobiliário (${presas.length}): a frase fala com qualquer empresário; no máximo 1 pode citar o mercado, nenhuma fala de lead, CRM, corretor ou anúncio`);
  } else {
    if (p.tipo !== "stories") falhas.push(...revisarLegenda(p.legenda ?? "", p.fontes));
    if (p.aberturas.length !== 3) falhas.push("mande exatamente 3 aberturas");
    if (p.aberturas.some((a) => palavras(a) > 22)) falhas.push("abertura com mais de 22 palavras: não cabe num fôlego");
  }
  if (!p.porque) falhas.push("falta o \"porque\" (por que agora, em uma frase)");
  if (!p.observacao) falhas.push("falta a \"observacao\" (o que conferir antes de gravar)");
  const n = palavras(p.roteiro);
  const falado = p.tipo === "frase" ? [p.titulo, ...p.aberturas].join("\n") : tudo;
  if (p.tipo === "reel" && (n < 55 || n > 110)) falhas.push(`roteiro com ${n} palavras: o reel pede de 55 a 110`);
  if (p.tipo === "reel" && !p.roteiro.includes("\n\n")) falhas.push("separe as falas do roteiro com uma linha em branco");
  if (p.tipo === "carrossel" && (p.roteiro.match(/^\s*\d{1,2}\./gm)?.length ?? 0) < 4) falhas.push("carrossel precisa de pelo menos 4 slides numerados (1., 2., ...)");
  if (p.tipo === "stories" && (p.roteiro.match(/^\s*tela \d/gim)?.length ?? 0) < 2) falhas.push("stories precisa de pelo menos 2 telas (Tela 1., Tela 2., ...)");
  const limpo = semAcento(tudo);
  const cenas = semAcento(p.roteiro).match(CENA) ?? [];
  if (cenas.length >= 2) falhas.push(`cena genérica (${cenas.slice(0, 3).map((c) => `"${c}"`).join(", ")}): não encene o que o corretor, o gestor ou o cliente faz; afirme a ideia como visão dele`);
  for (const [m, nome] of MOLDES) if (m.test(limpo)) falhas.push(`molde copiado do guia (${nome}): o exemplo mostra o tom, nunca é fórmula. Escreva a abertura com as palavras desta pauta`);
  const outras = semAcento(irmas.join("\n"));
  for (const [m, nome] of BORDOES) if (m.test(limpo) && m.test(outras)) falhas.push(`bordão repetido no lote (${nome}): já está em outra pauta desta rodada; diga de outro jeito`);
  for (const [regra, nome] of CARA_DE_IA) { const m = limpo.match(regra); if (m) falhas.push(`${nome}: "${m[0].slice(0, 60)}"`); }
  if (/#\w/.test(falado)) falhas.push("sem hashtag no texto falado (as hashtags vão só na legenda)");
  if (/[\u2600-\u27BF]|[\uD83C-\uD83E][\uDC00-\uDFFF]/.test(falado)) falhas.push("sem emoji no texto falado");
  if (temNumero(tudo) && !p.fontes.length) falhas.push("tem número e nenhuma fonte");
  const igual = recentes.find((r) => parecidos(r, p.titulo));
  if (igual) falhas.push(`tema repetido das últimas semanas: "${igual}"`);
  return falhas;
}

export const nomeDa = (p: { tipo: TipoPauta; titulo: string }) => `${TIPOS[p.tipo].nome} "${p.titulo}"`;

/** Planta da prancheta: só headline, tese e o que abordar em cada parte. O texto final é dele. */
export interface PlantaDoAgente { tipo: "reel" | "carrossel" | "frase"; headline: string; tese: string; partes: Array<{ rot: string; sub?: string; guia: string }>; ctas: string[] }

export function revisarPlanta(p: PlantaDoAgente, recentes: string[]): string[] {
  const falhas: string[] = [];
  const h = palavras(p.headline);
  if (h < 3 || h > 16) falhas.push(`headline com ${h} palavras: escreva de 3 a 16`);
  const t = palavras(p.tese);
  if (t < 6 || t > 45) falhas.push(`tese com ${t} palavras: uma frase de 6 a 45 que alguém possa discordar`);
  const [min, max] = p.tipo === "frase" ? [2, 2] : p.tipo === "carrossel" ? [4, 9] : [3, 7];
  if (p.partes.length < min || p.partes.length > max) falhas.push(`${p.tipo}: mande de ${min} a ${max} partes (o carrossel conta a capa e o fechamento)`);
  p.partes.forEach((x, i) => {
    if (!x.rot.trim() || !x.guia.trim()) falhas.push(`parte ${i + 1}: precisa de rótulo e de guia`);
    if (palavras(x.guia) > 45) falhas.push(`parte ${i + 1}: guia com mais de 45 palavras; diga o que abordar e como, curto`);
  });
  if (p.tipo !== "frase" && !p.ctas.length) falhas.push("sugira de 2 a 4 CTAs pro fechamento");
  if (p.ctas.length > 4 || p.ctas.some((c) => palavras(c) > 25)) falhas.push("CTAs: no máximo 4, cada um com até 25 palavras");
  const tudo = semAcento([p.headline, p.tese, ...p.partes.map((x) => x.guia), ...p.ctas].join("\n"));
  for (const [re, nome] of CARA_DE_IA) if (re.test(tudo)) falhas.push(`cara de IA: ${nome}`);
  for (const [m, nome] of MOLDES) if (m.test(tudo)) falhas.push(`molde copiado do guia (${nome})`);
  const igual = recentes.find((r) => parecidos(r, p.headline));
  if (igual) falhas.push(`tema repetido: parece "${igual}"`);
  return falhas;
}
