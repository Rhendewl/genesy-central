"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { numero, reais, waApi } from "./api";
import { Cartao } from "./pecas";

interface CustoPayload {
  serie: { dia: string; marketing: number; utilidade: number; servico: number }[];
  quantidade: { marketing: number; utilidade: number; servico: number };
  precos: { marketing: number | null; utilidade: number | null; servico: number | null };
  sem_preco: boolean;
  total_30_dias: number;
  mes_ate_agora: number;
  projecao_do_mes: number;
  modo: string;
}
const SERIES = [
  { chave: "marketing", rotulo: "Marketing", cor: "var(--wa-custo-marketing)" },
  { chave: "utilidade", rotulo: "Utilidade", cor: "var(--wa-custo-utilidade)" },
  { chave: "servico", rotulo: "Atendimento", cor: "var(--wa-custo-servico)" },
] as const;
const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function Dica({ active, payload, label }: { active?: boolean; payload?: { dataKey?: string | number; value?: number }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  const valor = (chave: string) => Number(payload.find((p) => p.dataKey === chave)?.value ?? 0);
  return (
    <div className="rounded-xl px-3 py-2 text-xs" style={{ background: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", boxShadow: "0 8px 24px var(--shadow-md)" }}>
      <p className="mb-1" style={{ color: "var(--chart-tooltip-label)" }}>{label ? diaCurto(label) : ""}</p>
      {SERIES.map((s) => (
        <p key={s.chave} className="flex items-center gap-2" style={{ color: "var(--chart-tooltip-text)" }}>
          <span className="h-2 w-2 rounded-[2px]" style={{ background: s.cor }} aria-hidden="true" />
          <span className="min-w-[90px]" style={{ color: "var(--chart-tooltip-entry)" }}>{s.rotulo}</span>
          <span className="font-semibold tabular-nums">{reais(valor(s.chave))}</span>
        </p>
      ))}
      <p className="mt-1 border-t pt-1 font-semibold tabular-nums" style={{ borderColor: "var(--chart-tooltip-border)", color: "var(--chart-tooltip-text)" }}>Total {reais(SERIES.reduce((t, s) => t + valor(s.chave), 0))}</p>
    </div>
  );
}

/** Gasto estimado da operação. `versao` muda quando as regras são salvas, para recalcular com os preços novos. */
export function CustoDaOperacao({ versao }: { versao: number }) {
  const [dados, setDados] = useState<CustoPayload | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    waApi<CustoPayload>("/custo").then((d) => { setDados(d); setErro(null); }).catch((e) => setErro(e instanceof Error ? e.message : "Erro ao carregar"));
  }, [versao]);

  if (erro) return <Cartao brilho={0} className="p-5 text-sm text-[var(--muted-foreground)]">{erro}</Cartao>;
  if (!dados) return <div className="lc-card h-64 animate-pulse rounded-2xl" />;

  const semPrecos = dados.precos.marketing == null && dados.precos.utilidade == null && dados.precos.servico == null;
  const semGasto = dados.total_30_dias === 0;
  const numeros = [
    { rotulo: "Este mês até agora", valor: reais(dados.mes_ate_agora), detalhe: "Mensagens cobradas já entregues" },
    { rotulo: "Projeção do mês", valor: reais(dados.projecao_do_mes), detalhe: "Se o ritmo do mês continuar" },
    { rotulo: "Últimos 30 dias", valor: reais(dados.total_30_dias), detalhe: `${numero(dados.quantidade.marketing + dados.quantidade.utilidade + dados.quantidade.servico)} mensagens cobradas` },
  ];

  return (
    <Cartao cor="#3b82f6" brilho={0.12} className="space-y-4 p-5">
      <div>
        <h2 className="text-sm font-semibold text-[var(--text-title)]">Gasto estimado da operação</h2>
        <p className="mt-1 text-[11px] leading-4 text-[var(--muted-foreground)]">Mensagens entregues que a Meta marcou como cobradas, vezes os preços acima. É uma estimativa: o valor oficial é o da fatura da Meta. Não inclui o custo da IA.</p>
      </div>
      {semPrecos ? (
        <p className="rounded-xl px-3 py-6 text-center text-xs leading-5 text-[var(--muted-foreground)]" style={{ boxShadow: "inset 0 0 0 1px var(--border)" }}>Preencha os preços por mensagem e salve as regras para ver o gasto.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {numeros.map((n) => (
              <div key={n.rotulo} className="rounded-2xl px-4 py-3" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)", boxShadow: "inset 0 0 0 1px var(--border)" }}>
                <p className="text-[11px] font-medium text-[var(--muted-foreground)]">{n.rotulo}</p>
                <p className="mt-1 text-2xl font-bold leading-none tracking-tight tabular-nums text-[var(--text-title)]">{n.valor}</p>
                <p className="mt-1.5 text-[11px] text-[var(--muted-foreground)]">{n.detalhe}</p>
              </div>
            ))}
          </div>
          {dados.sem_preco && <p className="text-[11px]" style={{ color: "#fcd34d" }}>Há mensagens cobradas numa categoria sem preço informado: o total está abaixo do real.</p>}
          <div className="wa-grafico">
            <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              {SERIES.map((s) => (
                <span key={s.chave} className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
                  <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: s.cor }} aria-hidden="true" />
                  {s.rotulo}
                  <span className="tabular-nums text-[var(--text-title)]">{numero(dados.quantidade[s.chave])}</span>
                </span>
              ))}
            </div>
            {semGasto ? (
              <p className="grid h-[200px] place-items-center text-center text-xs leading-5 text-[var(--muted-foreground)]">
                {dados.modo === "simulacao" ? "Em simulação nada é cobrado. O gráfico aparece com o envio real ligado." : "Nenhuma mensagem cobrada nos últimos 30 dias. O gráfico aparece quando a Meta confirmar a primeira entrega cobrada."}
              </p>
            ) : (
              <div role="img" aria-label={`Gasto estimado por dia e por categoria, de ${diaCurto(dados.serie[0].dia)} a ${diaCurto(dados.serie[dados.serie.length - 1].dia)}`}>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={dados.serie} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="dia" tickFormatter={diaCurto} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} interval={3} />
                    <YAxis tickFormatter={(v: number) => `R$ ${Number(v).toLocaleString("pt-BR")}`} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} width={54} />
                    <Tooltip content={<Dica />} cursor={{ fill: "var(--hover)" }} />
                    {SERIES.map((s, i) => <Bar key={s.chave} dataKey={s.chave} name={s.rotulo} stackId="custo" fill={s.cor} stroke="var(--background)" strokeWidth={1} radius={i === SERIES.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={18} isAnimationActive={false} />)}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}
    </Cartao>
  );
}
