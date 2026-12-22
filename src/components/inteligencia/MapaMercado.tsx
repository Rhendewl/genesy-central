"use client";

import { memo, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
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

interface Vista { x: number; y: number; s: number }
const VISTA_INICIAL: Vista = { x: 0, y: 0, s: 1 };
const ESCALA_MIN = 1, ESCALA_MAX = 8;

/** Área visível do quadro em coordenadas do mapa (o quadro pode ser mais largo ou mais alto que o desenho). */
interface Visivel { x0: number; y0: number; x1: number; y1: number }
const VISIVEL_PADRAO: Visivel = { x0: 0, y0: 0, x1: MAPA_W, y1: MAPA_H };

/** Mantém pelo menos 20% do mapa dentro da área visível do quadro. */
function limitar(v: Vista, vis: Visivel = VISIVEL_PADRAO): Vista {
  const s = Math.max(ESCALA_MIN, Math.min(ESCALA_MAX, v.s));
  const w = MAPA_W * s, h = MAPA_H * s;
  const mx = 0.2 * Math.min(w, vis.x1 - vis.x0), my = 0.2 * Math.min(h, vis.y1 - vis.y0);
  const x = Math.min(vis.x1 - mx, Math.max(vis.x0 + mx - w, v.x));
  const y = Math.min(vis.y1 - my, Math.max(vis.y0 + my - h, v.y));
  return { x, y, s };
}

/** Vista centrada no bairro, com zoom que o deixa ocupar cerca de metade do quadro. */
function vistaDo(chave: string): Vista {
  const [x0, y0, x1, y1] = caixaDa(chave);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const s = Math.max(1.6, Math.min(3, (0.5 * MAPA_W) / Math.max(60, x1 - x0), (0.5 * MAPA_H) / Math.max(60, y1 - y0)));
  return limitar({ x: MAPA_W / 2 - s * cx, y: MAPA_H / 2 - s * cy, s });
}

/**
 * Mapa com navegação própria: arrastar move, a roda do mouse e a pinça do
 * touchpad aproximam no ponto do cursor, dois dedos aproximam no celular.
 * O clique num bairro continua selecionando; "Aproximar do bairro" (zoom)
 * centraliza nele com animação.
 */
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
  const svgRef = useRef<SVGSVGElement>(null);
  const [vista, setVista] = useState<Vista>(VISTA_INICIAL);
  const [animar, setAnimar] = useState(true);
  const [arrastando, setArrastando] = useState(false);
  const vistaRef = useRef(vista);
  vistaRef.current = vista;
  const ponteiros = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ inicio: { x: number; y: number }; vista: Vista; moveu: boolean; dist?: number; meio?: { x: number; y: number } } | null>(null);
  const bloquearClique = useRef(false);

  /** Área do quadro em coordenadas do mapa, para o limite de arraste. */
  const visivel = useCallback((): Visivel => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return VISIVEL_PADRAO;
    const r = svg.getBoundingClientRect();
    const inv = ctm.inverse();
    const a = new DOMPoint(r.left, r.top).matrixTransform(inv), b = new DOMPoint(r.right, r.bottom).matrixTransform(inv);
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  }, []);

  /** Quantas unidades do mapa cabem num pixel da tela. */
  const porPixel = useCallback(() => 1 / Math.max(1e-6, svgRef.current?.getScreenCTM()?.a ?? 1), []);

  const mudar = useCallback((v: Vista, comAnimacao: boolean) => {
    setAnimar(comAnimacao);
    setVista(limitar(v, visivel()));
  }, [visivel]);

  // "Aproximar do bairro": centraliza ao ligar e ao trocar de bairro com ele ligado; ao desligar, volta à cidade.
  const zoomAnterior = useRef(zoom);
  useEffect(() => {
    if (zoom) mudar(vistaDo(selecionado), true);
    else if (zoomAnterior.current) mudar(VISTA_INICIAL, true);
    zoomAnterior.current = zoom;
  }, [zoom, selecionado, mudar]);

  /** Ponto da tela em coordenadas do mapa (antes do zoom). */
  const paraSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: 0, y: 0 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }, []);

  const zoomEm = useCallback((p: { x: number; y: number }, fator: number, base = vistaRef.current, comAnimacao = false) => {
    const s = Math.max(ESCALA_MIN, Math.min(ESCALA_MAX, base.s * fator));
    const k = s / base.s;
    mudar({ s, x: p.x - (p.x - base.x) * k, y: p.y - (p.y - base.y) * k }, comAnimacao);
  }, [mudar]);

  // Roda do mouse e pinça do touchpad (o navegador manda a pinça como wheel com ctrlKey).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const escalaDelta = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        // arraste de dois dedos na horizontal: move
        const k = porPixel();
        mudar({ ...vistaRef.current, x: vistaRef.current.x - e.deltaX * escalaDelta * k, y: vistaRef.current.y - e.deltaY * escalaDelta * k }, false);
        return;
      }
      const intensidade = e.ctrlKey ? 0.012 : 0.0022;
      zoomEm(paraSvg(e.clientX, e.clientY), Math.exp(-e.deltaY * escalaDelta * intensidade));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [mudar, paraSvg, porPixel, zoomEm]);

  const aoApertar = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    bloquearClique.current = false;
    ponteiros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = Array.from(ponteiros.current.values());
    if (pts.length === 1) gesto.current = { inicio: { x: e.clientX, y: e.clientY }, vista: vistaRef.current, moveu: false };
    if (pts.length === 2) {
      const [a, b] = pts;
      gesto.current = { inicio: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, vista: vistaRef.current, moveu: true, dist: Math.hypot(a.x - b.x, a.y - b.y), meio: paraSvg((a.x + b.x) / 2, (a.y + b.y) / 2) };
    }
  };

  const aoMover = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!ponteiros.current.has(e.pointerId) || !gesto.current) return;
    ponteiros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesto.current;
    const svg = svgRef.current!;
    const k = porPixel();
    const pts = Array.from(ponteiros.current.values());
    if (pts.length >= 2 && g.dist && g.meio) {
      const [a, b] = pts;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const meio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const s = Math.max(ESCALA_MIN, Math.min(ESCALA_MAX, g.vista.s * (dist / g.dist)));
      const f = s / g.vista.s;
      mudar({ s, x: g.meio.x - (g.meio.x - g.vista.x) * f + (meio.x - g.inicio.x) * k, y: g.meio.y - (g.meio.y - g.vista.y) * f + (meio.y - g.inicio.y) * k }, false);
      return;
    }
    const dx = e.clientX - g.inicio.x, dy = e.clientY - g.inicio.y;
    if (!g.moveu && Math.hypot(dx, dy) < 4) return;
    if (!g.moveu) {
      g.moveu = true;
      setArrastando(true);
      svg.setPointerCapture?.(e.pointerId);
    }
    mudar({ ...g.vista, x: g.vista.x + dx * k, y: g.vista.y + dy * k }, false);
  };

  const aoSoltar = (e: ReactPointerEvent<SVGSVGElement>) => {
    ponteiros.current.delete(e.pointerId);
    if (gesto.current?.moveu) bloquearClique.current = true;
    if (ponteiros.current.size === 1) {
      const [p] = Array.from(ponteiros.current.values());
      gesto.current = { inicio: p, vista: vistaRef.current, moveu: true };
    } else if (ponteiros.current.size === 0) {
      gesto.current = null;
      setArrastando(false);
    }
  };

  const transform = `translate(${vista.x.toFixed(2)}px, ${vista.y.toFixed(2)}px) scale(${vista.s.toFixed(3)})`;
  const tamanhoRotulo = 9 / Math.sqrt(vista.s);
  const botao = "grid h-8 w-8 place-items-center rounded-lg border backdrop-blur-md transition-colors hover:bg-[var(--hover)] disabled:opacity-40";
  const estiloBotao = { borderColor: "var(--glass-border)", background: "var(--bg-modal)", color: "var(--text-title)" };
  const centro = { x: MAPA_W / 2, y: MAPA_H / 2 };

  const apagaJp = cidade === "cab", apagaCab = cidade === "jp";
  const mostrar = new Set([...rotulos, selecionado, hover ?? ""]);

  return (
    <div className="relative h-full w-full">
    <svg
      ref={svgRef}
      viewBox={`0 0 ${MAPA_W} ${MAPA_H}`} role="img"
      aria-label="Mapa dos bairros de João Pessoa e Cabedelo colorido pela camada escolhida. Arraste para mover; use a roda do mouse ou a pinça para aproximar."
      className={`${className} select-none`}
      style={{ cursor: arrastando ? "grabbing" : "grab", touchAction: vista.s > 1.01 ? "none" : "pan-y" }}
      onPointerDown={aoApertar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar}
      onClickCapture={(e) => { if (bloquearClique.current) { e.stopPropagation(); e.preventDefault(); bloquearClique.current = false; } }}
      onDoubleClick={(e) => zoomEm(paraSvg(e.clientX, e.clientY), 2, vistaRef.current, true)}
    >
      <defs>
        <filter id="mapa-brilho" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#ffffff" floodOpacity="0.35" />
        </filter>
      </defs>
      <text x={505} y={210} textAnchor="middle" fontSize={10} letterSpacing={3} fill="rgba(39,163,255,.55)" transform="rotate(90 505 210)">OCEANO ATLÂNTICO</text>
      <g style={{ transform, transformOrigin: "0 0", transition: animar ? "transform .7s cubic-bezier(.2,.8,.2,1)" : "none" }} onMouseLeave={() => onHover(null)}>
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
          <text key={`r-${b.id}`} x={b.lx} y={b.ly + 3} textAnchor="middle" fontSize={tamanhoRotulo} fontWeight={600} fill="var(--text-title)" stroke="var(--background)" strokeWidth={3} paintOrder="stroke" style={{ pointerEvents: "none" }}>{b.nome}</text>
        ))}
        <text x={405} y={70} textAnchor="middle" fontSize={11} fontWeight={700} letterSpacing={2} fill="color-mix(in srgb, var(--text-title) 55%, transparent)" style={{ pointerEvents: "none" }}>CABEDELO</text>
        <text x={190} y={640} textAnchor="middle" fontSize={11} fontWeight={700} letterSpacing={2} fill="color-mix(in srgb, var(--text-title) 40%, transparent)" style={{ pointerEvents: "none" }}>JOÃO PESSOA</text>
      </g>
    </svg>
    <div className="absolute bottom-3 right-3 flex flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" aria-label="Aproximar" title="Aproximar" className={botao} style={estiloBotao} disabled={vista.s >= ESCALA_MAX} onClick={() => zoomEm(centro, 1.6, vistaRef.current, true)}><Plus size={14} /></button>
      <button type="button" aria-label="Afastar" title="Afastar" className={botao} style={estiloBotao} disabled={vista.s <= ESCALA_MIN} onClick={() => zoomEm(centro, 1 / 1.6, vistaRef.current, true)}><Minus size={14} /></button>
      <button type="button" aria-label="Ver a cidade inteira" title="Ver a cidade inteira" className={botao} style={estiloBotao} disabled={vista.s <= ESCALA_MIN && vista.x === 0 && vista.y === 0} onClick={() => mudar(VISTA_INICIAL, true)}><RotateCcw size={13} /></button>
    </div>
    </div>
  );
});
