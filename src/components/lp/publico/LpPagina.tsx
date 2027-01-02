import type { CSSProperties } from "react";
import { MapPin, Navigation } from "lucide-react";
import { lpImg } from "@/lib/lp/imagem";
import { Rico } from "@/lib/lp/rico";
import { coresDaPagina, linkDaChamada, textoSobre, type LpConteudo, type LpModelo } from "@/lib/lp/types";
import { LpBarraFixa } from "./LpBarraFixa";
import { LpBotaoWhatsapp } from "./LpBotaoWhatsapp";
import { LpCarrossel } from "./LpCarrossel";
import { LpFormulario } from "./LpFormulario";
import { LpIcone } from "./icones";

const CLASSE: Record<LpModelo, string> = { lancamento: "lp-lancamento", alto_padrao: "lp-alto", oferta: "lp-oferta" };

/**
 * A landing page inteira, usada na página pública e na prévia do editor. Os
 * três modelos têm os mesmos blocos, na mesma ordem (a estrutura validada):
 * primeira tela, o empreendimento, diferenciais, áreas comuns, formulário,
 * localização e rodapé. O que muda entre eles é o visual (lp.css).
 * `data-lp-secao` liga cada bloco ao editor.
 */
export function LpPagina({ slug, modelo, conteudo: c, previa = false }: { slug: string; modelo: LpModelo; conteudo: LpConteudo; previa?: boolean }) {
  const cores = coresDaPagina(c);
  const estilo = {
    "--lp-cor": cores.destaque,
    "--lp-sobre": textoSobre(cores.destaque),
    "--lp-botao": cores.botao,
    "--lp-botao-sobre": textoSobre(cores.botao),
    "--lp-form": cores.form,
    "--lp-form-sobre": textoSobre(cores.form),
  } as CSSProperties;
  const destaques = c.destaques.filter((d) => d.valor);
  const precos = c.precos.filter((p) => p.valor);
  // O preço em destaque aparece na primeira tela e de novo ao lado do formulário.
  const blocoPreco = precos.length > 0 && (
    <div className="lp-preco" data-longo={precos.some((x) => x.valor.length > 10)}>
      <dl style={{ ["--n" as string]: precos.length }}>
        {precos.map((p, i) => (
          <div key={i}>
            <dt>{p.rotulo}</dt>
            <dd>{p.valor}</dd>
          </div>
        ))}
      </dl>
      {c.preco_nota && <p className="lp-preco-nota">{c.preco_nota}</p>}
    </div>
  );
  // A página usa o formulário ou o botão do WhatsApp, nos mesmos dois lugares.
  const noWhatsapp = c.chamada === "whatsapp";
  const zap = noWhatsapp ? linkDaChamada(c) : null;
  const botaoZap = (ancora: string) => <LpBotaoWhatsapp href={zap} texto={c.whatsapp_botao} nota={c.form_nota} ancora={ancora} previa={previa} />;
  const diferenciais = c.beneficios.filter((b) => b.titulo);
  const pontos = c.local_pontos.filter(Boolean);
  const fotosEmp = c.empreendimento_imagens;
  const temEmp = Boolean(c.empreendimento_titulo || c.empreendimento_texto || fotosEmp.length);
  const temLocal = Boolean(c.local_titulo || c.local_texto || pontos.length || c.local_imagem_url);
  const marca = c.logo_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={c.logo_url} alt={c.cliente_nome || "Logomarca"} className="lp-logo" />
  ) : c.cliente_nome ? (
    <span className="lp-marca">{c.cliente_nome}</span>
  ) : null;

  return (
    <div className={`lp ${CLASSE[modelo]}`} style={estilo} data-chamada={c.chamada}>
      {/* 1. Primeira tela */}
      <header className="lp-hero" data-lp-secao="hero" data-foto={Boolean(c.fundo_url)}>
        {c.fundo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="lp-hero-fundo" {...lpImg(c.fundo_url, "100vw", previa)} alt="" fetchPriority="high" decoding="async" />
        )}
        <div className="lp-miolo lp-topo" data-vazio={!marca}>{marca}</div>
        <div className="lp-miolo lp-hero-grade">
          <div className="lp-hero-texto">
            {c.selo && <span className="lp-selo">{c.selo}</span>}
            <h1 className="lp-h1">
              <Rico texto={c.titulo} />
            </h1>
            {c.subtitulo && (
              <p className="lp-sub">
                <Rico texto={c.subtitulo} />
              </p>
            )}
            {blocoPreco}
            {noWhatsapp && botaoZap("cadastro")}
            {destaques.length > 0 && (
              <dl className="lp-fatos" style={{ ["--n" as string]: destaques.length }}>
                {destaques.map((d, i) => (
                  <div key={i}>
                    <dt>{d.valor}</dt>
                    <dd>{d.rotulo}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          {!noWhatsapp && (
            <div className="lp-hero-form">
              <LpFormulario slug={slug} conteudo={c} ancora="cadastro" previa={previa} />
            </div>
          )}
        </div>
      </header>

      {/* 2. O empreendimento */}
      {temEmp && (
        <section className="lp-secao lp-emp" data-lp-secao="empreendimento" data-fotos={fotosEmp.length > 1 ? "varias" : fotosEmp.length === 1 ? "uma" : "nenhuma"}>
          <div className="lp-miolo lp-emp-grade">
            <div className="lp-cabeca">
              {c.empreendimento_titulo && <h2 className="lp-h2">
                <Rico texto={c.empreendimento_titulo} />
              </h2>}
              {c.empreendimento_texto && <p className="lp-texto">
                <Rico texto={c.empreendimento_texto} />
              </p>}
            </div>
            {fotosEmp.length === 1 && (
              <figure className="lp-moldura">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...lpImg(fotosEmp[0].url, "(min-width: 900px) 50vw, 100vw", previa)} alt={fotosEmp[0].legenda || c.empreendimento_titulo || "Fachada do empreendimento"} loading="lazy" decoding="async" />
              </figure>
            )}
          </div>
          {fotosEmp.length > 1 && <LpCarrossel imagens={fotosEmp} rotulo={c.empreendimento_titulo || "O empreendimento"} previa={previa} />}
        </section>
      )}

      {/* 3. Diferenciais */}
      {diferenciais.length > 0 && (
        <section className="lp-secao lp-dif" data-lp-secao="diferenciais">
          <div className="lp-miolo">
            {c.beneficios_titulo && <h2 className="lp-h2">
                <Rico texto={c.beneficios_titulo} />
              </h2>}
            <ul className="lp-dif-grade" style={{ ["--n" as string]: Math.min(diferenciais.length, 4) }}>
              {diferenciais.map((b, i) => (
                <li key={i}>
                  <span className="lp-dif-icone">
                    <LpIcone nome={b.icone} />
                  </span>
                  <h3>{b.titulo}</h3>
                  {b.texto && (
                    <p>
                      <Rico texto={b.texto} />
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* 4. Áreas comuns */}
      {c.galeria.length > 0 && (
        <section className="lp-secao lp-areas" data-lp-secao="areas">
          {(c.galeria_titulo || c.galeria_texto) && (
            <div className="lp-miolo lp-cabeca">
              {c.galeria_titulo && <h2 className="lp-h2">
                <Rico texto={c.galeria_titulo} />
              </h2>}
              {c.galeria_texto && <p className="lp-texto">
                <Rico texto={c.galeria_texto} />
              </p>}
            </div>
          )}
          <LpCarrossel imagens={c.galeria} rotulo={c.galeria_titulo || "Áreas comuns"} previa={previa} />
        </section>
      )}

      {/* 5. Formulário */}
      <section className="lp-secao lp-contato" data-lp-secao="formulario">
        <div className="lp-miolo lp-contato-grade">
          <div className="lp-cabeca">
            <h2 className="lp-h2">
              <Rico texto={c.final_titulo || (noWhatsapp ? c.titulo : c.form_titulo || c.titulo)} />
            </h2>
            {c.final_texto && <p className="lp-texto">
                <Rico texto={c.final_texto} />
              </p>}
            {blocoPreco}
            {noWhatsapp && botaoZap("cadastro-2")}
          </div>
          {!noWhatsapp && <LpFormulario slug={slug} conteudo={c} ancora="cadastro-2" previa={previa} />}
        </div>
      </section>

      {/* 6. Localização */}
      {temLocal && (
        <section className="lp-secao lp-local" data-lp-secao="localizacao" data-foto={Boolean(c.local_imagem_url)}>
          <div className="lp-miolo lp-local-grade">
            <div className="lp-cabeca">
              {c.local_titulo && <h2 className="lp-h2">
                <Rico texto={c.local_titulo} />
              </h2>}
              {c.local_texto && <p className="lp-texto">
                <Rico texto={c.local_texto} />
              </p>}
              {pontos.length > 0 && (
                <ul className="lp-pontos">
                  {pontos.map((p, i) => (
                    <li key={`${p}-${i}`}>
                      <MapPin size={18} strokeWidth={1.5} aria-hidden="true" />
                      {p}
                    </li>
                  ))}
                </ul>
              )}
              {c.local_mapa_url && (
                <a className="lp-link-mapa" href={c.local_mapa_url} target="_blank" rel="noopener noreferrer">
                  <Navigation size={16} strokeWidth={1.75} aria-hidden="true" /> Ver no mapa
                </a>
              )}
            </div>
            {c.local_imagem_url && (
              <figure className="lp-moldura">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...lpImg(c.local_imagem_url, "(min-width: 900px) 50vw, 100vw", previa)} alt={c.local_titulo || "Localização"} loading="lazy" decoding="async" />
              </figure>
            )}
          </div>
        </section>
      )}

      {/* 7. Rodapé */}
      <footer className="lp-rodape" data-lp-secao="rodape">
        <div className="lp-miolo">
          {marca}
          {c.rodape && (
            <p>
              <Rico texto={c.rodape} />
            </p>
          )}
          <p className="lp-rodape-linha">
            <span>
              © {new Date().getFullYear()}
              {c.cliente_nome ? ` ${c.cliente_nome}` : ""}
            </span>
            {c.politica_url && (
              <a href={c.politica_url} target="_blank" rel="noopener noreferrer">
                Política de privacidade
              </a>
            )}
          </p>
        </div>
      </footer>

      {noWhatsapp ? zap && <LpBarraFixa texto={c.whatsapp_botao} whatsapp={zap} previa={previa} /> : <LpBarraFixa texto={c.form_botao} />}
    </div>
  );
}
