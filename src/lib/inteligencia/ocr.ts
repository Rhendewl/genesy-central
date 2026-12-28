// Leitura do texto das artes com Tesseract (OCR gratuito, roda no servidor).
// O idioma português vem do pacote @tesseract.js-data/por, sem download em tempo de execução.

import path from "node:path";
import sharp from "sharp";
import { createWorker, PSM, type Worker } from "tesseract.js";

export interface LinhaOcr { texto: string; altura: number; confianca: number; y: number; x: number }

let worker: Promise<Worker> | null = null;
let fila: Promise<unknown> = Promise.resolve();
let desligar: ReturnType<typeof setTimeout> | null = null;
/** Sem leitura por 2 minutos, o worker é encerrado para devolver a memória (~150 MB) ao servidor. */
const OCIOSO_MS = 2 * 60 * 1000;

function agendarDesligamento() {
  if (desligar) clearTimeout(desligar);
  desligar = setTimeout(() => {
    const atual = worker;
    worker = null;
    void atual?.then((w) => w.terminate()).catch(() => undefined);
  }, OCIOSO_MS);
  desligar.unref?.();
}

function obterWorker() {
  if (!worker) {
    const langPath = path.join(process.cwd(), "node_modules", "@tesseract.js-data", "por", "4.0.0_best_int");
    worker = createWorker("por", 1, { langPath, cacheMethod: "none", gzip: true }).then(async (w) => {
      // PSM 3 (layout automático): o padrão do tesseract.js trata a arte como um bloco só e perde selos e botões.
      await w.setParameters({ user_defined_dpi: "300", tessedit_pageseg_mode: PSM.AUTO });
      return w;
    }).catch((e) => {
      worker = null;
      throw e;
    });
  }
  return worker;
}

/**
 * Prepara a arte para o OCR: só cinza e ~1400 px. Normalizar o contraste fazia o
 * OCR perder o texto de selos e botões (texto escuro sobre forma clara).
 */
async function preparar(imagem: Buffer) {
  return sharp(imagem, { failOn: "none" }).rotate().resize({ width: 1400, height: 1800, fit: "inside" }).grayscale().png().toBuffer();
}

/** Linhas de texto da arte, com altura (tamanho da letra) e confiança. Uma leitura por vez, para poupar memória. */
export function lerTexto(imagem: Buffer): Promise<LinhaOcr[]> {
  const tarefa = fila.then(async () => {
    if (desligar) clearTimeout(desligar);
    const w = await obterWorker();
    const { data } = await w.recognize(await preparar(imagem), {}, { blocks: true, text: false });
    const linhas: LinhaOcr[] = [];
    for (const bloco of data.blocks ?? []) {
      for (const paragrafo of bloco.paragraphs) {
        for (const linha of paragrafo.lines) {
          const texto = linha.text.replace(/\s+/g, " ").trim();
          if (!texto) continue;
          linhas.push({ texto, altura: linha.bbox.y1 - linha.bbox.y0, confianca: linha.confidence, y: linha.bbox.y0, x: linha.bbox.x0 });
        }
      }
    }
    return linhas;
  });
  fila = tarefa.catch(() => undefined).finally(agendarDesligamento);
  return tarefa;
}
