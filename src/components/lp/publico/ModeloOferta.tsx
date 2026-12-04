import { CircleCheck } from "lucide-react";
import type { LpConteudo } from "@/lib/lp/types";
import { LpBarraFixa } from "./LpBarraFixa";
import { LpCarrossel } from "./LpCarrossel";
import { LpFormulario } from "./LpFormulario";
import { Logo, Pontos, Rodape, beneficiosValidos, destaquesValidos } from "./partes";

/** Oferta direta: a condição em destaque e perguntas rápidas, tudo na primeira tela do celular. */
export function ModeloOferta({ slug, conteudo: c, previa }: { slug: string; conteudo: LpConteudo; previa?: boolean }) {
  const destaques = destaquesValidos(c).slice(0, 3);
  const beneficios = beneficiosValidos(c);
  const temLocal = Boolean(c.local_titulo || c.local_texto || c.local_pontos.some(Boolean));
  return (
    <>
      <header className="lp-o-hero" data-foto={Boolean(c.fundo_url)}>
        {c.fundo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="lp-o-fundo" src={c.fundo_url} alt="" fetchPriority="high" decoding="async" />
        )}
        <div className="lp-o-miolo">
          <div className="lp-o-grade">
            <div>
              <div className="lp-o-topo">
                <Logo conteudo={c} />
                {c.selo && <span className="lp-o-selo">{c.selo}</span>}
              </div>
              <h1 className="lp-o-titulo">{c.titulo}</h1>
              {c.subtitulo && <p className="lp-o-sub">{c.subtitulo}</p>}
              {destaques.length > 0 && (
                <dl className="lp-o-chips" style={{ ["--n" as string]: destaques.length }}>
                  {destaques.map((d, i) => (
                    <div key={i}>
                      <dt>{d.valor}</dt>
                      <dd>{d.rotulo}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            <div className="lp-o-form">
              <LpFormulario slug={slug} conteudo={c} previa={previa} />
            </div>
          </div>
        </div>
      </header>

      <div className="lp-o-respiro" aria-hidden="true" />

      {beneficios.length > 0 && (
        <section className="lp-secao">
          <div className="lp-miolo">
            {c.beneficios_titulo && <h2 className="lp-h2 lp-o-titulo-secao">{c.beneficios_titulo}</h2>}
            <ul className="lp-lista lp-o-beneficios">
              {beneficios.map((b, i) => (
                <li key={i}>
                  <CircleCheck size={26} aria-hidden="true" />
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
        <section className="lp-secao lp-o-galeria" style={{ paddingTop: 0 }}>
          {c.galeria_titulo && (
            <div className="lp-miolo">
              <h2 className="lp-h2">{c.galeria_titulo}</h2>
            </div>
          )}
          <LpCarrossel imagens={c.galeria} rotulo={c.galeria_titulo || "Imagens do condomínio"} />
        </section>
      )}

      {temLocal && (
        <section className="lp-secao" style={{ paddingTop: 0 }}>
          <div className="lp-miolo">
            {c.local_titulo && <h2 className="lp-h2 lp-o-titulo-secao">{c.local_titulo}</h2>}
            {c.local_texto && <p style={{ color: "var(--lp-suave)", marginBottom: 20, whiteSpace: "pre-line", maxWidth: "60ch" }}>{c.local_texto}</p>}
            <Pontos pontos={c.local_pontos} />
          </div>
        </section>
      )}

      {c.final_titulo && (
        <section className="lp-secao lp-o-final">
          <div className="lp-miolo">
            <h2 className="lp-h2">{c.final_titulo}</h2>
            <p>{c.final_texto}</p>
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
