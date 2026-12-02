import { Lock } from "lucide-react";
import { MembrosFitLine } from "./MembrosFitLine";

export function MembrosProgress({ pct, className = "" }: { pct: number; className?: string }) {
  return (
    <div className={`mb-progress ${className}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

/** Capa vertical 3:4 de formação ou módulo, com capa gerada quando não há imagem. */
export function MembrosPoster({
  imageUrl,
  titulo,
  eyebrow,
  capaTexto,
  capaDestaque,
  locked = false,
  rascunho = false,
  sizes,
}: {
  imageUrl: string | null;
  titulo: string;
  eyebrow?: string;
  /** Linha menor da capa (se vazio, usa o começo do título). */
  capaTexto?: string | null;
  /** Palavras maiores da capa (se vazio, usa a última palavra do título). */
  capaDestaque?: string | null;
  locked?: boolean;
  rascunho?: boolean;
  sizes?: string;
}) {
  const { menor, destaque, estiloMenor, estiloDestaque } = textoDaCapa(titulo, capaTexto, capaDestaque);

  return (
    <div className="mb-poster">
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt={titulo} loading="lazy" sizes={sizes} className={locked ? "mb-locked" : undefined} draggable={false} />
      ) : (
        <div className={`mb-poster-fallback ${locked ? "mb-locked" : ""}`}>
          {!locked && !rascunho && <img src="/g-cinza.svg" alt="" aria-hidden="true" className="absolute right-4 top-4 h-6 w-6 opacity-50" style={{ width: 24, height: 24 }} />}
        </div>
      )}
      {/* Sombra em degradê subindo da base + nome centralizado */}
      <div className="mb-poster-shade" aria-hidden="true" />
      <div className="mb-poster-caption">
        {eyebrow && <span className="mb-poster-eyebrow">{eyebrow}</span>}
        {menor && <MembrosFitLine text={menor} className="mb-poster-small" style={estiloMenor} max={17} min={7.5} />}
        {destaque && <MembrosFitLine text={destaque} className="mb-poster-highlight" style={estiloDestaque} max={34} min={10} />}
      </div>
      {(locked || rascunho) && (
        <span className="absolute right-3 top-3 z-[2] flex items-center gap-1 rounded-full border border-white/20 bg-black/60 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur">
          {locked ? <Lock size={11} /> : null}
          {locked ? "Bloqueado" : "Rascunho"}
        </span>
      )}
    </div>
  );
}

/**
 * Texto da capa: uma linha menor e uma linha de destaque, cada uma sempre em
 * uma linha só. A fonte diminui para caber (MembrosFitLine); a estimativa
 * abaixo só evita um "pulo" antes do ajuste no navegador.
 */
export function textoDaCapa(titulo: string, capaTexto?: string | null, capaDestaque?: string | null) {
  let menor = (capaTexto ?? "").trim();
  let destaque = (capaDestaque ?? "").trim();
  if (!menor && !destaque) {
    const palavras = titulo.trim().split(/\s+/);
    destaque = palavras.length > 1 ? palavras.pop()! : palavras[0] ?? "";
    menor = palavras.length ? palavras.join(" ") : "";
    if (menor === destaque) menor = "";
  }
  const estimativa = (texto: string, larguraLetra: number, teto: number) =>
    Math.min(teto, 82 / Math.max(1, texto.length * larguraLetra)).toFixed(2);
  return {
    menor,
    destaque,
    estiloMenor: { fontSize: `${estimativa(menor, 0.5, 7.6)}cqw` },
    estiloDestaque: { fontSize: `${estimativa(destaque, 0.58, 15)}cqw` },
  };
}
