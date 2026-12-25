"use client";

/**
 * Contorno do dock. Em volta do Gideon a luz é branca; quando ele se oferece para ler os
 * dados, o azul acende e apaga junto com o orbe, como reflexo. `realce` ilumina a ponta
 * da cápsula ou do painel de módulos aberto.
 */
export function FioDoDock({ id, d, w, h, gideon, oferta = false, realce }: {
  id: string; d: string; w: number; h: number;
  gideon: { x: number; y: number } | null;
  oferta?: boolean;
  /** Da raiz (apagada) até a ponta (acesa), e a área onde vale. */
  realce?: { de: [number, number]; ate: [number, number]; area: string } | null;
}) {
  const luz = "var(--dk-luz)";
  return (
    <svg className="dk-fio" width={w} height={h} aria-hidden="true">
      <defs>
        <clipPath id={`${id}-dentro`}><path d={d} /></clipPath>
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
          <linearGradient id={`${id}-realce`} gradientUnits="userSpaceOnUse" x1={realce.de[0]} y1={realce.de[1]} x2={realce.ate[0]} y2={realce.ate[1]}>
            <stop offset="0" stopColor={luz} stopOpacity="0" />
            <stop offset=".3" stopColor={luz} stopOpacity=".1" />
            <stop offset="1" stopColor={luz} stopOpacity=".6" />
          </linearGradient>
        )}
      </defs>
      {/* Volume: a luz se acumula na beirada, como em vidro abaulado. */}
      <g clipPath={`url(#${id}-dentro)`} fill="none" stroke={luz}>
        <path d={d} strokeWidth="18" strokeOpacity=".03" />
        <path d={d} strokeWidth="11" strokeOpacity=".04" />
        <path d={d} strokeWidth="5" strokeOpacity=".07" />
      </g>
      <path d={d} fill="none" stroke="var(--dk-fio)" />
      {realce && <path d={d} fill="none" stroke={`url(#${id}-realce)`} strokeWidth="1.1" style={{ clipPath: realce.area }} />}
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
