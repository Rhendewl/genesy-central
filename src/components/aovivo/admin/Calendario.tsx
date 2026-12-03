"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { partesLocais } from "@/lib/aovivo/agenda";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];

/** Calendário de um mês, com dias passados desabilitados. Datas em "AAAA-MM-DD" (Fortaleza). */
export function Calendario({ valor, onChange }: { valor: string; onChange: (data: string) => void }) {
  const hoje = partesLocais(new Date()).data;
  const [ano, setAno] = useState(Number(valor.slice(0, 4)));
  const [mes, setMes] = useState(Number(valor.slice(5, 7)) - 1);
  const [direcao, setDirecao] = useState(0);

  const dias = useMemo(() => {
    const primeiro = new Date(Date.UTC(ano, mes, 1)).getUTCDay();
    const total = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
    const celulas: (string | null)[] = Array.from({ length: primeiro }, () => null);
    for (let d = 1; d <= total; d++) celulas.push(`${ano}-${String(mes + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    return celulas;
  }, [ano, mes]);

  const noMesAtual = ano === Number(hoje.slice(0, 4)) && mes === Number(hoje.slice(5, 7)) - 1;

  function mudarMes(delta: number) {
    setDirecao(delta);
    const m = mes + delta;
    setAno(ano + Math.floor(m / 12));
    setMes(((m % 12) + 12) % 12);
  }

  return (
    <div className="w-[280px] select-none">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold text-[var(--text-title)]">
          {MESES[mes]} <span className="font-normal text-[var(--muted-foreground)]">{ano}</span>
        </span>
        <div className="flex gap-1">
          <button type="button" aria-label="Mês anterior" disabled={noMesAtual} onClick={() => mudarMes(-1)} className="rounded-lg p-1.5 text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)] disabled:opacity-30">
            <ChevronLeft size={16} />
          </button>
          <button type="button" aria-label="Próximo mês" onClick={() => mudarMes(1)} className="rounded-lg p-1.5 text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)]">
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium uppercase text-[var(--muted-foreground)]">
        {SEMANA.map((d, i) => (
          <span key={i} className="py-1">
            {d}
          </span>
        ))}
      </div>
      <div className="relative overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false} custom={direcao}>
          <motion.div
            key={`${ano}-${mes}`}
            custom={direcao}
            initial={{ x: direcao * 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: direcao * -40, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="grid grid-cols-7 gap-1"
          >
            {dias.map((d, i) => {
              if (!d) return <span key={`v${i}`} />;
              const passado = d < hoje;
              const escolhido = d === valor;
              const eHoje = d === hoje;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={passado}
                  onClick={() => onChange(d)}
                  aria-pressed={escolhido}
                  aria-label={d.split("-").reverse().join("/")}
                  className="relative flex h-9 items-center justify-center rounded-xl text-sm tabular-nums transition disabled:opacity-25"
                  style={{
                    background: escolhido ? "var(--text-title)" : "transparent",
                    color: escolhido ? "var(--background)" : "var(--text-title)",
                    fontWeight: escolhido || eHoje ? 600 : 400,
                  }}
                  onMouseEnter={(e) => {
                    if (!escolhido && !passado) e.currentTarget.style.background = "var(--hover)";
                  }}
                  onMouseLeave={(e) => {
                    if (!escolhido) e.currentTarget.style.background = "transparent";
                  }}
                >
                  {Number(d.slice(8, 10))}
                  {eHoje && !escolhido && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[var(--text-title)]" />}
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
