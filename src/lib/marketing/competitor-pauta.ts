import type { ParteDaPlanta, TipoPlanta } from "@/lib/ritmo/prancheta";
import { ganchoDe, pedeComentario } from "./competitor-insights";

/** A planta que nasce de um post de concorrente: a referência e o que escrever em cada parte, nunca o texto dele pronto. */
export function referenciaParaPrancheta(p: { username: string; caption: string | null; media_type: string; permalink: string | null; vezes: number | null }) {
  const tipo: TipoPlanta = p.media_type === "VIDEO" ? "reel" : "carrossel";
  const gancho = ganchoDe(p.caption), pede = pedeComentario(p.caption);
  const vezes = p.vezes !== null ? `, ${p.vezes.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}× o normal do perfil` : "";
  const fim = pede ? "Feche pedindo um comentário, como a referência fez." : "Feche chamando pra agir.";
  const partes: ParteDaPlanta[] = tipo === "reel"
    ? [
        { rot: "Gancho", sub: "0 a 3 s", guia: `A referência abre com: "${gancho.slice(0, 140)}". Diga a sua posição sobre isso.` },
        { rot: "Parte 2", guia: "O que você já viu acontecer sobre isso." },
        { rot: "Parte 3", guia: "O que a pessoa deve fazer a partir de agora." },
        { rot: "Fechamento", sub: "CTA", guia: fim },
      ]
    : [
        { rot: "Capa", sub: "slide 1", guia: `A referência abre com: "${gancho.slice(0, 140)}". Escreva a sua frase que para o dedo.` },
        { rot: "Slide 2", sub: "slide 2", guia: "O problema, do jeito que o seu público vive." },
        { rot: "Slide 3", sub: "slide 3", guia: "O que você pensa sobre isso." },
        { rot: "Slide 4", sub: "slide 4", guia: "O que fazer na prática." },
        { rot: "Fechamento", sub: "slide 5 · CTA", guia: fim },
      ];
  return { tipo, headline: `Sua versão: ${gancho.slice(0, 150)}`, tese: `Referência: @${p.username}${vezes}.${p.permalink ? ` ${p.permalink}` : ""}`, partes, ctas: [] as string[], status: "nova" as const };
}
