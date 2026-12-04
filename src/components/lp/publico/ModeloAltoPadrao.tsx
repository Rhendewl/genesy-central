import type { LpConteudo } from "@/lib/lp/types";
import { LpBarraFixa } from "./LpBarraFixa";
import { LpCarrossel } from "./LpCarrossel";
import { LpFormulario } from "./LpFormulario";
import { Logo, Pontos, Rodape, beneficiosValidos, destaquesValidos } from "./partes";

/** Alto padrão: visual editorial claro, fotos grandes, ficha do imóvel e pedido de visita. */
export function ModeloAltoPadrao({ slug, conteudo: c, previa }: { slug: string; conteudo: LpConteudo; previa?: boolean }) {
  const destaques = destaquesValidos(c);
  const beneficios = beneficiosValidos(c);
  const temLocal = Boolean(c.local_titulo || c.local_texto || c.local_pontos.some(Boolean));
  return (
    <>
      <header className="lp-a-hero">
        <div className="lp-a-foto">
          {c.fundo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.fundo_url} alt="" fetchPriority="high" decoding="async" />
          )}
          <Logo conteudo={c} />
        </div>
        <div className="lp-a-texto">
          <Logo conteudo={c} className="lp-a-logo-desk" />
          <div>
            {c.selo && <span className="lp-a-selo">{c.selo}</span>}
            <h1 className="lp-a-titulo">{c.titulo}</h1>
            {c.subtitulo && <p className="lp-a-sub">{c.subtitulo}</p>}
            <a className="lp-btn" href="#cadastro">
              {c.form_botao}
            </a>
          </div>
        </div>
      </header>

      {destaques.length > 0 && (
        <section className="lp-a-ficha" aria-label="Ficha do imóvel">
          <div className="lp-miolo">
            <dl style={{ ["--n" as string]: destaques.length }}>
              {destaques.map((d, i) => (
                <div key={i}>
                  <dt>{d.valor}</dt>
                  <dd>{d.rotulo}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      {beneficios.length > 0 && (
        <section className="lp-secao">
          <div className="lp-miolo">
            {c.beneficios_titulo && <h2 className="lp-h2 lp-a-titulo-secao">{c.beneficios_titulo}</h2>}
            <ul className="lp-lista lp-a-beneficios">
              {beneficios.map((b, i) => (
                <li key={i}>
                  <h3>{b.titulo}</h3>
                  {b.texto && <p>{b.texto}</p>}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {c.galeria.length > 0 && (
        <section className="lp-secao lp-a-galeria">
          {c.galeria_titulo && (
            <div className="lp-miolo">
              <h2 className="lp-h2 lp-a-titulo-secao">{c.galeria_titulo}</h2>
            </div>
          )}
          <LpCarrossel imagens={c.galeria} rotulo={c.galeria_titulo || "Imagens do imóvel"} />
        </section>
      )}

      {temLocal && (
        <section className="lp-secao lp-a-local">
          <div className="lp-miolo">
            {c.local_titulo && <h2 className="lp-h2">{c.local_titulo}</h2>}
            {c.local_texto && <p>{c.local_texto}</p>}
            <Pontos pontos={c.local_pontos} />
          </div>
        </section>
      )}

      <section className="lp-secao lp-a-contato">
        <div className="lp-miolo lp-a-contato-grade">
          <div>
            <h2 className="lp-h2">{c.final_titulo || c.titulo}</h2>
            {(c.final_texto || c.subtitulo) && <p>{c.final_texto || c.subtitulo}</p>}
          </div>
          <LpFormulario slug={slug} conteudo={c} previa={previa} />
        </div>
      </section>

      <Rodape conteudo={c} />
      <LpBarraFixa texto={c.form_botao} />
    </>
  );
}
