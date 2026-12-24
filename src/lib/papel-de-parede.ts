/**
 * Papel de parede da plataforma: um fundo por tema e por tipo de tela.
 *
 * As imagens escolhidas viram variáveis no <html>; globals.css decide entre computador e celular, e
 * a camada de fundo (PrivateAuthLayout) usa a imagem padrão quando não há escolha. A última escolha
 * fica guardada no aparelho para o fundo certo aparecer já na abertura.
 */
export const TELAS = {
  computador: { rotulo: "Computador", largura: 2560, altura: 1440 },
  celular: { rotulo: "Celular", largura: 1290, altura: 2796 },
} as const;
export type Tela = keyof typeof TELAS;
export type TemaDoPapel = "escuro" | "claro";
export type CampoDoPapel = `${TemaDoPapel}_${Tela}`;
export type PapelDeParede = Record<CampoDoPapel, string | null>;

export const CAMPOS: CampoDoPapel[] = ["escuro_computador", "escuro_celular", "claro_computador", "claro_celular"];
export const PADRAO: Record<TemaDoPapel, string> = { escuro: "/bg-genesy-dark.png", claro: "/bg-genesy-light.png" };
export const MAX_BYTES = 8 * 1024 * 1024;

const CHAVE = "genesy-papel-de-parede";

export function lerPapel(bruto: unknown): PapelDeParede {
  const o = (bruto ?? {}) as Record<string, unknown>;
  return Object.fromEntries(CAMPOS.map(c => [c, typeof o[c] === "string" && /^https?:\/\//.test(o[c] as string) ? o[c] : null])) as PapelDeParede;
}

/** Valor de background-image de uma imagem escolhida, com um véu leve para os textos seguirem legíveis. */
export function comVeu(url: string, tema: TemaDoPapel) {
  const veu = tema === "escuro" ? "rgba(0,0,0,.25)" : "rgba(255,255,255,.3)";
  return `linear-gradient(${veu},${veu}),url("${url.replace(/["\\\n]/g, encodeURIComponent)}")`;
}

export function aplicarPapel(papel: PapelDeParede) {
  const raiz = document.documentElement.style;
  for (const campo of CAMPOS) {
    const nome = `--papel-${campo.replace("_", "-")}`, url = papel[campo];
    if (url) raiz.setProperty(nome, comVeu(url, campo.startsWith("escuro") ? "escuro" : "claro"));
    else raiz.removeProperty(nome);
  }
  try { localStorage.setItem(CHAVE, JSON.stringify(papel)); } catch { /* sem armazenamento */ }
}

export function papelGuardado(): PapelDeParede {
  try { return lerPapel(JSON.parse(localStorage.getItem(CHAVE) ?? "null")); } catch { return lerPapel(null); }
}

/** Endereço da imagem em uso no tema, nesta tela. */
export function fundoEmUso(tema: TemaDoPapel): string {
  const tela: Tela = window.matchMedia("(max-width: 767px)").matches ? "celular" : "computador";
  return papelGuardado()[`${tema}_${tela}`] ?? PADRAO[tema];
}

/** Medida para caber no limite da tela sem ampliar nem cortar. */
export function medidaDoEnvio(largura: number, altura: number, tela: Tela) {
  const alvo = TELAS[tela], escala = Math.min(1, Math.max(alvo.largura / largura, alvo.altura / altura));
  return { largura: Math.round(largura * escala), altura: Math.round(altura * escala) };
}

/** Reduz e converte para JPEG no próprio aparelho: a foto original pode ter dezenas de MB. */
export async function prepararEnvio(arquivo: File, tela: Tela): Promise<{ arquivo: Blob; largura: number; altura: number }> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error("Não consegui abrir essa imagem. Use JPG, PNG ou WebP."); });
    const m = medidaDoEnvio(img.naturalWidth, img.naturalHeight, tela);
    const canvas = document.createElement("canvas");
    canvas.width = m.largura; canvas.height = m.altura;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não consegui preparar a imagem neste navegador.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, m.largura, m.altura);
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, "image/jpeg", 0.88));
    if (!blob) throw new Error("Não consegui preparar a imagem neste navegador.");
    return { arquivo: blob, largura: img.naturalWidth, altura: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}
