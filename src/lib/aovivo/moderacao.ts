// Palavras bloqueadas do chat: a mensagem com alguma delas aparece só para quem enviou.

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** "golpe, pirâmide , reembolso" → ["golpe", "piramide", "reembolso"] (sem repetidos). */
export function listaPalavras(campo: string): string[] {
  return Array.from(
    new Set(
      campo
        .split(/[,\n;]+/)
        .map((p) => normalizar(p.trim()))
        .filter((p) => p.length > 0),
    ),
  );
}

const SEPARADOR = /[^a-z0-9]+/;

/**
 * Procura palavra ou expressão inteira, sem diferenciar maiúsculas e acentos.
 * "golpe" bloqueia "é GOLPE!" mas não "golpeado"; "não funciona" bloqueia a frase.
 */
export function temPalavraBloqueada(texto: string, palavras: string[]): boolean {
  if (!palavras.length) return false;
  const tokens = normalizar(texto).split(SEPARADOR).filter(Boolean);
  if (!tokens.length) return false;
  const frase = ` ${tokens.join(" ")} `;
  return palavras.some((p) => {
    const alvo = p.split(SEPARADOR).filter(Boolean).join(" ");
    return alvo.length > 0 && frase.includes(` ${alvo} `);
  });
}
