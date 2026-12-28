import { TELAS, type Tela } from "./papel-de-parede";

/**
 * Deixa um vídeo pronto para ser papel de parede, no próprio navegador: sem som, no tamanho da tela,
 * em MP4 (H.264, que todo aparelho decodifica por hardware) e com a taxa controlada.
 */
export const SEGUNDOS_MAX = 20;
const QUADROS_MAX = 30;
const LIMITE = { computador: { largura: 1920, altura: 1080, taxa: 3_500_000 }, celular: { largura: 738, altura: 1600, taxa: 2_000_000 } } as const;
const par = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Cobre a tela sem ampliar. No celular corta para a proporção em pé: decodificar o que não aparece só pesa. */
export function medidaDoVideo(largura: number, altura: number, tela: Tela) {
  const max = LIMITE[tela];
  if (tela === "computador") {
    const e = Math.min(1, Math.max(max.largura / largura, max.altura / altura));
    return { largura: par(largura * e), altura: par(altura * e) };
  }
  const proporcao = TELAS.celular.largura / TELAS.celular.altura;
  const h = Math.min(max.altura, altura, largura / proporcao);
  return { largura: par(h * proporcao), altura: par(h) };
}

export async function prepararVideo(arquivo: File, tela: Tela, aoAndar: (parte: number) => void): Promise<{ video: Blob; capa: Blob; cortado: boolean }> {
  const { ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, Conversion, Input, Mp4OutputFormat, Output } = await import("mediabunny");
  const abrir = (b: Blob) => new Input({ source: new BlobSource(b), formats: ALL_FORMATS });
  const entrada = abrir(arquivo);
  try {
    const trilha = await entrada.getPrimaryVideoTrack().catch(() => null);
    if (!trilha) throw new Error("Não consegui abrir esse vídeo. Use MP4, MOV ou WebM.");
    if (typeof VideoEncoder === "undefined" || !(await trilha.canDecode())) throw new Error("Este navegador não consegue preparar esse vídeo. Tente pelo Chrome ou envie em MP4 (H.264).");
    const duracao = await entrada.computeDuration();
    const { averagePacketRate } = await trilha.computePacketStats(120);
    const m = medidaDoVideo(trilha.displayWidth, trilha.displayHeight, tela);
    const saida = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    const conversao = await Conversion.init({
      input: entrada, output: saida, tags: {}, showWarnings: false,
      trim: { start: 0, end: Math.min(duracao, SEGUNDOS_MAX) },
      audio: { discard: true },
      video: {
        width: m.largura, height: m.altura, fit: "cover", codec: "avc", bitrate: LIMITE[tela].taxa, forceTranscode: true,
        ...(averagePacketRate > QUADROS_MAX + 1 ? { frameRate: QUADROS_MAX } : {}),
      },
    });
    if (!conversao.isValid) throw new Error("Este navegador não consegue preparar esse vídeo. Tente pelo Chrome.");
    conversao.onProgress = p => aoAndar(p);
    await conversao.execute();
    const video = new Blob([saida.target.buffer!], { type: "video/mp4" });

    const pronta = abrir(video);
    try {
      const quadro = await new CanvasSink((await pronta.getPrimaryVideoTrack())!).getCanvas(await pronta.getFirstTimestamp());
      const canvas = document.createElement("canvas");
      canvas.width = m.largura; canvas.height = m.altura;
      canvas.getContext("2d")!.drawImage(quadro!.canvas, 0, 0, m.largura, m.altura);
      const capa = await new Promise<Blob | null>(r => canvas.toBlob(r, "image/jpeg", 0.88));
      if (!capa) throw new Error("Não consegui criar a capa do vídeo neste navegador.");
      return { video, capa, cortado: duracao > SEGUNDOS_MAX + 0.5 };
    } finally { pronta.dispose(); }
  } finally { entrada.dispose(); }
}
