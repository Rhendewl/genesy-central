import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { GANCHOS, GATILHOS, MODELO_LOCAL, normalizarLeitura, type CriativoResumo, type LeituraCriativo } from "./criativos";
import { lerLocal } from "./leitura-local";
import { lerTexto } from "./ocr";

export const iaCriativosDisponivel = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const MODELO_CRIATIVOS = () => process.env.INTELIGENCIA_IA_MODEL || "claude-sonnet-5-5";

const MAX_BYTES = 8 * 1024 * 1024;

/** Baixa a arte do anúncio. Devolve null se não der (link expirado, arquivo grande, não é imagem). */
export async function baixarArte(url: string | null): Promise<Buffer | null> {
  if (!url || !/^https:\/\//i.test(url)) return null;
  try {
    const resposta = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: "follow" });
    if (!resposta.ok) return null;
    if (Number(resposta.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
    const bytes = Buffer.from(await resposta.arrayBuffer());
    if (bytes.length > MAX_BYTES || bytes.length < 200) return null;
    await sharp(bytes, { failOn: "none" }).metadata();
    return bytes;
  } catch {
    return null;
  }
}

const INSTRUCOES = `Você analisa criativos de anúncios imobiliários (Meta Ads) de João Pessoa e Cabedelo, na Paraíba.
Leia a arte (se houver) e a copy do anúncio e responda SÓ com um objeto JSON, sem texto antes ou depois, com estas chaves:
{
  "texto_imagem": "todo o texto visível na arte, na ordem de leitura, separado por ' | ' (null se não houver arte ou texto)",
  "headline": "a frase principal da arte ou, sem arte, do anúncio",
  "frase_gancho": "a frase exata que faz a pessoa parar de rolar o feed",
  "gancho": "uma categoria",
  "gancho_secundario": "outra categoria ou null",
  "angulo": "em até 12 palavras, o ângulo do anúncio (ex.: renda de temporada para quem mora fora)",
  "promessa": "o que o comprador ganha, em até 15 palavras, ou null",
  "oferta": { "preco": "texto do preço ou null", "entrada": "texto da entrada ou null", "parcelas": "texto das parcelas ou null", "condicao": "outra condição comercial ou null" },
  "gatilhos": ["até 4 ids de gatilho"],
  "cta": "a chamada para ação da arte ou do anúncio, ou null",
  "publico": "para quem o anúncio fala, em até 12 palavras",
  "visual": "o que a imagem mostra, em até 20 palavras (fachada, decorado, vista, pessoa, planta, mapa…)",
  "tese": "em 1 ou 2 frases, por que este gancho tende a prender este público"
}
Categorias de gancho: ${GANCHOS.map((g) => `${g.id} (${g.rotulo}: ${g.exemplo})`).join("; ")}.
Ids de gatilho: ${Object.keys(GATILHOS).join(", ")}.
Copie os textos da arte exatamente como estão (mantenha números e acentos). Não invente nada que não esteja na arte ou na copy.`;

/** Lê um criativo com o modelo. Lança erro se a chamada falhar. */
export async function lerComIa(c: CriativoResumo, arte: Buffer | null): Promise<{ leitura: LeituraCriativo; modelo: string }> {
  const imagem = arte ? (await sharp(arte, { failOn: "none" }).rotate().resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()).toString("base64") : null;
  const copy = [
    `Nome do anúncio: ${c.nome}`,
    c.campanha && `Campanha: ${c.campanha}`,
    `Formato: ${c.formato ?? "desconhecido"}${c.formato === "video" ? " (a imagem é a capa do vídeo)" : c.formato === "carrossel" ? " (a imagem é o primeiro card)" : ""}`,
    c.copy.titulo && `Título: ${c.copy.titulo}`,
    c.copy.texto && `Texto principal: ${c.copy.texto}`,
    c.copy.descricao && `Descrição: ${c.copy.descricao}`,
    c.copy.cta && `Botão: ${c.copy.cta}`,
    !imagem && "(arte indisponível: analise só a copy)",
  ].filter(Boolean).join("\n");

  const content: Anthropic.ContentBlockParam[] = [];
  if (imagem) content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: imagem } });
  content.push({ type: "text", text: `${copy}\n\n${INSTRUCOES}` });

  const modelo = MODELO_CRIATIVOS();
  const ai = new Anthropic({ timeout: 45_000, maxRetries: 1 });
  const res = await ai.messages.create({ model: modelo, max_tokens: 1500, messages: [{ role: "user", content }] });
  const texto = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
  const inicio = texto.indexOf("{"), fim = texto.lastIndexOf("}");
  if (inicio < 0 || fim <= inicio) throw new Error("A IA não devolveu a leitura no formato esperado");
  return { leitura: normalizarLeitura(JSON.parse(texto.slice(inicio, fim + 1)), Boolean(imagem), "ia"), modelo };
}

/** Lê sem IA: OCR da arte + regras sobre o texto e a copy. */
export async function lerSemIa(c: CriativoResumo, arte: Buffer | null): Promise<{ leitura: LeituraCriativo; modelo: string }> {
  const linhas = arte ? await lerTexto(arte).catch((e) => { console.error("[inteligencia/ocr]", c.id, e); return null; }) : null;
  return { leitura: { ...lerLocal({ linhas, copy: c.copy }), metodo: "local" }, modelo: MODELO_LOCAL };
}

/** Erros da IA que não passam sozinhos em minutos: sem crédito, chave inválida, sem permissão. */
export const erroDeConta = (e: unknown) => /credit balance|billing|invalid x-api-key|authentication|permission|401|403/i.test(e instanceof Error ? e.message : String(e));
