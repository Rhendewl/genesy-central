"use client";

/**
 * Contorno do dock. Em volta do Gideon a luz é branca; quando ele se oferece para ler os
 * dados, o azul acende e apaga junto com o orbe, como reflexo. `realce` é a luz de cima e de baixo
 * da cápsula ou do painel de módulos aberto, igual à da barra.
 */
export function FioDoDock({ id, d, w, h, gideon, oferta = false, realce }: {
  id: string; d: string; w: number; h: number;
  gideon: { x: number; y: number } | null;
  oferta?: boolean;
  /** Topo e base do que se abriu, a área onde vale e quanto já abriu (0 a 1). */
  realce?: { topo: number; base: number; area: string; forca: number } | null;
}) {
  const luz = "var(--dk-luz)";
  return (
    <svg className="dk-fio" width={w} height={h} aria-hidden="true">
      <defs>
        {gideon && <>
          <radialGradient id={`${id}-branco`} gradientUnits="userSpaceOnUse" cx={gideon.x} cy={gideon.y} r="82">
            <stop offset=".42" stopColor={luz} stopOpacity=".7" />
            <stop offset=".62" stopColor={luz} stopOpacity=".26" />
            <stop offset="1" stopColor={luz} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${id}-azul`} gradientUnits="userSpaceOnUse" cx={gideon.x} cy={gideon.y} r="104">
            <stop offset=".34" stopColor="#5fd0ff" />
            <stop offset=".56" stopColor="#25a5ff" stopOpacity=".6" />
            <stop offset="1" stopColor="#25a5ff" stopOpacity="0" />
          </radialGradient>
          <filter id={`${id}-brilho`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4.5" /></filter>
        </>}
        {realce && (
          <linearGradient id={`${id}-realce`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={realce.topo} y2={realce.base}>
            <stop offset="0" stopColor={luz} stopOpacity=".36" />
            <stop offset=".18" stopColor={luz} stopOpacity=".05" />
            <stop offset=".82" stopColor={luz} stopOpacity=".05" />
            <stop offset="1" stopColor={luz} stopOpacity=".3" />
          </linearGradient>
        )}
      </defs>
      <path d={d} fill="none" stroke="var(--dk-fio)" />
      {realce && <path d={d} fill="none" stroke={`url(#${id}-realce)`} style={{ clipPath: realce.area, opacity: realce.forca }} />}
      {gideon && <path d={d} fill="none" stroke={`url(#${id}-branco)`} strokeWidth="1.1" />}
      {gideon && oferta && (
        <g className="dk-reflexo">
          <path d={d} fill="none" stroke={`url(#${id}-azul)`} strokeWidth="6" filter={`url(#${id}-brilho)`} opacity=".75" />
          <path d={d} fill="none" stroke={`url(#${id}-azul)`} strokeWidth="1.5" />
        </g>
      )}
    </svg>
  );
}
