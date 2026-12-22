"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Clock } from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// TimeInput
//
// Horário no lugar do <input type="time"> nativo: abre duas roletas verticais
// (horas e minutos), como o relógio do iPhone. Rolar, arrastar ou tocar num
// número escolhe; o valor sai como "HH:MM".
// ─────────────────────────────────────────────────────────────────────────────

const ALTURA = 40;
const VISIVEIS = 5;
const dois = (n: number) => String(n).padStart(2, "0");

function Roleta({ valores, valor, onEscolher, rotulo }: { valores: number[]; valor: number; onEscolher: (v: number) => void; rotulo: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const indice = Math.max(0, valores.indexOf(valor));

  // Abre já centralizado no valor atual; se o valor mudar por fora ("Agora"), gira até ele.
  const primeira = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (primeira.current) { el.scrollTop = indice * ALTURA; primeira.current = false; return; }
    if (Math.round(el.scrollTop / ALTURA) !== indice) el.scrollTo({ top: indice * ALTURA, behavior: "smooth" });
  }, [indice]);

  const aoRolar = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.min(valores.length - 1, Math.max(0, Math.round(el.scrollTop / ALTURA)));
      if (valores[i] !== valor) onEscolher(valores[i]);
    }, 90);
  };

  const irPara = (i: number) => ref.current?.scrollTo({ top: i * ALTURA, behavior: "smooth" });

  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={rotulo}
      tabIndex={0}
      className="app-time-wheel"
      onScroll={aoRolar}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); irPara(Math.min(valores.length - 1, indice + 1)); }
        if (e.key === "ArrowUp") { e.preventDefault(); irPara(Math.max(0, indice - 1)); }
      }}
    >
      <div style={{ height: ALTURA * Math.floor(VISIVEIS / 2) }} aria-hidden />
      {valores.map((v, i) => (
        <button key={v} type="button" role="option" aria-selected={v === valor} tabIndex={-1} className="app-time-item" onClick={() => irPara(i)}>
          {dois(v)}
        </button>
      ))}
      <div style={{ height: ALTURA * Math.floor(VISIVEIS / 2) }} aria-hidden />
    </div>
  );
}

export function TimeWheel({ value, onChange, minuteStep = 1 }: { value: string; onChange: (value: string) => void; minuteStep?: number }) {
  const [h, m] = /^\d{2}:\d{2}$/.test(value) ? value.split(":").map(Number) : [9, 0];
  const horas = Array.from({ length: 24 }, (_, i) => i);
  const minutos = Array.from({ length: Math.ceil(60 / minuteStep) }, (_, i) => i * minuteStep);
  const minuto = minutos.includes(m) ? m : minutos.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a), 0);
  return (
    <div className="app-time-wheels">
      <div className="app-time-band" aria-hidden />
      <Roleta rotulo="Horas" valores={horas} valor={h} onEscolher={(v) => onChange(`${dois(v)}:${dois(minuto)}`)} />
      <span className="app-time-sep" aria-hidden>:</span>
      <Roleta rotulo="Minutos" valores={minutos} valor={minuto} onEscolher={(v) => onChange(`${dois(h)}:${dois(v)}`)} />
    </div>
  );
}

export function TimeInput({
  value, onChange, placeholder = "Horário", className, disabled, required, minuteStep = 1, popupZIndex, "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  minuteStep?: number;
  popupZIndex?: number;
  "aria-label"?: string;
}) {
  const id = useId();
  const [aberto, setAberto] = useState(false);
  const valido = /^\d{2}:\d{2}$/.test(value);
  const agora = useCallback(() => {
    const d = new Date();
    const m = Math.min(59, Math.round(d.getMinutes() / minuteStep) * minuteStep);
    onChange(`${dois(d.getHours())}:${dois(m)}`);
  }, [minuteStep, onChange]);

  return (
    <Popover.Root open={aberto} onOpenChange={(o) => { setAberto(o); if (o && !valido) onChange("09:00"); }}>
      <input tabIndex={-1} aria-hidden className="app-date-native" required={required} value={value} onChange={() => undefined} onInvalid={(e) => { e.preventDefault(); setAberto(true); }} />
      <Popover.Trigger id={id} disabled={disabled} aria-label={ariaLabel ?? placeholder} className={`app-date-trigger ${className ?? "lc-form-control"}`}>
        <Clock size={16} aria-hidden="true" />
        <span className={valido ? "tabular-nums" : "opacity-60"}>{valido ? value : placeholder}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} className="app-date-positioner" style={popupZIndex === undefined ? undefined : { zIndex: popupZIndex }}>
          <Popover.Popup className="app-date-popup app-time-popup" aria-label="Escolher horário" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <TimeWheel value={valido ? value : "09:00"} onChange={onChange} minuteStep={minuteStep} />
            <div className="app-date-footer app-time-footer">
              <button type="button" onClick={agora}>Agora</button>
              <button type="button" className="app-time-ok" onClick={() => setAberto(false)}>OK</button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
