import sharp from "sharp";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { LP_LARGURAS, LP_MINIATURA, caminhoNoBucket } from "./imagem";
import { LP_BUCKET } from "./server";
import type { LpConteudo } from "./types";

// Versões prontas das fotos (AVIF e WebP em cada largura), guardadas no mesmo
// bucket em "<dono>/<página>/v1/<arquivo>-<largura>.<formato>". São feitas uma
// vez, em segundo plano, quando a página é publicada ou aberta pela primeira
// vez. Converter para AVIF leva segundos por foto: nunca na frente do visitante.

export type Formato = "avif" | "webp";
export interface VersaoPronta {
  corpo: Buffer;
  formato: Formato;
  /** false = resposta provisória (WebP na hora); a versão final ainda está sendo feita. */
  definitiva: boolean;
}

// Mudou a qualidade ou o modo de gerar? Trocar a pasta (v2) refaz tudo.
const PASTA = "v1";
const MEMORIA_MAX = 48 * 1024 * 1024;

interface Estado {
  memoria: Map<string, Buffer>;
  bytes: number;
  fila: Promise<unknown>;
  naFila: Set<string>;
  paginas: Set<string>;
}
// globalThis: rotas e páginas do Next ficam em pacotes separados no mesmo processo.
const estado: Estado = ((globalThis as { __lpImagens?: Estado }).__lpImagens ??= { memoria: new Map(), bytes: 0, fila: Promise.resolve(), naFila: new Set(), paginas: new Set() });

export function chaveDaVersao(caminho: string, largura: number, formato: Formato): string {
  const [dono, pagina, arquivo] = caminho.split("/");
  return `${dono}/${pagina}/${PASTA}/${arquivo.replace(/\.[^.]+$/, "")}-${largura}.${formato}`;
}

function lembrar(chave: string, corpo: Buffer) {
  const antigo = estado.memoria.get(chave);
  if (antigo) estado.bytes -= antigo.length;
  estado.memoria.delete(chave);
  estado.memoria.set(chave, corpo);
  estado.bytes += corpo.length;
  // Sai a usada há mais tempo (Map guarda a ordem).
  for (const [k, v] of Array.from(estado.memoria)) {
    if (estado.bytes <= MEMORIA_MAX) break;
    estado.memoria.delete(k);
    estado.bytes -= v.length;
  }
}

async function baixar(chave: string): Promise<Buffer | null> {
  const { data } = await createAdminSupabaseClientSemCache().storage.from(LP_BUCKET).download(chave);
  return data ? Buffer.from(await data.arrayBuffer()) : null;
}

async function converter(original: Buffer, largura: number, formato: Formato): Promise<Buffer> {
  const foto = sharp(original).rotate().resize({ width: largura, withoutEnlargement: true });
  if (largura === LP_MINIATURA) return foto.webp({ quality: 40 }).toBuffer();
  return formato === "avif" ? foto.avif({ quality: 52, effort: 3 }).toBuffer() : foto.webp({ quality: 76, effort: 4 }).toBuffer();
}

async function guardar(chave: string, corpo: Buffer, formato: Formato) {
  lembrar(chave, corpo);
  const { error } = await createAdminSupabaseClientSemCache().storage.from(LP_BUCKET).upload(chave, corpo, { contentType: `image/${formato}`, cacheControl: "31536000", upsert: true });
  if (error) console.warn("[landing-pages] não guardou a versão da imagem", chave, error.message);
}

/** Uma conversão por vez, para não disputar o processador com quem está usando a plataforma. */
function enfileirar(caminho: string, larguras: readonly number[]) {
  const novas = larguras.filter((l) => !estado.naFila.has(`${caminho}@${l}`));
  if (!novas.length) return;
  novas.forEach((l) => estado.naFila.add(`${caminho}@${l}`));
  estado.fila = estado.fila.then(async () => {
    try {
      const original = await baixar(caminho);
      if (!original) return;
      for (const l of novas) {
        const formato: Formato = l === LP_MINIATURA ? "webp" : "avif";
        await guardar(chaveDaVersao(caminho, l, formato), await converter(original, l, formato), formato);
      }
    } catch (e) {
      console.warn("[landing-pages] falha ao preparar imagem", caminho, e);
    } finally {
      novas.forEach((l) => estado.naFila.delete(`${caminho}@${l}`));
    }
  });
}

/**
 * A foto na largura pedida. Ordem: memória, Storage e, se ainda não existe,
 * um WebP feito na hora (décimos de segundo) enquanto o AVIF vai para a fila.
 */
export async function versaoDaImagem(caminho: string, largura: number, aceitaAvif: boolean): Promise<VersaoPronta | null> {
  const formato: Formato = aceitaAvif && largura !== LP_MINIATURA ? "avif" : "webp";
  const chave = chaveDaVersao(caminho, largura, formato);
  const naMemoria = estado.memoria.get(chave);
  if (naMemoria) {
    lembrar(chave, naMemoria);
    return { corpo: naMemoria, formato, definitiva: true };
  }
  const guardada = await baixar(chave);
  if (guardada) {
    lembrar(chave, guardada);
    return { corpo: guardada, formato, definitiva: true };
  }
  const original = await baixar(caminho);
  if (!original) return null;
  const corpo = await converter(original, largura, "webp");
  if (formato === "webp") {
    void guardar(chave, corpo, "webp");
    return { corpo, formato, definitiva: true };
  }
  enfileirar(caminho, [largura]);
  return { corpo, formato: "webp", definitiva: false };
}

/** As fotos da página que passam por aqui, sem repetir, com a da primeira tela na frente. */
export function fotosDaPagina(c: LpConteudo): string[] {
  const urls = [c.fundo_url, ...c.empreendimento_imagens.map((i) => i.url), ...c.galeria.map((i) => i.url), c.local_imagem_url];
  return Array.from(new Set(urls.map((u) => (u ? caminhoNoBucket(u) : null)).filter((p): p is string => Boolean(p))));
}

/**
 * Deixa prontas, em segundo plano, as versões que faltam de todas as fotos da
 * página. Chamada ao publicar e na primeira visita depois de cada deploy; só a
 * primeira chamada por versão da página faz alguma coisa.
 */
export function prepararImagens(pagina: { id: string; updated_at: string; conteudo: LpConteudo }): void {
  const marca = `${pagina.id}:${pagina.updated_at}`;
  if (estado.paginas.has(marca)) return;
  if (estado.paginas.size > 5000) estado.paginas.clear();
  estado.paginas.add(marca);
  void (async () => {
    const porPasta = new Map<string, string[]>();
    for (const caminho of fotosDaPagina(pagina.conteudo)) {
      const pasta = caminho.split("/").slice(0, 2).join("/");
      porPasta.set(pasta, [...(porPasta.get(pasta) ?? []), caminho]);
    }
    for (const [pasta, caminhos] of Array.from(porPasta)) {
      const { data, error } = await createAdminSupabaseClientSemCache().storage.from(LP_BUCKET).list(`${pasta}/${PASTA}`, { limit: 1000 });
      if (error) throw new Error(error.message);
      const prontas = new Set((data ?? []).map((a) => `${pasta}/${PASTA}/${a.name}`));
      for (const caminho of caminhos) {
        enfileirar(caminho, LP_LARGURAS.filter((l) => !prontas.has(chaveDaVersao(caminho, l, l === LP_MINIATURA ? "webp" : "avif"))));
      }
    }
  })().catch((e) => {
    // Falhou ao listar: a próxima visita tenta de novo.
    estado.paginas.delete(marca);
    console.warn("[landing-pages] falha ao preparar as imagens da página", pagina.id, e);
  });
}
