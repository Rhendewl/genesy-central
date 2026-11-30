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
  return (
    <div className="mb-poster">
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt={titulo} loading="lazy" sizes={sizes} className={locked ? "mb-locked" : undefined} draggable={false} />
      ) : (
        <div className={`mb-poster-fallback ${locked ? "mb-locked" : ""}`}>
          {!locked && !rascunho && <img src="/g-cinza.svg" alt="" aria-hidden="true" className="absolute right-4 top-4 h-6 w-6 opacity-50" style={{ width: 24, height: 24 }} />}
          {eyebrow && <span className="mb-eyebrow relative mb-2 !text-[10px]">{eyebrow}</span>}
          <span className="mb-display-medium mb-poster-title relative uppercase leading-[1.02] text-white">{titulo}</span>
        </div>
      )}
      {(locked || rascunho) && (
        <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full border border-white/20 bg-black/60 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur">
          {locked ? <Lock size={11} /> : null}
          {locked ? "Bloqueado" : "Rascunho"}
        </span>
      )}
    </div>
  );
}
