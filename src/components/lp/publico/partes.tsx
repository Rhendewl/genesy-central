import { MapPin } from "lucide-react";
import type { LpConteudo } from "@/lib/lp/types";

export function Logo({ conteudo, className = "" }: { conteudo: LpConteudo; className?: string }) {
  if (!conteudo.logo_url) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={conteudo.logo_url} alt="Logomarca" className={`lp-logo ${className}`} />;
}

export function Pontos({ pontos }: { pontos: string[] }) {
  const lista = pontos.filter(Boolean);
  if (!lista.length) return null;
  return (
    <ul className="lp-lista lp-pontos">
      {lista.map((p, i) => (
        <li key={`${p}-${i}`}>
          <MapPin size={20} aria-hidden="true" />
          {p}
        </li>
      ))}
    </ul>
  );
}

export function Rodape({ conteudo }: { conteudo: LpConteudo }) {
  if (!conteudo.rodape && !conteudo.politica_url) return null;
  return (
    <footer className="lp-rodape">
      <div className="lp-miolo">
        {conteudo.rodape && <p>{conteudo.rodape}</p>}
        {conteudo.politica_url && (
          <div className="lp-rodape-linha">
            <a href={conteudo.politica_url} target="_blank" rel="noopener noreferrer">
              Política de privacidade
            </a>
          </div>
        )}
      </div>
    </footer>
  );
}

/** Destaques com valor preenchido (os números do imóvel). */
export function destaquesValidos(conteudo: LpConteudo) {
  return conteudo.destaques.filter((d) => d.valor);
}

export function beneficiosValidos(conteudo: LpConteudo) {
  return conteudo.beneficios.filter((b) => b.titulo);
}
