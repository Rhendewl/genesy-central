import { Lock } from "lucide-react";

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
        {menor && (
          <span className="mb-poster-small" style={estiloMenor}>
            {menor}
          </span>
        )}
        {destaque && (
          <span className="mb-poster-highlight" style={estiloDestaque}>
            {destaque}
          </span>
        )}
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
 * Texto da capa: uma linha menor e um destaque maior.
 * Os tamanhos têm piso legível; em vez de encolher demais, o texto quebra em
 * mais linhas (sem nunca partir uma palavra) e respeita a margem lateral.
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
  const maiorPalavra = (texto: string) => Math.max(1, ...texto.split(/\s+/).map((p) => p.length));
  // Destaque: entre 1.2rem e 2.1rem; diminui só o necessário para a maior palavra caber.
  const destaqueCqw = Math.min(15, 132 / maiorPalavra(destaque));
  // Menor: entre 0.85rem e 1.1rem.
  const menorCqw = Math.min(7.6, 120 / maiorPalavra(menor));
  return {
    menor,
    destaque,
    estiloMenor: { fontSize: `clamp(0.85rem, ${menorCqw.toFixed(2)}cqw, 1.1rem)` },
    estiloDestaque: { fontSize: `clamp(1.2rem, ${destaqueCqw.toFixed(2)}cqw, 2.1rem)` },
  };
}
