"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { numero, pct } from "./api";

type Ponto = { dia: string; enviadas: number; responderam: number };
const SERIES = [
  { chave: "enviadas", rotulo: "Mensagens enviadas", cor: "var(--wa-serie-enviadas)" },
  { chave: "responderam", rotulo: "Leads que responderam", cor: "var(--wa-serie-responderam)" },
] as const;
const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function Dica({ active, payload, label, semanal }: { active?: boolean; payload?: { dataKey?: string | number; value?: number }[]; label?: string; semanal?: boolean }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl px-3 py-2 text-xs" style={{ background: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", boxShadow: "0 8px 24px var(--shadow-md)" }}>
      <p className="mb-1" style={{ color: "var(--chart-tooltip-label)" }}>{label ? `${semanal ? "Semana de " : ""}${diaCurto(label)}` : ""}</p>
      {SERIES.map((s) => (
        <p key={s.chave} className="flex items-center gap-2" style={{ color: "var(--chart-tooltip-text)" }}>
          <span className="h-2 w-2 rounded-[2px]" style={{ background: s.cor }} aria-hidden="true" />
          <span className="min-w-[150px]" style={{ color: "var(--chart-tooltip-entry)" }}>{s.rotulo}</span>
          <span className="font-semibold tabular-nums">{numero(Number(payload.find((p) => p.dataKey === s.chave)?.value ?? 0))}</span>
        </p>
      ))}
    </div>
  );
}

/** Enviadas e respostas por dia (ou por semana, em períodos longos), no mesmo eixo. */
export function GraficoDiario({ serie, semanal = false, vazioTexto = "Nenhuma mensagem no período." }: { serie: Ponto[]; semanal?: boolean; vazioTexto?: string }) {
  const vazio = serie.every((p) => p.enviadas === 0 && p.responderam === 0);
  return (
    <div className="wa-grafico">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        {SERIES.map((s) => (
          <span key={s.chave} className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: s.cor }} aria-hidden="true" />
            {s.rotulo}
          </span>
        ))}
      </div>
      {vazio ? (
        <p className="grid h-[200px] place-items-center text-center text-xs leading-5 text-[var(--muted-foreground)]">{vazioTexto}<br />O gráfico aparece com o primeiro envio.</p>
      ) : (
        <div role="img" aria-label={`Mensagens enviadas e leads que responderam por ${semanal ? "semana" : "dia"}, de ${diaCurto(serie[0].dia)} a ${diaCurto(serie[serie.length - 1].dia)}`}>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={serie} margin={{ top: 4, right: 4, left: -6, bottom: 0 }} barGap={2} barCategoryGap="28%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="dia" tickFormatter={diaCurto} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} interval={serie.length > 16 ? Math.ceil(serie.length / 8) - 1 : serie.length > 8 ? 1 : 0} />
              <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} allowDecimals={false} width={34} />
              <Tooltip content={<Dica semanal={semanal} />} cursor={{ fill: "var(--hover)" }} />
              {SERIES.map((s) => <Bar key={s.chave} dataKey={s.chave} name={s.rotulo} fill={s.cor} radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/** Do envio à resposta no período: uma cor só, barras proporcionais às enviadas. */
export function Funil({ enviadas, entregues, lidas, responderam, semEntrega }: { enviadas: number; entregues: number; lidas: number; responderam: number; semEntrega: boolean }) {
  const etapas = [
    { rotulo: "Enviadas", valor: enviadas, de: null as number | null },
    { rotulo: "Entregues", valor: entregues, de: enviadas, oculto: semEntrega },
    { rotulo: "Lidas", valor: lidas, de: entregues, oculto: semEntrega },
    { rotulo: "Responderam", valor: responderam, de: enviadas },
  ];
  const topo = Math.max(1, enviadas, responderam);
  return (
    <div className="space-y-3">
      {etapas.map((e, i) => (
        <div key={e.rotulo}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
            <span className="text-[var(--muted-foreground)]">{e.rotulo}</span>
            <span className="tabular-nums text-[var(--text-title)]">
              <span className="font-semibold">{e.oculto ? "–" : numero(e.valor)}</span>
              {/* Quem escreve primeiro também conta como resposta: sem percentual quando passa das enviadas. */}
              {!e.oculto && e.de !== null && e.de > 0 && e.valor <= e.de && <span className="ml-1.5 text-[11px] text-[var(--muted-foreground)]">{pct(e.valor, e.de)}{e.rotulo === "Lidas" ? " das entregues" : " das enviadas"}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, var(--text-title) 7%, transparent)" }}>
            <div className="h-full rounded-full" style={{ width: e.oculto ? 0 : `${Math.max(e.valor > 0 ? 2 : 0, (e.valor / topo) * 100)}%`, background: `color-mix(in srgb, #25d366 ${100 - i * 16}%, transparent)` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
