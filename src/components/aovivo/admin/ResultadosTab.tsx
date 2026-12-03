"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { MonitorPlay } from "lucide-react";
import { formatarTempo, rotuloSessao } from "@/lib/aovivo/agenda";
import { dinheiro, situacaoSessao, type EventoCompleto } from "./api";
import { Bloco } from "./ui";

function pct(parte: number, todo: number) {
  return todo ? `${Math.round((parte / todo) * 100)}%` : "—";
}

export function ResultadosTab({ dados }: { dados: EventoCompleto }) {
  const r = dados.resultados;
  const duracao = Math.max(1, dados.evento.video_duracao_seg);
  const funil = [
    { rotulo: "Inscritos", valor: r.inscritos, base: r.inscritos },
    { rotulo: "Assistiram", valor: r.entraram, base: r.inscritos },
    ...(r.ate_oferta !== null ? [{ rotulo: "Chegaram à oferta", valor: r.ate_oferta, base: r.inscritos }] : []),
    { rotulo: "Clicaram na oferta", valor: r.clicaram, base: r.inscritos },
    { rotulo: "Compraram", valor: r.compraram, base: r.inscritos },
  ];
  const agora = Date.now();
  const sessoes = [...dados.sessoes].sort((a, b) => b.inicio.localeCompare(a.inicio));

  return (
    <div className="space-y-6">
      {dados.evento.demonstracao && (
        <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-2.5 text-xs text-[var(--muted-foreground)]">
          Evento de demonstração: estes números são só das pessoas que entraram de verdade. A audiência simulada não é gravada e não aparece aqui.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { rotulo: "Inscritos", valor: String(r.inscritos), sub: "" },
          { rotulo: "Assistiram", valor: String(r.entraram), sub: pct(r.entraram, r.inscritos) },
          { rotulo: "Até a oferta", valor: r.ate_oferta === null ? "—" : String(r.ate_oferta), sub: r.ate_oferta === null ? "sem oferta no roteiro" : pct(r.ate_oferta, r.entraram) + " de quem assistiu" },
          { rotulo: "Cliques na oferta", valor: String(r.clicaram), sub: pct(r.clicaram, r.entraram) + " de quem assistiu" },
          { rotulo: "Vendas", valor: String(r.compraram), sub: pct(r.compraram, r.entraram) + " de quem assistiu" },
          { rotulo: "Receita", valor: r.receita ? dinheiro(r.receita) : "—", sub: "pelo webhook do checkout" },
        ].map((k, i) => (
          <motion.div key={k.rotulo} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="lc-card rounded-2xl p-4">
            <p className="text-xs text-[var(--muted-foreground)]">{k.rotulo}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-[var(--text-title)]">{k.valor}</p>
            {k.sub && <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{k.sub}</p>}
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Bloco titulo="Até onde as pessoas assistem" descricao="Parte de quem entrou que ainda estava na sala em cada ponto do vídeo.">
          {r.entraram === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--muted-foreground)]">Aparece depois da primeira transmissão com público.</p>
          ) : (
            <div>
              <div className="relative flex h-44 items-end gap-[3px]">
                {r.retencao.map((p, i) => (
                  <motion.div
                    key={p.seg}
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(2, p.pct)}%` }}
                    transition={{ delay: i * 0.015, duration: 0.4 }}
                    title={`${formatarTempo(p.seg)} · ${p.pct}%`}
                    className="flex-1 rounded-t-[3px]"
                    style={{ background: r.oferta_seg !== null && p.seg >= r.oferta_seg ? "#fb923c" : "var(--text-title)", opacity: 0.75 }}
                  />
                ))}
                {r.oferta_seg !== null && (
                  <div className="pointer-events-none absolute inset-y-0 border-l border-dashed border-orange-400" style={{ left: `${(r.oferta_seg / duracao) * 100}%` }}>
                    <span className="absolute -top-1 left-1 whitespace-nowrap text-[10px] text-orange-300">oferta {formatarTempo(r.oferta_seg)}</span>
                  </div>
                )}
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-[var(--muted-foreground)]">
                <span>00:00</span>
                <span>{formatarTempo(duracao)}</span>
              </div>
            </div>
          )}
        </Bloco>

        <Bloco titulo="Funil">
          <div className="space-y-3">
            {funil.map((f, i) => {
              const largura = f.base ? (f.valor / f.base) * 100 : 0;
              return (
                <div key={f.rotulo}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-[var(--muted-foreground)]">{f.rotulo}</span>
                    <span className="font-semibold tabular-nums text-[var(--text-title)]">
                      {f.valor} <span className="font-normal text-[var(--muted-foreground)]">{i > 0 ? pct(f.valor, f.base) : ""}</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--hover)]">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${largura}%` }} transition={{ delay: i * 0.06, duration: 0.5 }} className="h-full rounded-full bg-[var(--text-title)]" style={{ opacity: 0.8 - i * 0.1 }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Bloco>
      </div>

      <Bloco titulo="Transmissões">
        {sessoes.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--muted-foreground)]">Nenhuma transmissão marcada.</p>
        ) : (
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--muted-foreground)]">
                  <th className="px-2 pb-2 font-medium">Quando</th>
                  <th className="px-2 pb-2 font-medium">Situação</th>
                  <th className="px-2 pb-2 text-right font-medium">Inscritos</th>
                  <th className="px-2 pb-2 text-right font-medium">Assistiram</th>
                  <th className="px-2 pb-2 text-right font-medium">Cliques</th>
                  <th className="px-2 pb-2 text-right font-medium">Vendas</th>
                  <th className="px-2 pb-2" />
                </tr>
              </thead>
              <tbody>
                {sessoes.map((s) => {
                  const sit = situacaoSessao(s.inicio, s.fim, agora);
                  return (
                    <tr key={s.id} className="border-t border-[var(--border)]">
                      <td className="px-2 py-3 font-medium text-[var(--text-title)]">{rotuloSessao(s.inicio, agora)}</td>
                      <td className="px-2 py-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: sit.cor }}>
                          <span className={`h-1.5 w-1.5 rounded-full ${sit.rotulo === "No ar" ? "animate-pulse" : ""}`} style={{ background: sit.cor }} />
                          {sit.rotulo === "No ar" ? `No ar · ${s.presentes} na sala` : sit.rotulo}
                        </span>
                      </td>
                      <td className="px-2 py-3 text-right tabular-nums">{s.inscritos}</td>
                      <td className="px-2 py-3 text-right tabular-nums">{s.entraram}</td>
                      <td className="px-2 py-3 text-right tabular-nums">{s.clicaram}</td>
                      <td className="px-2 py-3 text-right tabular-nums">{s.compraram}</td>
                      <td className="px-2 py-3 text-right">
                        <Link href={`/ao-vivo/sessao/${s.id}`} className="lc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs">
                          <MonitorPlay size={13} /> {sit.rotulo === "Encerrada" ? "Chat e perguntas" : "Sala de controle"}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Bloco>
    </div>
  );
}
