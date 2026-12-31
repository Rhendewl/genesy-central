"use client";

import { useState } from "react";
import { CalendarClock, Check, X } from "lucide-react";
import type { Pauta } from "@/lib/ritmo/regras";
import { DateInput } from "@/components/ui/DateInput";
import { TimeInput } from "@/components/ui/TimeInput";
import { doCampo, paraCampo } from "./api";

/**
 * Cápsula no topo da carta: a data sugerida ("Postar 29 de dezembro, 19h") e "Mudar dia e hora", que abre
 * ao lado o dia, a hora (calendário e roda de vidro da plataforma) e o "já programei no Instagram".
 */
export function QuandoPostar({ pauta, texto, aberta, programar = false, ocupado, onAbrir, onSalvar, onFechar }: {
  pauta: Pauta; texto: string; aberta: boolean; programar?: boolean; ocupado: boolean;
  onAbrir: () => void; onSalvar: (campos: Record<string, unknown>, aviso: string) => void; onFechar: () => void;
}) {
  const inicial = paraCampo(pauta.publicar_em);
  const [dia, setDia] = useState(inicial.slice(0, 10));
  const [hora, setHora] = useState(inicial.slice(11, 16) || "19:00");
  const [programada, setProgramada] = useState(Boolean(pauta.programada) || programar);
  const salvar = () => {
    const quando = doCampo(dia ? `${dia}T${hora || "19:00"}` : "");
    onSalvar({ publicar_em: quando, programada: programada && Boolean(quando) },
      !quando ? "Pauta sem data" : programada ? "Programada. No horário ela vai pra No ar sozinha." : "Data marcada");
  };
  return (
    <div className={`rt-qc${aberta ? " aberta" : ""}${pauta.programada ? " prog" : ""}`} role="group" aria-label="Quando vai ao ar">
      <span className="rt-qc-data"><CalendarClock size={16} />{texto}</span>
      {!aberta && <button type="button" className="rt-qc-mudar" onClick={onAbrir}>{pauta.publicar_em ? "Mudar dia e hora" : "Marcar o dia"}</button>}
      {aberta && <div className="rt-qc-campos">
        <label><span>Dia</span><DateInput className="rt-quando-campo" aria-label="Dia da postagem" value={dia} onChange={(e) => setDia(e.target.value)} /></label>
        <label><span>Hora</span><TimeInput className="rt-quando-campo" aria-label="Hora da postagem" minuteStep={5} value={hora} onChange={setHora} /></label>
        <button type="button" className={`rt-qc-prog${programada ? " on" : ""}`} aria-pressed={programada} onClick={() => setProgramada((v) => !v)} title="No horário marcado, a pauta vai sozinha pra No ar">
          <i aria-hidden>{programada && <Check size={12} strokeWidth={3} />}</i>Já programei no Instagram
        </button>
        <span className="rt-qc-bts">
          {pauta.publicar_em && <button type="button" className="rt-link" disabled={ocupado} onClick={() => onSalvar({ publicar_em: null, programada: false }, "Data tirada")}>Tirar a data</button>}
          <button type="button" className="rt-qc-x" onClick={onFechar} aria-label="Cancelar"><X size={16} /></button>
          <button type="button" className="rt-b p s" disabled={ocupado || (programada && !dia)} onClick={salvar}><Check size={14} />Salvar</button>
        </span>
      </div>}
    </div>
  );
}
