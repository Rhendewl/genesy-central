import Anthropic from "@anthropic-ai/sdk";

export interface ImagemParaIa {
  id: string;
  legenda: string;
  base64: string;
  tipo: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
}

/**
 * Nota de 0 a 10 para o quanto cada foto passa uma imagem profissional e
 * corporativa do cliente (imóveis, lançamentos, escritório, equipe, retrato de
 * trabalho, entrega de chaves). Família, lazer e vida pessoal ficam baixos.
 * Devolve null sem chave de IA ou se a leitura falhar: aí vale a legenda.
 */
export async function notasProfissionais(imagens: ImagemParaIa[]): Promise<Map<string, number> | null> {
  if (!process.env.ANTHROPIC_API_KEY || !imagens.length) return null;
  try {
    const ai = new Anthropic({ timeout: 40_000, maxRetries: 1 });
    const content: Anthropic.ContentBlockParam[] = [];
    imagens.forEach((im, i) => {
      content.push({ type: "text", text: `Foto ${i + 1}. Legenda: ${im.legenda.replace(/\s+/g, " ").slice(0, 200) || "(sem legenda)"}` });
      content.push({ type: "image", source: { type: "base64", media_type: im.tipo, data: im.base64 } });
    });
    content.push({
      type: "text",
      text:
        "Estas são fotos do Instagram de um cliente do mercado imobiliário (imobiliária, corretor ou construtora). " +
        "Vamos usar uma delas na capa de uma apresentação comercial e ela precisa passar imagem profissional e corporativa. " +
        "Dê a cada foto uma nota de 0 a 10: 10 = imóvel, fachada, decorado, lançamento, escritório, equipe, evento do setor, " +
        "retrato de trabalho bem produzido ou entrega de chaves; 0 = família, filhos, viagem, festa, lazer ou vida pessoal. " +
        "Considere também a qualidade da foto. Responda só com JSON no formato {\"notas\":[n1,n2,...]} na mesma ordem.",
    });
    const res = await ai.messages.create({
      model: process.env.APRESENTACOES_IA_MODEL || "claude-sonnet-5-5",
      max_tokens: 300,
      messages: [{ role: "user", content }],
    });
    const texto = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
    const json = JSON.parse(texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1)) as { notas?: unknown[] };
    const notas = new Map<string, number>();
    imagens.forEach((im, i) => {
      const n = Number(json.notas?.[i]);
      if (Number.isFinite(n)) notas.set(im.id, Math.max(0, Math.min(10, n)));
    });
    return notas.size ? notas : null;
  } catch (e) {
    console.error("[apresentacoes/instagram] leitura das fotos", e);
    return null;
  }
}
