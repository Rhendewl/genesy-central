import { Fragment } from "react";

// Negrito nos textos das landing pages: o trecho entre dois asteriscos de cada
// lado (**assim**) sai em negrito. É a única marcação aceita.

const NEGRITO = /\*\*([^*]+)\*\*/g;

/** O texto sem a marcação (para contar caracteres, título da aba e compartilhamento). */
export function semMarcas(texto: string): string {
  return texto.replace(NEGRITO, "$1").replace(/\*\*/g, "");
}

/** O texto com os trechos **marcados** em negrito. */
export function Rico({ texto }: { texto: string }) {
  if (!texto.includes("**")) return <>{texto}</>;
  const partes: React.ReactNode[] = [];
  let ultimo = 0;
  for (const m of Array.from(texto.matchAll(NEGRITO))) {
    const inicio = m.index ?? 0;
    if (inicio > ultimo) partes.push(texto.slice(ultimo, inicio));
    partes.push(<strong key={inicio}>{m[1]}</strong>);
    ultimo = inicio + m[0].length;
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo).replace(/\*\*/g, ""));
  return (
    <>
      {partes.map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </>
  );
}

/**
 * Liga ou desliga o negrito no trecho selecionado de um campo de texto.
 * Devolve o texto novo e a seleção para recolocar no campo.
 */
export function alternarNegrito(texto: string, inicio: number, fim: number): { texto: string; inicio: number; fim: number } {
  if (inicio === fim) return { texto, inicio, fim };
  const antes = texto.slice(0, inicio);
  const meio = texto.slice(inicio, fim);
  const depois = texto.slice(fim);
  if (antes.endsWith("**") && depois.startsWith("**")) {
    return { texto: antes.slice(0, -2) + meio + depois.slice(2), inicio: inicio - 2, fim: fim - 2 };
  }
  if (meio.startsWith("**") && meio.endsWith("**") && meio.length > 4) {
    return { texto: antes + meio.slice(2, -2) + depois, inicio, fim: fim - 4 };
  }
  const limpo = meio.replace(/\*\*/g, "");
  return { texto: `${antes}**${limpo}**${depois}`, inicio: inicio + 2, fim: inicio + 2 + limpo.length };
}
