// Prancheta da Obra Digital: ideias em planta (headline, tese e o que abordar em cada parte) que o dono escreve
// com as próprias palavras. Também reescreve uma ideia do canteiro parte por parte. O texto final vira pauta na fila.
import { aberturaDe, type Pauta } from "./regras";

export type TipoPlanta = "reel" | "carrossel" | "frase";
export interface ParteDaPlanta { rot: string; sub?: string; guia: string; antes?: string; novo?: boolean }
export interface Rascunho { headline: string; textos: string[]; partes?: ParteDaPlanta[] }
export interface Planta {
  id: string;
  tipo: TipoPlanta;
  headline: string;
  tese: string;
  partes: ParteDaPlanta[];
  ctas: string[];
  rascunho: Rascunho | null;
  status: "nova" | "escrita" | "descartada";
  origem: "claude" | "caixote";
  pauta_id: string | null;
  created_at: string;
  updated_at: string;
}

/** Palavras por segundo de fala (cerca de 150 por minuto). */
export const PALAVRAS_POR_SEGUNDO = 2.5;
export const palavrasDe = (t: string) => (t.trim().match(/\S+/g) ?? []).length;
export const segundosFalados = (textos: string[]) => Math.round(textos.reduce((s, t) => s + palavrasDe(t), 0) / PALAVRAS_POR_SEGUNDO);

/** Faixa do reel: abaixo de 25 s é curto, acima de 50 s é longo. */
export function faixaDoReel(seg: number): "vazio" | "curto" | "ok" | "longo" {
  if (seg <= 0) return "vazio";
  if (seg < 25) return "curto";
  return seg <= 50 ? "ok" : "longo";
}

/** Divide uma pauta do canteiro nas partes da prancheta, com o texto de antes em cada uma. */
export function partesDaPauta(p: Pauta): ParteDaPlanta[] {
  const blocos = p.roteiro.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  if (p.tipo === "frase") return [
    { rot: "A frase do caderno", sub: "até 20 palavras", guia: "Escreva a frase do seu jeito, uma definição que junte duas ideias.", antes: p.aberturas.join("\n") },
    { rot: "Legenda", guia: "Amplie a frase em poucas linhas e termine com uma pergunta fácil.", antes: p.roteiro.trim() },
  ];
  if (p.tipo === "carrossel") {
    const slides = blocos.map((b) => b.replace(/^\d{1,2}\.\s*/, ""));
    return [
      { rot: "Capa", sub: "slide 1", guia: "A frase que para o dedo.", antes: aberturaDe(p) },
      ...slides.map((s, i) => ({ rot: i === slides.length - 1 ? "Fechamento" : `Slide ${i + 2}`, sub: `slide ${i + 2}${i === slides.length - 1 ? " · CTA" : ""}`, guia: i === slides.length - 1 ? "Feche chamando pra agir." : "Termine puxando o próximo slide.", antes: s })),
    ];
  }
  return [
    { rot: "Gancho", sub: "0 a 3 s", guia: "A primeira frase, dita direto pra câmera.", antes: aberturaDe(p) },
    ...blocos.map((b, i) => ({ rot: i === blocos.length - 1 ? "Fechamento" : `Parte ${i + 2}`, sub: i === blocos.length - 1 ? "CTA" : undefined, guia: i === blocos.length - 1 ? "Feche chamando pra agir." : "Diga do seu jeito.", antes: b })),
  ];
}

/** Junta o que ele escreveu nos campos de uma pauta: a primeira parte é a abertura (ou a capa, ou a frase). */
export function montarPauta(tipo: TipoPlanta, textos: string[]): { aberturas: string[]; roteiro: string; segundos: number | null } {
  const t = textos.map((x) => x.trim());
  const [primeira = "", ...resto] = t;
  const cheios = resto.filter(Boolean);
  if (tipo === "frase") return { aberturas: [primeira], roteiro: cheios.join("\n\n"), segundos: null };
  if (tipo === "carrossel") return { aberturas: [primeira], roteiro: cheios.map((s, i) => `${i + 1}. ${s}`).join("\n\n"), segundos: null };
  return { aberturas: [primeira], roteiro: cheios.join("\n\n"), segundos: segundosFalados(t) || null };
}

/** Pode ir pra fila: a primeira parte e pelo menos mais uma escritas. */
export const prontaPraFila = (tipo: TipoPlanta, textos: string[]) => Boolean(textos[0]?.trim()) && (tipo === "frase" || textos.slice(1).some((x) => x.trim()));
