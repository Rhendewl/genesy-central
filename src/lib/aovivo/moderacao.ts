// Palavras bloqueadas do chat: a mensagem com alguma delas aparece só para quem enviou.
//
// O filtro entende disfarces comuns: números e símbolos no lugar de letras
// (f4ke, v1ad0, f@ke, $ilva), letras repetidas (fakeee, faake) e letras
// separadas (f a k e, f.a.k.e). A mesma limpeza vale para a lista e para a mensagem.

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

const TROCAS: Record<string, string> = { "4": "a", "@": "a", "3": "e", "1": "i", "0": "o", "5": "s", "$": "s", "7": "t" };

/** "f4aake" → ["fake"]; letras repetidas viram uma só. */
function palavras(texto: string): string[] {
  return semAcento(texto)
    .replace(/[4@3105$7]/g, (c) => TROCAS[c])
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((p) => p.replace(/(.)\1+/g, "$1"));
}

/** Junta letras soltas seguidas: ["f","a","k","e","sim"] → ["fake","sim"]. */
function juntarLetrasSoltas(lista: string[]): string[] {
  const saida: string[] = [];
  let soltas = "";
  for (const p of lista) {
    if (p.length === 1) {
      soltas += p;
      continue;
    }
    if (soltas) saida.push(soltas);
    soltas = "";
    saida.push(p);
  }
  if (soltas) saida.push(soltas);
  return saida;
}

/** "golpe, pirâmide , reembolso" → ["golpe", "piramide", "reembolso"] (sem repetidos). */
export function listaPalavras(campo: string): string[] {
  return Array.from(
    new Set(
      campo
        .split(/[,\n;]+/)
        .map((p) => semAcento(p.trim()))
        .filter((p) => p.length > 0),
    ),
  );
}

/**
 * Procura palavra ou expressão inteira, sem diferenciar maiúsculas e acentos.
 * "golpe" bloqueia "é GOLPE!" e "g0lp3", mas não "golpeado".
 */
export function temPalavraBloqueada(texto: string, lista: string[]): boolean {
  if (!lista.length) return false;
  const brutas = palavras(texto);
  if (!brutas.length) return false;
  const frases = [` ${brutas.join(" ")} `, ` ${juntarLetrasSoltas(brutas).join(" ")} `];
  return lista.some((item) => {
    const alvo = palavras(item).join(" ");
    return alvo.length > 0 && frases.some((f) => f.includes(` ${alvo} `));
  });
}
