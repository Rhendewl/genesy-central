"use client";

import { memo, useMemo } from "react";
import { BAIRROS_JP, CABEDELO_BOUNDS, CABEDELO_PATH, MAPA_H, MAPA_W, PONTOS_CABEDELO } from "@/lib/inteligencia/mapa-jp";
import { corCalor } from "./ui";

export interface ValorMapa { t: number | null; texto: string }

export const CHAVE_CABEDELO = "cabedelo";

/** Nome do bairro/ponto pela chave do mapa. */
export const NOMES_MAPA: Record<string, string> = Object.fromEntries([
  ...BAIRROS_JP.map((b) => [b.id, b.nome]),
  ...PONTOS_CABEDELO.map((p) => [p.id, p.nome]),
  [CHAVE_CABEDELO, "Cabedelo"],
]);
export const CIDADE_DA_CHAVE = (chave: string) => (chave === CHAVE_CABEDELO || PONTOS_CABEDELO.some((p) => p.id === chave) ? "Cabedelo" : "João Pessoa");

function caixaDa(chave: string): [number, number, number, number] {
  const b = BAIRROS_JP.find((x) => x.id === chave);
  if (b) return b.b;
  const p = PONTOS_CABEDELO.find((x) => x.id === chave);
  if (p) return [p.x - 40, p.y - 40, p.x + 40, p.y + 40];
  return CABEDELO_BOUNDS;
}

export const MapaMercado = memo(function MapaMercado({
  valores, selecionado, hover, zoom, cidade, rotulos, onSelect, onHover, className = "block h-auto w-full",
}: {
  className?: string;
  valores: Map<string, ValorMapa>;
  selecionado: string;
  hover: string | null;
  zoom: boolean;
  cidade: "todos" | "jp" | "cab";
  rotulos: string[];
  onSelect: (chave: string) => void;
  onHover: (chave: string | null) => void;
}) {
  const transform = useMemo(() => {
    if (!zoom) return "translate(0px, 0px) scale(1)";
    const [x0, y0, x1, y1] = caixaDa(selecionado);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const s = Math.max(1.6, Math.min(3, (0.5 * MAPA_W) / Math.max(60, x1 - x0), (0.5 * MAPA_H) / Math.max(60, y1 - y0)));
    return `translate(${(MAPA_W / 2 - s * cx).toFixed(1)}px, ${(MAPA_H / 2 - s * cy).toFixed(1)}px) scale(${s.toFixed(2)})`;
  }, [selecionado, zoom]);

  const apagaJp = cidade === "cab", apagaCab = cidade === "jp";
  const mostrar = new Set([...rotulos, selecionado, hover ?? ""]);

  return (
    <svg viewBox={`0 0 ${MAPA_W} ${MAPA_H}`} role="img" aria-label="Mapa dos bairros de João Pessoa e Cabedelo colorido pela camada escolhida" className={`${className} select-none`}>
      <defs>
        <filter id="mapa-brilho" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#ffffff" floodOpacity="0.35" />
        </filter>
      </defs>
      <text x={505} y={210} textAnchor="middle" fontSize={10} letterSpacing={3} fill="rgba(39,163,255,.55)" transform="rotate(90 505 210)">OCEANO ATLÂNTICO</text>
      <g style={{ transform, transformOrigin: "0 0", transition: "transform .8s cubic-bezier(.2,.8,.2,1)" }} onMouseLeave={() => onHover(null)}>
        <path
          d={CABEDELO_PATH}
          fill={selecionado === CHAVE_CABEDELO ? "color-mix(in srgb, var(--text-title) 16%, transparent)" : hover === CHAVE_CABEDELO ? "color-mix(in srgb, var(--text-title) 11%, transparent)" : "color-mix(in srgb, var(--text-title) 6%, transparent)"}
          stroke="color-mix(in srgb, var(--text-title) 28%, transparent)" strokeWidth={0.8} vectorEffect="non-scaling-stroke"
          opacity={apagaCab ? 0.25 : 1} style={{ cursor: "pointer", transition: "fill .3s, opacity .4s" }}
          onClick={() => onSelect(CHAVE_CABEDELO)} onMouseEnter={() => onHover(CHAVE_CABEDELO)}
        ><title>Cabedelo</title></path>
        {BAIRROS_JP.map((b) => {
          const v = valores.get(b.id);
          const sel = b.id === selecionado, hov = b.id === hover;
          return (
            <path
              key={b.id} d={b.d}
              fill={corCalor(v?.t, 0.95) ?? "color-mix(in srgb, var(--text-title) 7%, transparent)"}
              stroke={sel ? "var(--text-title)" : hov ? "color-mix(in srgb, var(--text-title) 80%, transparent)" : v?.t != null ? "color-mix(in srgb, var(--background) 70%, transparent)" : "color-mix(in srgb, var(--text-title) 14%, transparent)"}
              strokeWidth={sel ? 2.6 : hov ? 1.8 : 0.8} vectorEffect="non-scaling-stroke"
              filter={sel && v?.t != null ? "url(#mapa-brilho)" : undefined}
              opacity={apagaJp ? 0.25 : 1}
              style={{ cursor: "pointer", transition: "fill .5s ease, stroke .2s ease, opacity .4s ease" }}
              onClick={() => onSelect(b.id)} onMouseEnter={() => onHover(b.id)}
            ><title>{`${b.nome}: ${v?.texto ?? "sem dado"}`}</title></path>
          );
        })}
        {PONTOS_CABEDELO.map((p) => {
          const v = valores.get(p.id);
          const ativo = p.id === selecionado || p.id === hover;
          const cor = corCalor(v?.t) ?? "var(--text-subtitle)";
          return (
            <g key={p.id} style={{ cursor: "pointer" }} opacity={apagaCab ? 0.3 : 1} onClick={() => onSelect(p.id)} onMouseEnter={() => onHover(p.id)}>
              <circle cx={p.x} cy={p.y} r={6} fill="none" stroke={cor} strokeWidth={1.5} className="inteligencia-pulso" />
              <circle cx={p.x} cy={p.y} r={ativo ? 8 : 6} fill={cor} stroke="var(--background)" strokeWidth={1.5} style={{ transition: "r .2s" }}><title>{`${p.nome}: ${v?.texto ?? "sem dado"}`}</title></circle>
              <text x={p.id === "jacare" ? p.x - 44 : p.x + 10} y={p.y + 4} fontSize={10} fontWeight={600} fill="var(--text-title)" stroke="var(--background)" strokeWidth={3} paintOrder="stroke" style={{ pointerEvents: "none" }}>{p.nome}</text>
            </g>
          );
        })}
        {BAIRROS_JP.filter((b) => mostrar.has(b.id)).map((b) => (
          <text key={`r-${b.id}`} x={b.lx} y={b.ly + 3} textAnchor="middle" fontSize={zoom ? 6 : 9} fontWeight={600} fill="var(--text-title)" stroke="var(--background)" strokeWidth={3} paintOrder="stroke" style={{ pointerEvents: "none" }}>{b.nome}</text>
        ))}
        <text x={405} y={70} textAnchor="middle" fontSize={11} fontWeight={700} letterSpacing={2} fill="color-mix(in srgb, var(--text-title) 55%, transparent)" style={{ pointerEvents: "none" }}>CABEDELO</text>
        <text x={190} y={640} textAnchor="middle" fontSize={11} fontWeight={700} letterSpacing={2} fill="color-mix(in srgb, var(--text-title) 40%, transparent)" style={{ pointerEvents: "none" }}>JOÃO PESSOA</text>
      </g>
    </svg>
  );
});
