"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import Image from "next/image";
import { resumoDoAno, type Trofeu } from "@/lib/ritmo/torre";
import { ritmoApi } from "./api";
import type { TorreDados } from "./TorreView";
import { fazGiro } from "./torre/cena.js";
import "./torre/torre.css";

const CATEGORIAS = ["Constância", "Produção", "Alcance"];
const pl = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;

interface Giro { solta(): void; vai(): void; carrega(id: string, ok: boolean): void }

export function TrofeusView() {
  const [torre, setTorre] = useState<TorreDados | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [atual, setAtual] = useState("chave");
  const [pronto, setPronto] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const giro = useRef<Giro | null>(null);

  const carregar = useCallback(async () => {
    try { setTorre(await ritmoApi<TorreDados>("/torre")); setFalhou(false); }
    catch { setFalhou(true); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  useEffect(() => {
    const canvas = cv.current;
    if (!canvas || giro.current || !torre) return;
    giro.current = fazGiro(canvas, { ativo: () => true, pronto: (ok: boolean) => setPronto(ok) }) as unknown as Giro;
    giro.current.vai();
    return () => { giro.current?.solta(); giro.current = null; };
  }, [torre]);

  const t = torre?.trofeus.find((x) => x.id === atual) ?? null;
  useEffect(() => { if (t) giro.current?.carrega(t.id, t.ok); }, [t]);

  if (!torre) return <div className="grid min-h-[46vh] place-items-center">{falhou ? <button type="button" className="rt-b" onClick={() => void carregar()}>Tentar de novo</button> : <Loader2 className="animate-spin text-[var(--muted-foreground)]" />}</div>;

  const ganhos = torre.trofeus.filter((x) => x.ok).length;
  const perto = torre.trofeus.filter((x) => !x.ok).sort((a, b) => b.v - a.v)[0];
  const r = resumoDoAno(torre.semanas, torre.n);

  return (
    <div className="tv rt-cores tv-trofeus">
      <div className="tv-tcol">
        <section className="rt-cartao tv-resumo">
          <div><b>{ganhos} de 12</b><span className="rt-suave">{perto ? `Mais perto: ${perto.n}` : "Coleção completa"}</span></div>
          <div><b>{pl(r.seq, "semana", "semanas")}</b><span className="rt-suave">de sequência. Recorde: {r.rec}</span></div>
          <div><b>{r.pr} de 52</b><span className="rt-suave">{r.pr === 1 ? "andar aceso" : "andares acesos"}</span></div>
        </section>
        {CATEGORIAS.map((nome, c) => {
          const lista = torre.trofeus.filter((x) => x.c === c);
          return (
            <section key={nome} className="rt-cartao tv-cat">
              <div className="tv-k2"><h3>{nome}</h3><span className="rt-suave">{lista.filter((x) => x.ok).length} de {lista.length}</span></div>
              <div className="tv-grade">
                {lista.map((x: Trofeu) => (
                  <button key={x.id} type="button" className={x.ok ? "" : "x"} aria-pressed={x.id === atual} onClick={() => setAtual(x.id)}>
                    <Image src={`/ritmo/tt/${x.id}.webp`} alt="" width={96} height={96} unoptimized />
                    <b>{x.n}</b>
                    <span className="rt-suave">{x.ok ? "Conquistado" : x.v > 0 ? `${Math.round(x.v * 100)}%` : "Bloqueado"}</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <section className={`rt-cartao tv-palanque${t?.ok ? "" : " x"}${pronto ? " pronto" : ""}`} aria-label="Troféu em 3D">
        <canvas ref={cv} aria-label={t ? `Troféu ${t.n} em 3D, arraste para girar` : "Troféu em 3D"} />
        {t && (
          <div className="tv-tinfo">
            <h3>{t.n}</h3>
            <p className="rt-suave">{t.d}</p>
            <p className="tv-tst" style={{ color: t.ok ? "#58c07a" : "var(--rt-elo)" }}>{t.s}</p>
            {!t.ok && t.v > 0 && <div className="tv-barra" aria-hidden><b style={{ width: `${Math.round(t.v * 100)}%` }} /></div>}
          </div>
        )}
      </section>
    </div>
  );
}
