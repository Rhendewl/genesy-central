"use client";

// A aba Semana: o andar da semana em 3D, peça a peça, com o que falta até domingo.
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Play } from "lucide-react";
import { inicioDaSemana } from "@/lib/ritmo/torre";
import { ESTADOS } from "@/components/ritmo/TorreView";
import "./torre/torre.css";

type Andar = { dados: (estados: number[], extra: boolean) => void; pulsa: (i: number) => void; pinta: () => void; mede: () => void; vai: () => void };
type Semana = { w: number; s: number; x: number[] };
type Torre = { semanas: Semana[]; n: number; vaga: { w: number; k: number } | null; comentarios: number };

const PART = ["Reel 1", "Reel 2", "Carrossel", "Stories, dia 1", "Stories, dia 2", "Stories, dia 3"];
const dm = (d: Date) => `${d.getDate()} de ${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][d.getMonth()]}`;
const pl = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;

export function SemanaView({ onVerPautas }: { onVerPautas: () => void }) {
  const [torre, setTorre] = useState<Torre | null>(null);
  const [falhou, setFalhou] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const rots = useRef<HTMLDivElement>(null);
  const andar = useRef<Andar | null>(null);

  const carregar = useCallback(async () => {
    setFalhou(false);
    try {
      const r = await fetch("/api/ritmo/torre");
      if (!r.ok) throw new Error();
      setTorre((await r.json()) as Torre);
    } catch {
      setFalhou(true);
    }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  useEffect(() => {
    const canvas = cv.current;
    if (!canvas || andar.current) return;
    let vivo = true;
    let obs: MutationObserver | null = null;
    void import("./torre/cena.js").then((m) => {
      if (!vivo || !cv.current) return;
      const o = (m as { fazAndar: (c: HTMLCanvasElement, ui: unknown) => unknown }).fazAndar(cv.current, {
        escuro: () => !document.documentElement.classList.contains("light"),
        ativo: () => true,
        rots: rots.current,
        rotulos: PART.map((p) => p.replace(", dia", "")),
      }) as Andar;
      andar.current = o;
      o.mede();
      obs = new MutationObserver(() => o.pinta());
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    });
    return () => { vivo = false; obs?.disconnect(); andar.current = null; };
  }, []);

  const n = torre?.n ?? 0;
  const f = torre && n >= 1 && n <= 52 ? torre.semanas[n - 1] : null;
  const estados = f ? f.x.map((e) => (f.s === 7 ? 7 : e)) : [0, 0, 0, 0, 0, 0];
  const extra = f?.s === 6;

  useEffect(() => { if (torre && andar.current) andar.current.dados(estados, !!extra); }, [torre]); // eslint-disable-line react-hooks/exhaustive-deps

  const ini = f ? inicioDaSemana(n) : null;
  const fim = ini ? new Date(ini.getTime() + 6 * 86_400_000) : null;
  const noAr = estados.filter((e) => e === 4).length;
  const faltam = [Math.max(0, 2 - estados.slice(0, 2).filter((e) => e === 4).length), Math.max(0, 1 - (estados[2] === 4 ? 1 : 0)), Math.max(0, 3 - estados.slice(3).filter((e) => e === 4).length)];
  const frase = !f ? (n === 0 ? "A fundação está pronta. O 1º andar começa com o primeiro post do ano." : "2027 completo.") :
    noAr === 6 ? (extra ? "Meta batida e terraço aberto." : "As 6 peças estão no ar. Meta batida.") :
    "Até domingo: " + [faltam[0] ? pl(faltam[0], "reel", "reels") : "", faltam[1] ? pl(faltam[1], "carrossel", "carrosséis") : "", faltam[2] ? pl(faltam[2], "dia", "dias") + " de stories" : ""].filter(Boolean).join(", ") + ".";

  return (
    <div className="tv rt-cores sm-wrap">
      <div className="rt-cartao sm-pla">
        <canvas ref={cv} className="sm-canvas" aria-label="O andar da semana em 3D, dividido em seis partes" />
        <div ref={rots} className="sm-rots" aria-hidden />
        {!torre && <div className="tv-carregando">{falhou ? <button type="button" className="rt-b" onClick={() => void carregar()}>Tentar de novo</button> : <Loader2 className="animate-spin text-[var(--muted-foreground)]" />}</div>}
        <header className="sm-cab">
          <p className="tv-k">{f && ini && fim ? `${f.w}º andar, de ${dm(ini)} a ${dm(fim)}` : n === 0 ? "Antes do 1º andar" : "Ano fechado"}</p>
          <h2>{extra ? "Terraço com jardim" : noAr === 6 ? "Andar aceso" : `${noAr} de 6 peças no ar`}</h2>
          <p className="tv-d">{frase}</p>
        </header>
      </div>
      <div className="sm-pcs">
        {PART.map((p, i) => {
          const e = estados[i];
          const ehVaga = !!torre?.vaga && torre.vaga.w === n && torre.vaga.k === i;
          return (
            <div key={p} className={`rt-cartao sm-pc${ehVaga ? " on" : ""}`}>
              <i className={`am s${e === 4 ? 5 : e}`} aria-hidden />
              <div>
                <span className="rt-suave tv-k">{p}</span>
                <b>{ESTADOS[Math.min(e, 7)][0]}</b>
              </div>
              {e === 4 ? <span className="sm-ok">No ar</span> : ehVaga ? <button type="button" className="rt-b p" onClick={onVerPautas}><Play size={15} />Gravar</button> : <button type="button" className="rt-b" onClick={() => { andar.current?.pulsa(i); }}>Ver no andar</button>}
            </div>
          );
        })}
        <p className="rt-suave sm-nota">Cada parte do andar é uma peça da semana. Reel e carrossel acendem sozinhos quando o post sai na conta escolhida; os dias de stories você marca na pauta.</p>
      </div>
    </div>
  );
}
