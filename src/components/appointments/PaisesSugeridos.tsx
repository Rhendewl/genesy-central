"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Bandeira, PaisPicker } from "@/components/shared/PaisPicker";
import { paisPorCodigo } from "@/lib/paises";

/** Escolhe e ordena os países que aparecem primeiro no formulário público. */
export function PaisesSugeridos({ value, onChange }: { value: string[]; onChange: (codigos: string[]) => void }) {
  const [novo, setNovo] = useState<string | null>(null);
  const mover = (i: number, d: number) => { const l = [...value]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; onChange(l); };
  const adicionar = (c: string) => { if (!value.includes(c)) onChange([...value, c]); setNovo(null); };
  return (
    <div className="ps-lista">
      {value.map((c, i) => {
        const p = paisPorCodigo(c);
        if (!p) return null;
        return (
          <div key={c} className="ps-item">
            <span className="ps-ordem">{i + 1}</span>
            <Bandeira codigo={c} tamanho={26} />
            <span className="ps-nome">{p.nome}<small>+{p.ddi}{i === 0 ? " · padrão" : ""}</small></span>
            <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir ${p.nome}`}><ArrowUp size={15} /></button>
            <button type="button" onClick={() => mover(i, 1)} disabled={i === value.length - 1} aria-label={`Descer ${p.nome}`}><ArrowDown size={15} /></button>
            <button type="button" onClick={() => onChange(value.filter((x) => x !== c))} disabled={value.length === 1} aria-label={`Tirar ${p.nome}`}><X size={15} /></button>
          </div>
        );
      })}
      <div className="ps-add"><Plus size={15} /><PaisPicker value={novo} onChange={adicionar} placeholder="Adicionar país" sugeridos={value} /></div>
    </div>
  );
}
