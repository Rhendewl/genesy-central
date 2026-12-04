import type { CSSProperties } from "react";
import { textoSobre, type LpConteudo, type LpModelo } from "@/lib/lp/types";
import { ModeloAltoPadrao } from "./ModeloAltoPadrao";
import { ModeloLancamento } from "./ModeloLancamento";
import { ModeloOferta } from "./ModeloOferta";

const CLASSE: Record<LpModelo, string> = { lancamento: "lp-lancamento", alto_padrao: "lp-alto", oferta: "lp-oferta" };

/** A landing page inteira. Usada na página pública e na prévia do editor. */
export function LpPagina({ slug, modelo, conteudo, previa = false }: { slug: string; modelo: LpModelo; conteudo: LpConteudo; previa?: boolean }) {
  const estilo = { "--lp-cor": conteudo.cor, "--lp-sobre": textoSobre(conteudo.cor) } as CSSProperties;
  return (
    <div className={`lp ${CLASSE[modelo]}`} style={estilo}>
      {modelo === "alto_padrao" ? (
        <ModeloAltoPadrao slug={slug} conteudo={conteudo} previa={previa} />
      ) : modelo === "oferta" ? (
        <ModeloOferta slug={slug} conteudo={conteudo} previa={previa} />
      ) : (
        <ModeloLancamento slug={slug} conteudo={conteudo} previa={previa} />
      )}
    </div>
  );
}
