import type { LpConteudo } from "@/lib/lp/types";
import { LpBarraFixa } from "./LpBarraFixa";
import { LpCarrossel } from "./LpCarrossel";
import { LpFormulario } from "./LpFormulario";
import { Logo, Pontos, Rodape, beneficiosValidos, destaquesValidos } from "./partes";

/** Lançamento: foto em tela cheia, formulário na primeira tela, números, carrossel e localização. */
export function ModeloLancamento({ slug, conteudo: c, previa }: { slug: string; conteudo: LpConteudo; previa?: boolean }) {
  const destaques = destaquesValidos(c);
  const beneficios = beneficiosValidos(c);
  const temLocal = Boolean(c.local_titulo || c.local_texto || c.local_pontos.some(Boolean));
  return (
    <>
      <header className="lp-l-hero" data-sem-foto={!c.fundo_url}>
        {c.fundo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="lp-l-fundo" src={c.fundo_url} alt="" fetchPriority="high" decoding="async" />
        )}
        <div className="lp-miolo lp-l-topo">
          <Logo conteudo={c} />
        </div>
        <div className="lp-l-corpo">
          <div className="lp-miolo">
            <div className="lp-l-grade">
              <div>
                {c.selo && <span className="lp-selo">{c.selo}</span>}
                <h1 className="lp-l-titulo">{c.titulo}</h1>
                {c.subtitulo && <p className="lp-l-sub">{c.subtitulo}</p>}
              </div>
              <div className="lp-l-form">
                <LpFormulario slug={slug} conteudo={c} previa={previa} />
              </div>
            </div>
          </div>
        </div>
      </header>

      <section className="lp-l-faixa" aria-label="Números do empreendimento">
        <div className="lp-miolo">
          {destaques.length > 0 && (
            <dl className="lp-l-numeros" style={{ ["--n" as string]: destaques.length }}>
              {destaques.map((d, i) => (
                <div key={i}>
                  <dt>{d.valor}</dt>
                  <dd>{d.rotulo}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {beneficios.length > 0 && (
        <section className="lp-secao">
          <div className="lp-miolo">
            {c.beneficios_titulo && <h2 className="lp-h2">{c.beneficios_titulo}</h2>}
            <ul className="lp-lista lp-l-beneficios">
              {beneficios.map((b, i) => (
                <li key={i}>
                  <div>
                    <h3>{b.titulo}</h3>
                    {b.texto && <p>{b.texto}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {c.galeria.length > 0 && (
        <section className="lp-secao lp-l-galeria">
          {c.galeria_titulo && (
            <div className="lp-miolo">
              <h2 className="lp-h2">{c.galeria_titulo}</h2>
            </div>
          )}
          <LpCarrossel imagens={c.galeria} rotulo={c.galeria_titulo || "Imagens do empreendimento"} />
        </section>
      )}

      {temLocal && (
        <section className="lp-secao lp-l-local">
          <div className="lp-miolo lp-l-local-grade">
            <div>
              {c.local_titulo && <h2 className="lp-h2">{c.local_titulo}</h2>}
              {c.local_texto && <p>{c.local_texto}</p>}
            </div>
            <Pontos pontos={c.local_pontos} />
          </div>
        </section>
      )}

      {c.final_titulo && (
        <section className="lp-l-final">
          <div className="lp-miolo lp-l-final-grade">
            <div>
              <h2 className="lp-h2">{c.final_titulo}</h2>
              {c.final_texto && <p>{c.final_texto}</p>}
            </div>
            <a className="lp-btn" href="#cadastro">
              {c.form_botao}
            </a>
          </div>
        </section>
      )}

      <Rodape conteudo={c} />
      <LpBarraFixa texto={c.form_botao} />
    </>
  );
}
