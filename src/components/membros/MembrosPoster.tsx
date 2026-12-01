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
  locked = false,
  rascunho = false,
  sizes,
}: {
  imageUrl: string | null;
  titulo: string;
  eyebrow?: string;
  locked?: boolean;
  rascunho?: boolean;
  sizes?: string;
}) {
  // Nome em duas linhas como na referência: início leve, última palavra em negrito.
  const palavras = titulo.trim().split(/\s+/);
  const ultima = palavras.length > 1 ? palavras.pop()! : null;
  const inicio = palavras.join(" ");
  // Sempre duas linhas (como na referência): a fonte encolhe para a maior
  // linha caber inteira, sem quebrar.
  const maiorLinha = Math.max(inicio.length, ultima?.length ?? 0, 1);
  const fonte = `min(1.75rem, ${Math.min(12.5, 140 / maiorLinha).toFixed(2)}cqw)`;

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
        <span className="mb-poster-name" style={{ fontSize: fonte }}>
          {ultima ? (
            <>
              <span className="whitespace-nowrap font-light">{inicio}</span>
              <br />
              <span className="whitespace-nowrap font-bold">{ultima}</span>
            </>
          ) : (
            <span className="font-bold">{inicio}</span>
          )}
        </span>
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
