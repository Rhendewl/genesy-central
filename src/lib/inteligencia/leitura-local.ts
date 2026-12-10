// ─────────────────────────────────────────────────────────────────────────────
// Leitura local de criativos: sem IA. Recebe as linhas que o OCR leu na arte e a
// copy do anúncio, e por regras acha a frase que prende, classifica o gancho,
// extrai a oferta, os gatilhos e a chamada. Função pura (testes em __tests__).
// ─────────────────────────────────────────────────────────────────────────────

import { GANCHO_POR_ID, normalizarLeitura, type GanchoId, type LeituraCriativo } from "./criativos";

export interface LinhaLida { texto: string; altura: number; confianca: number; y: number }

export interface EntradaLocal {
  linhas: LinhaLida[] | null;
  copy: { texto: string | null; titulo: string | null; descricao: string | null; cta: string | null };
}

/** minúsculas e sem acento, para casar as regras. */
export const simples = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const BAIRROS = "cabo branco|manaira|tambau|bessa|altiplano|intermares|cabedelo|jardim oceania|ponta do seixas|seixas|poco|jacare|miramar|aeroclube|bancarios|portal do sol|joao pessoa";

/** Regras de cada gancho: [expressão, peso]. Casam no texto sem acento. */
const REGRAS: Record<Exclude<GanchoId, "outro">, Array<[RegExp, number]>> = {
  preco_condicao: [[/\bentrada\b/, 3], [/parcela/, 3], [/r\$\s?\d/, 2], [/a partir de/, 2], [/minha casa,? minha vida|\bmcmv\b/, 3], [/financ/, 2], [/fgts/, 2], [/direto com a construtora|sem juros|facilitad/, 2], [/desconto|condic(ao|oes) especia/, 2], [/cabe no (seu )?bolso/, 2]],
  localizacao: [[/praia|beira[- ]?mar|\borla\b|pe na areia|(perto|pertinho|frente|lado) (do|ao) mar|\blitoral\b/, 3], [/vista (para o |pro )?mar|vista definitiva/, 3], [/\d+\s?m (da|do|de)\b|metros (da|do|de)\b|\bquadras? d/, 3], [new RegExp(`\\b(${BAIRROS})\\b`), 2], [/localiza|endereco|ao lado d|perto d|melhor regiao/, 2]],
  investimento: [[/investi/, 3], [/\brenda\b|rentab|retorno|lucr/, 3], [/valoriz/, 3], [/temporada|airbnb|aluguel/, 2], [/patrimonio|\broi\b|dolar|euro|dolarizad/, 2]],
  escassez: [[/ultim[ao]s?\b/, 3], [/pre[- ]?lancamento/, 3], [/\blancamento\b/, 1], [/tabela (nova|sobe|de lancamento)|reajuste/, 3], [/restam|esgot|apenas \d+|so \d+ unidades|poucas unidades/, 3], [/so ate|ate o dia|tempo limitado|nao perca|garanta (ja|a sua|o seu)|corra/, 2]],
  estilo_vida: [[/qualidade de vida|estilo de vida/, 3], [/viver|morar|acordar|rotina|sua familia|seus filhos/, 2], [/lazer completo|tranquilidade|natureza|por do sol|exclusivid/, 2], [/sonho/, 1]],
  prova: [[/construtora/, 2], [/entreg(ue|amos|a no prazo)|no prazo/, 3], [/\d+ anos de|anos de historia|predios entregues|obras entregues/, 3], [/vendid|\d+% vendido|familias/, 3], [/credibilidade|seguranca|garantia|premiad|referencia/, 2]],
  produto: [[/\d\s?(quartos?|suites?|dorms?)/, 3], [/\bstudios?\b|\bflat\b|\blofts?\b|cobertura|duplex|garden/, 2], [/rooftop|piscina|varanda|academia|coworking|spa\b|lazer/, 2], [/\d+\s?m2|\d+\s?m²|metros quadrados|planta/, 2], [/acabamento|alto padrao|design|automacao/, 2]],
  curiosidade: [[/\?/, 2], [/voce sabia|descubra|o segredo|por que|imagine|ja pensou|o que (ninguem|poucos)/, 3]],
};

const GATILHOS_REGRAS: Array<[string, RegExp]> = [
  ["escassez", /ultim[ao]s?\b|restam|esgot|apenas \d+|poucas unidades/],
  ["urgencia", /so ate|ate o dia|hoje|agora|tempo limitado|tabela (nova|sobe)|reajuste|corra/],
  ["prova_social", /vendid|familias|clientes|\d+% vendido/],
  ["autoridade", /construtora|\d+ anos de|premiad|referencia|entregues/],
  ["novidade", /lancamento|novo|novidade|inedit/],
  ["exclusividade", /exclusiv|unic[oa]|privativ|alto padrao|seleto/],
  ["ganho", /renda|valoriz|lucr|retorno|rentab|investi/],
  ["medo_perder", /nao perca|antes que|perder/],
  ["pertencimento", /sua familia|comunidade|vizinhanca/],
  ["curiosidade", /\?|voce sabia|descubra|imagine/],
  ["facilidade", /facilit|sem burocracia|direto com|parcela|sem entrada|fgts/],
  ["seguranca", /seguranca|garantia|juridic|escritura|no prazo/],
];

const CTA_TIPO: Record<string, string> = {
  LEARN_MORE: "Saiba mais", SIGN_UP: "Cadastre-se", CONTACT_US: "Fale conosco", SEND_MESSAGE: "Enviar mensagem",
  WHATSAPP_MESSAGE: "Chamar no WhatsApp", MESSAGE_PAGE: "Enviar mensagem", GET_QUOTE: "Pedir orçamento", APPLY_NOW: "Inscreva-se",
  BOOK_NOW: "Agendar", BOOK_TRAVEL: "Agendar", GET_OFFER: "Ver oferta", SUBSCRIBE: "Assinar", CALL_NOW: "Ligar agora", SHOP_NOW: "Ver mais",
};
const CTA_ARTE = /\b(fale|saiba|clique|chame|agende|garanta|reserve|conhe[cç]a|cadastre|quero|envie|simule|visite|acesse|toque|mande|solicite|baixe|receba)\b/i;

/** Linhas confiáveis: confiança mínima, com letras de verdade. */
function linhasBoas(linhas: LinhaLida[]) {
  return linhas
    .map((l) => ({ ...l, texto: l.texto.replace(/[|_~`^]+/g, " ").replace(/\s+/g, " ").trim() }))
    .filter((l) => l.confianca >= 55 && l.texto.length >= 3 && (l.texto.match(/[a-zà-ú]/gi)?.length ?? 0) >= 2);
}

/**
 * Agrupa as linhas da arte em blocos: linhas seguidas, de tamanho parecido e
 * próximas formam um bloco (um título em várias linhas, um parágrafo).
 */
export function blocosDaArte(linhas: LinhaLida[]): Array<{ texto: string; altura: number; linhas: number }> {
  const ordem = [...linhasBoas(linhas)].sort((a, b) => a.y - b.y);
  const grupos: LinhaLida[][] = [];
  for (const l of ordem) {
    const g = grupos[grupos.length - 1];
    if (g) {
      const ultima = g[g.length - 1];
      const media = g.reduce((s, x) => s + x.altura, 0) / g.length;
      const razao = l.altura / media;
      // bbox de linha sem descendentes (ex.: "Nordeste") é menor que a de linha com "g", "p", "$"
      if (razao >= 0.65 && razao <= 1.55 && l.y - ultima.y <= Math.max(ultima.altura, media) * 2) {
        g.push(l);
        continue;
      }
    }
    grupos.push([l]);
  }
  return grupos.map((g) => ({
    texto: g.map((l) => l.texto).join(" ").replace(/\s+/g, " ").trim(),
    altura: [...g.map((l) => l.altura)].sort((a, b) => a - b)[Math.floor(g.length / 2)],
    linhas: g.length,
  }));
}

/** A frase de destaque da arte: o bloco de letra maior com pelo menos duas palavras (sem a chamada). */
export function headlineDaArte(linhas: LinhaLida[]): string | null {
  const blocos = blocosDaArte(linhas).filter((b) => b.texto.split(" ").length >= 2 && !(CTA_ARTE.test(b.texto) && b.texto.split(" ").length <= 6));
  if (!blocos.length) return null;
  const maior = [...blocos].sort((a, b) => b.altura - a.altura || b.texto.length - a.texto.length)[0];
  return maior.texto.slice(0, 200);
}

function primeiraFrase(texto: string | null) {
  if (!texto) return null;
  const linha = texto.split(/\n+/).map((l) => l.trim()).find((l) => l.replace(/[^a-zà-ú]/gi, "").length >= 8);
  if (!linha) return null;
  return (linha.match(/^.{8,160}?[.!?](\s|$)/)?.[0] ?? linha).trim().slice(0, 200);
}

const valor = (t: string) => t.replace(/\s+/g, " ").trim();

/** Preço, entrada, parcelas e condição, como estão escritos. */
export function extrairOferta(texto: string) {
  const dinheiro = String.raw`r\$\s?[\d.,]+(?:\s?(?:mil|mi|milh(?:ão|ões|ao|oes)))?`;
  const entrada = texto.match(new RegExp(String.raw`entrada\s*(?:de|a partir de|:)?\s*(${dinheiro}|\d+\s?%|zero|facilitada|parcelada|em até \d+x)`, "i"))?.[1] ?? null;
  const parcelas = texto.match(new RegExp(String.raw`(?:parcelas?|mensais|mensalidades?)\s*(?:de|a partir de|:)?\s*(${dinheiro})`, "i"))?.[1]
    ?? texto.match(/(\d{2,3}\s?x\s?(?:de\s)?r\$\s?[\d.,]+)/i)?.[1] ?? null;
  const usados = new Set([entrada, parcelas].filter(Boolean).map((v) => simples(v!)));
  const precos = Array.from(texto.matchAll(new RegExp(`(?:a partir de\\s*)?${dinheiro}`, "gi"))).map((m) => m[0]).filter((p) => !Array.from(usados).some((u) => simples(p).includes(u.replace(/^a partir de\s*/, ""))));
  const preco = precos.find((p) => /mil|mi|milh|a partir/i.test(p)) ?? precos[0] ?? null;
  const condicao = texto.match(/(direto com a construtora|sem juros|minha casa,? minha vida|\bmcmv\b|use (seu|o) fgts|financiamento banc[aá]rio|sem entrada)/i)?.[1] ?? null;
  return { preco: preco && valor(preco), entrada: entrada && valor(entrada), parcelas: parcelas && valor(parcelas), condicao: condicao && valor(condicao) };
}

function pontuar(texto: string, peso: number, placar: Map<GanchoId, { pontos: number; trecho: string | null }>, original: string) {
  const s = simples(texto);
  for (const [id, regras] of Object.entries(REGRAS) as Array<[GanchoId, Array<[RegExp, number]>]>) {
    for (const [re, p] of regras) {
      const m = s.match(re);
      if (!m) continue;
      const atual = placar.get(id) ?? { pontos: 0, trecho: null };
      atual.pontos += p * peso;
      if (!atual.trecho && m.index !== undefined) atual.trecho = trechoEm(original, m.index, m[0].length);
      placar.set(id, atual);
    }
  }
}

/** O pedaço da frase em volta da palavra que casou (o texto sem acento tem o mesmo tamanho do original). */
function trechoEm(original: string, inicio: number, tamanho: number) {
  const a = Math.max(0, original.lastIndexOf(" ", Math.max(0, inicio - 28)) + 1);
  let b = original.indexOf(" ", Math.min(original.length, inicio + tamanho + 28));
  if (b < 0) b = original.length;
  return original.slice(a, b).replace(/\s+/g, " ").trim().replace(/^[,.;:!?-]+|[,;:-]+$/g, "");
}

function publicoProvavel(s: string): string | null {
  if (/portugal|eua|estados unidos|exterior|europa|euro|dolar|de fora|morar fora/.test(s)) return "Investidor de fora, inclusive do exterior";
  if (/minha casa,? minha vida|\bmcmv\b|sair do aluguel|primeiro imovel|fgts/.test(s)) return "Quem compra o primeiro imóvel";
  if (/cobertura|alto padrao|4 suites|\b4 quartos|luxo/.test(s)) return "Alto padrão";
  if (/investi|renda|temporada|airbnb|valoriz/.test(s)) return "Investidor";
  if (/familia|filhos|3 quartos|escola/.test(s)) return "Família que vai morar";
  return null;
}

/** Leitura por regras. `imagemLida` diz se houve arte para o OCR. */
export function lerLocal(entrada: EntradaLocal): LeituraCriativo {
  const linhas = entrada.linhas ? linhasBoas(entrada.linhas).sort((a, b) => a.y - b.y) : [];
  const textoArte = linhas.map((l) => l.texto).join(" | ") || null;
  const headline = entrada.linhas ? headlineDaArte(entrada.linhas) : null;
  const copy = [entrada.copy.titulo, entrada.copy.texto, entrada.copy.descricao].filter(Boolean).join("\n");

  const placar = new Map<GanchoId, { pontos: number; trecho: string | null }>();
  if (headline) pontuar(headline, 2.5, placar, headline);
  if (textoArte) pontuar(textoArte, 1, placar, textoArte);
  if (entrada.copy.titulo) pontuar(entrada.copy.titulo, 1.5, placar, entrada.copy.titulo);
  if (entrada.copy.texto) pontuar(entrada.copy.texto, 0.7, placar, entrada.copy.texto);

  const ordem = Array.from(placar.entries()).sort((a, b) => b[1].pontos - a[1].pontos);
  const [primeiro, segundo] = ordem;
  const gancho: GanchoId = primeiro && primeiro[1].pontos >= 2 ? primeiro[0] : "outro";
  const secundario = segundo && segundo[1].pontos >= Math.max(3, primeiro[1].pontos * 0.45) ? segundo[0] : null;

  const tudo = [textoArte, copy].filter(Boolean).join("\n");
  const s = simples(tudo);
  const frase = headline ?? entrada.copy.titulo ?? primeiraFrase(entrada.copy.texto);
  const ctaArte = linhas.find((l) => CTA_ARTE.test(l.texto) && l.texto.split(" ").length <= 6)?.texto ?? null;
  const cat = GANCHO_POR_ID.get(gancho)!;

  return normalizarLeitura({
    texto_imagem: textoArte,
    headline,
    frase_gancho: frase,
    gancho,
    gancho_secundario: secundario,
    angulo: primeiro ? primeiro[1].trecho : null,
    promessa: null,
    oferta: extrairOferta(tudo),
    gatilhos: GATILHOS_REGRAS.filter(([, re]) => re.test(s)).map(([id]) => id).slice(0, 4),
    cta: ctaArte ?? (entrada.copy.cta ? CTA_TIPO[entrada.copy.cta] ?? null : null),
    publico: publicoProvavel(s),
    visual: null,
    tese: gancho === "outro" ? null : `${cat.tese} (tese padrão do gancho ${cat.rotulo.toLowerCase()}; leitura sem IA)`,
  }, Boolean(entrada.linhas && linhas.length));
}
