"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { META, type Contagem, type TipoPauta } from "@/lib/ritmo/regras";
import { Cartao, Rotulo } from "./base";

interface Resumo { contagem: Contagem; pautas: Array<{ titulo: string; status: string }> }

/** O card do Ritmo no Início: o que falta na semana e a próxima pauta, com atalho pra torre. */
export function RitmoCard({ ordem, className }: { ordem: number; className?: string }) {
  const [dados, setDados] = useState<{ contagem: Contagem; proxima: string | null } | null>(null);
  const [sumiu, setSumiu] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const r = await fetch("/api/ritmo", { cache: "no-store" });
        if (!r.ok) throw new Error();
        const j = (await r.json()) as Resumo;
        const prox = j.pautas.find((p) => p.status === "pronta" || p.status === "gravada");
        if (vivo) setDados({ contagem: j.contagem, proxima: prox?.titulo ?? null });
      } catch { if (vivo) setSumiu(true); }
    })();
    return () => { vivo = false; };
  }, []);

  if (sumiu) return null;
  const c = dados?.contagem;
  const falta = c ? (Object.keys(META) as TipoPauta[]).reduce((s, t) => s + Math.max(0, META[t] - c[t]), 0) : 0;
  const frase = !c ? "" : falta === 0 ? "Meta da semana batida" : `${falta === 1 ? "Falta 1 peça" : `Faltam ${falta} peças`} até domingo`;

  return (
    <Cartao ordem={ordem} rotulo="Obra Digital" className={`flex flex-col gap-2 p-5 ${className ?? ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <Rotulo>Obra Digital</Rotulo>
        <Link href="/ritmo?tela=torre" className="whitespace-nowrap text-[12.5px] hover:underline" style={{ color: "var(--ini-texto-2)" }}>Ver a torre</Link>
      </div>
      <p className="text-[21px] font-semibold leading-tight tracking-tight">
        {frase || <span className="ini-esqueleto inline-block h-6 w-40" />}
      </p>
      {c && (
        <div className="flex gap-1.5" aria-hidden>
          {(Object.keys(META) as TipoPauta[]).flatMap((t) => Array.from({ length: META[t] }, (_, i) => (
            <i key={`${t}${i}`} className="h-2 w-5 rounded-full" style={{ background: i < c[t] ? "linear-gradient(90deg,#0d5c9c,#27a3ff)" : "color-mix(in srgb, var(--ini-texto-2) 25%, transparent)" }} />
          )))}
        </div>
      )}
      {dados?.proxima && <Link href="/ritmo" className="text-[12.5px] hover:underline" style={{ color: "var(--ini-texto-2)" }}>Próxima: {dados.proxima}</Link>}
    </Cartao>
  );
}
