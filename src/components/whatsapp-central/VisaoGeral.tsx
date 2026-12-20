"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, BellRing, CheckCheck, Eye, MessageCircleReply, Send } from "lucide-react";
import { Botao } from "@/components/lp/admin/ui";
import { AnalyticsPeriodPicker } from "@/components/crm/AnalyticsPeriodPicker";
import { ATALHO_PADRAO, periodoDoAtalho, rotuloDoPeriodo, type Periodo } from "@/lib/whatsapp-central/periodo";
import { GATILHO_ROTULO, type WaModo } from "@/lib/whatsapp-central/types";
import type { AbaId } from "./Central";
import { dataHora, numero, pct, reais, waApi, type VisaoGeralPayload } from "./api";
import { Funil, GraficoDiario } from "./GraficoVisao";
import { Cartao, Etiqueta, VERDE } from "./pecas";

const linha = "flex items-center justify-between gap-3 border-t border-[var(--border)] py-2.5 text-[13px]";

export function VisaoGeral({ abrir, onModo }: { abrir: (aba: AbaId) => void; onModo: (modo: WaModo) => void }) {
  const [dados, setDados] = useState<VisaoGeralPayload | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoDoAtalho(ATALHO_PADRAO, new Date()));

  const carregar = useCallback(async () => {
    try {
      const json = await waApi<VisaoGeralPayload>(`?de=${periodo.de}&ate=${periodo.ate}`);
      setDados(json);
      onModo(json.config.modo);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [onModo, periodo]);

  useEffect(() => {
    void carregar();
    const t = setInterval(() => void carregar(), 30000);
    return () => clearInterval(t);
  }, [carregar]);

  if (!dados) {
    return erro ? (
      <Cartao className="p-8 text-center text-sm text-[var(--muted-foreground)]">
        {erro}
        <p className="mt-2 text-xs">Se as tabelas ainda não existem, rode o SQL da Central do WhatsApp no Supabase.</p>
      </Cartao>
    ) : (
      <div className="lc-card h-56 animate-pulse rounded-2xl" />
    );
  }

  const n = dados.numeros;
  const rotulo = rotuloDoPeriodo(dados.periodo ?? periodo, new Date());
  const simulacao = dados.config.modo === "simulacao";
  const cartoes = [
    { rotulo: "Enviadas", valor: numero(n.enviadas), detalhe: `${numero(n.enviadas_hoje)} hoje`, cor: "#38bdf8", icone: Send },
    { rotulo: "Entregues", valor: simulacao ? "–" : numero(n.entregues), detalhe: simulacao ? "Chega com a API oficial" : `${pct(n.entregues, n.enviadas)} das enviadas`, cor: "#7c6fe8", icone: CheckCheck },
    { rotulo: "Lidas", valor: simulacao ? "–" : numero(n.lidas), detalhe: simulacao ? "Chega com a API oficial" : `${pct(n.lidas, n.entregues)} das entregues`, cor: "#f59e0b", icone: Eye },
    { rotulo: "Responderam", valor: numero(n.responderam), detalhe: n.aguardam_voce ? `${numero(n.aguardam_voce)} aguardam você` : "Nenhuma conversa aguardando", cor: VERDE, icone: MessageCircleReply },
  ];

  return (
    <div className="space-y-5">
      {simulacao && (
        <Cartao cor="#f59e0b" brilho={0.16} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-title)]">A API oficial ainda não está conectada</p>
            <p className="mt-0.5 text-xs leading-5 text-[var(--muted-foreground)]">Tudo funciona em simulação: as mensagens passam pela fila e pelas regras, mas nenhuma chega ao WhatsApp de ninguém.</p>
          </div>
          <Botao tamanho="md" onClick={() => abrir("regras")}>Ver regras de envio</Botao>
        </Cartao>
      )}

      {n.aguardam_voce > 0 && (
        <button type="button" onClick={() => abrir("conversas")} className="group block w-full text-left">
          <Cartao cor="#fbbf24" brilho={0.2} className="flex items-center justify-between gap-3 px-5 py-4">
            <span className="flex min-w-0 items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: "color-mix(in srgb, #fbbf24 18%, transparent)", color: "#fbbf24" }}><BellRing size={16} aria-hidden="true" /></span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[var(--text-title)]">{numero(n.aguardam_voce)} {n.aguardam_voce === 1 ? "conversa aguarda" : "conversas aguardam"} você</span>
                <span className="block text-xs text-[var(--muted-foreground)]">Responda dentro da janela de 24h para não precisar de modelo.</span>
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[var(--text-title)]">Abrir o chat<ArrowRight size={14} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" /></span>
          </Cartao>
        </button>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-medium text-[var(--muted-foreground)]">Números do período: {rotulo}</p>
        <div className="w-full sm:w-[300px]">
          <AnalyticsPeriodPicker rotulo="Período" comHistorico={false} start={periodo.de} end={periodo.ate} onChange={(de, ate) => de && ate && setPeriodo({ de, ate })} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cartoes.map((c, i) => (
          <motion.div key={c.rotulo} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Cartao cor={c.cor} brilho={0.32} className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--muted-foreground)]">{c.rotulo}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${c.cor} 18%, transparent)`, color: c.cor }}>
                  <c.icone size={15} />
                </span>
              </div>
              <p className="mt-2 text-[28px] font-bold leading-none tracking-tight tabular-nums text-[var(--text-title)]">{c.valor}</p>
              <p className="mt-1.5 text-[11px] text-[var(--muted-foreground)]">{c.detalhe}</p>
            </Cartao>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Cartao brilho={0} className="p-5">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--text-title)]">Envios e respostas por {dados.periodo?.passo === 7 ? "semana" : "dia"}</h2>
              <span className="text-[11px] text-[var(--muted-foreground)]">{rotulo}</span>
            </div>
            <GraficoDiario serie={dados.serie ?? []} semanal={dados.periodo?.passo === 7} />
          </Cartao>
        </div>
        <Cartao cor={VERDE} brilho={0.14} className="p-5">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-semibold text-[var(--text-title)]">Do envio à resposta</h2>
            <span className="text-[11px] text-[var(--muted-foreground)]">{rotulo}</span>
          </div>
          <Funil enviadas={n.enviadas} entregues={n.entregues} lidas={n.lidas} responderam={n.responderam} semEntrega={simulacao} />
          {simulacao && <p className="mt-3 text-[11px] leading-4 text-[var(--muted-foreground)]">Entregues e lidas aparecem com o envio real ligado.</p>}
        </Cartao>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Cartao cor={VERDE} className="p-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-title)]">Envio</h2>
            <Etiqueta tom={simulacao ? "ambar" : "verde"}>{simulacao ? "Simulação" : "Conectado"}</Etiqueta>
          </div>
          <div className={linha}><span className="text-[var(--muted-foreground)]">Horário de envio</span><span>{dados.config.hora_inicio}h às {dados.config.hora_fim}h</span></div>
          <div className={linha}><span className="text-[var(--muted-foreground)]">Ritmo máximo</span><span>{numero(dados.config.max_por_minuto)} por minuto</span></div>
          <div className={linha}><span className="text-[var(--muted-foreground)]">Limite por contato</span><span>{dados.config.limite_contato_dia} por dia</span></div>
          <div className={linha}><span className="text-[var(--muted-foreground)]">Pediram para parar no período</span><span>{numero(n.pediram_para_parar)}</span></div>
          <div className={linha}><span className="text-[var(--muted-foreground)]">Falhas no período</span><span style={n.falhas ? { color: "#fcd34d" } : undefined}>{numero(n.falhas)}</span></div>
          {!simulacao && (
            <>
              <div className={linha}><span className="text-[var(--muted-foreground)]">Número</span><span>{dados.config.numero ?? "–"}</span></div>
              <div className={linha}>
                <span className="text-[var(--muted-foreground)]">Custo estimado do período</span>
                <span title={`Marketing ${dados.custo.marketing} · Utilidade ${dados.custo.utilidade} · Atendimento ${dados.custo.servico} mensagens cobradas`}>{dados.custo.incompleto ? "Informe os preços" : reais(dados.custo.total)}</span>
              </div>
            </>
          )}
        </Cartao>

        <Cartao cor="#7c6fe8" className="p-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-title)]">Automações</h2>
            <button type="button" onClick={() => abrir("automacoes")} className="text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--text-title)]">Ver todas</button>
          </div>
          {dados.automacoes.length === 0 && <p className="border-t border-[var(--border)] py-6 text-center text-xs text-[var(--muted-foreground)]">Nenhuma automação criada ainda.</p>}
          {dados.automacoes.slice(0, 5).map((a) => (
            <div key={a.id} className={linha}>
              <div className="min-w-0">
                <p className="truncate text-[var(--text-title)]">{a.nome || "Sem nome"}</p>
                <p className="text-[11px] text-[var(--muted-foreground)]">{GATILHO_ROTULO[a.gatilho_tipo]}</p>
              </div>
              <Etiqueta tom={a.status === "ativa" ? "verde" : a.status === "pausada" ? "ambar" : "neutro"}>{a.status === "ativa" ? "Ativa" : a.status === "pausada" ? "Pausada" : "Rascunho"}</Etiqueta>
            </div>
          ))}
        </Cartao>

        <Cartao cor="#38bdf8" className="p-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-title)]">Fila agora</h2>
            <Etiqueta>{numero(dados.fila.na_fila)} na fila</Etiqueta>
          </div>
          {dados.fila.aguardando_aprovacao > 0 && (
            <div className={linha}>
              <span className="text-[var(--muted-foreground)]">Esperando aprovação de modelo</span>
              <button type="button" onClick={() => abrir("modelos")} className="font-semibold" style={{ color: "#fcd34d" }}>{numero(dados.fila.aguardando_aprovacao)}</button>
            </div>
          )}
          {dados.fila.proximas.length === 0 && <p className="border-t border-[var(--border)] py-6 text-center text-xs text-[var(--muted-foreground)]">Nada para sair agora.</p>}
          {dados.fila.proximas.map((m) => {
            const contato = Array.isArray(m.wa_contatos) ? m.wa_contatos[0] : m.wa_contatos;
            return (
              <div key={m.id} className={linha}>
                <div className="min-w-0">
                  <p className="truncate text-[var(--text-title)]">{contato?.nome || "Contato"}</p>
                  <p className="truncate text-[11px] text-[var(--muted-foreground)]">{m.origem === "disparo" ? "Disparo" : m.origem === "automacao" ? "Automação" : "Manual"} · {m.corpo || "Arquivo"}</p>
                </div>
                <span className="shrink-0 text-[11px] text-[var(--muted-foreground)]">{dataHora(m.agendada_para)}</span>
              </div>
            );
          })}
        </Cartao>
      </div>
    </div>
  );
}
