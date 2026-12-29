"use client";

import { useState } from "react";
import { CalendarClock, Check } from "lucide-react";
import type { Pauta } from "@/lib/ritmo/regras";
import { DateInput } from "@/components/ui/DateInput";
import { TimeInput } from "@/components/ui/TimeInput";
import { doCampo, paraCampo } from "./api";

const hojeAs = (dias: number, hora: string) => {
  const d = new Date(Date.now() - 10_800_000 + dias * 86_400_000).toISOString().slice(0, 10);
  return `${d}T${hora}`;
};

/** Dia e hora de postar, e o "já programei no Instagram" que leva a pauta pra "No ar" sozinha no horário. */
export function QuandoPostar({ pauta, ocupado, programar = false, onSalvar, onFechar }: { pauta: Pauta; ocupado: boolean; programar?: boolean; onSalvar: (campos: Record<string, unknown>, aviso: string) => void; onFechar: () => void }) {
  const inicial = paraCampo(pauta.publicar_em);
  const [dia, setDia] = useState(inicial.slice(0, 10));
  const [hora, setHora] = useState(inicial.slice(11, 16) || "19:00");
  const [programada, setProgramada] = useState(Boolean(pauta.programada) || programar);
  const valor = dia ? `${dia}T${hora || "19:00"}` : "";
  const atalhos: Array<[string, string]> = [["Hoje, 19h", hojeAs(0, "19:00")], ["Amanhã, 12h", hojeAs(1, "12:00")], ["Amanhã, 19h", hojeAs(1, "19:00")]];
  const salvar = () => {
    const quando = doCampo(valor);
    onSalvar({ publicar_em: quando, programada: programada && Boolean(quando) },
      !quando ? "Pauta sem data" : programada ? "Programada. No horário ela vai pra No ar sozinha." : "Data marcada");
  };
  return (
    <div className="rt-quando" role="group" aria-label="Quando postar">
      <div className="rt-quando-cab"><CalendarClock size={16} /><b>Quando vai ao ar</b></div>
      <div className="rt-quando-atalhos">{atalhos.map(([nome, v]) => <button key={nome} type="button" className={`rt-chip${valor === v ? " on" : ""}`} onClick={() => { setDia(v.slice(0, 10)); setHora(v.slice(11, 16)); }}>{nome}</button>)}</div>
      <div className="rt-quando-campos">
        <div><span>Dia</span><DateInput className="rt-quando-campo" aria-label="Dia da postagem" value={dia} onChange={(e) => setDia(e.target.value)} /></div>
        <div><span>Hora</span><TimeInput className="rt-quando-campo" aria-label="Hora da postagem" minuteStep={5} value={hora} onChange={setHora} /></div>
      </div>
      <label className="rt-quando-prog">
        <input type="checkbox" checked={programada} onChange={(e) => setProgramada(e.target.checked)} />
        <span><b>Já programei no Instagram</b><small>No horário marcado, a pauta vai sozinha pra “No ar”.</small></span>
      </label>
      <div className="rt-quando-bts">
        {pauta.publicar_em && <button type="button" className="rt-link" disabled={ocupado} onClick={() => onSalvar({ publicar_em: null, programada: false }, "Data tirada")}>Tirar a data</button>}
        <button type="button" className="rt-b s" onClick={onFechar}>Cancelar</button>
        <button type="button" className="rt-b p s" disabled={ocupado || (programada && !dia)} onClick={salvar}><Check size={14} />Salvar</button>
      </div>
    </div>
  );
}
