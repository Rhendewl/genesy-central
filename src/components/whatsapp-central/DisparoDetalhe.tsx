"use client";

// O que aconteceu num disparo: quem recebeu, quem não recebeu, por quê e o que
// dá para fazer com cada grupo.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, CalendarClock, CircleAlert, CircleCheck, CircleSlash, FlaskConical, Gauge, MessageSquare, PhoneOff, RotateCw, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { inputClass } from "@/components/membros/admin/shared";
import type { FalhaExplicada, FalhaTipo } from "@/lib/whatsapp-central/rules";
import type { WaDisparo, WaFunil } from "@/lib/whatsapp-central/types";
import { dataHora, numero, pct, telefone, waApi, type Opcoes } from "./api";

interface Falha { id: string; status: string; motivo: string | null; contato_id: string | null; nome: string; phone: string; lead_id: string | null; falha: FalhaExplicada }
interface Detalhe { disparo: WaDisparo; funil: WaFunil; falhas: Falha[]; proxima_saida: string | null }

const VISUAL: Record<FalhaTipo, { icone: LucideIcon; cor: string }> = {
  sem_whatsapp: { icone: PhoneOff, cor: "#f87171" },
  limite_marketing: { icone: Gauge, cor: "#fbbf24" },
  experimento_meta: { icone: FlaskConical, cor: "#a78bfa" },
  pulada: { icone: CircleSlash, cor: "#94a3b8" },
  outra: { icone: CircleAlert, cor: "#fb923c" },
};

export function DisparoDetalhe({ id, opcoes, onMudou }: { id: string; opcoes: Opcoes | null; onMudou: () => void }) {
  const [dados, setDados] = useState<Detalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aberto, setAberto] = useState<FalhaTipo | null>(null);
  const [etapaId, setEtapaId] = useState("");

  const carregar = useCallback(async () => {
    try {
      setDados(await waApi<Detalhe>(`/disparos/${id}`));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [id]);
  useEffect(() => {
    void carregar();
    const t = setInterval(() => void carregar(), 20000);
    return () => clearInterval(t);
  }, [carregar]);

  const grupos = useMemo(() => {
    const m = new Map<FalhaTipo, Falha[]>();
    for (const f of dados?.falhas ?? []) m.set(f.falha.tipo, [...(m.get(f.falha.tipo) ?? []), f]);
    return Array.from(m.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [dados]);
  const destinos = useMemo(() => {
    const ids = dados?.disparo.filtros.pipeline_ids ?? [];
    return (opcoes?.pipelines ?? []).filter((p) => !ids.length || ids.includes(p.id)).map((p) => ({ ...p, etapas: p.etapas.filter((e) => !e.final) })).filter((p) => p.etapas.length);
  }, [opcoes, dados]);

  async function executar(chave: string, acao: () => Promise<string>) {
    setOcupado(chave);
    try {
      toast.success(await acao());
      await carregar();
      onMudou();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    } finally {
      setOcupado(null);
    }
  }
  const reenviar = (tipo: FalhaTipo, quando: "agora" | "amanha") => executar(`${tipo}:${quando}`, async () => {
    const r = await waApi<{ reenviadas: number; a_partir_de: string }>(`/disparos/${id}`, "PATCH", { acao: "reenviar", tipo, quando });
    return `${numero(r.reenviadas)} ${r.reenviadas === 1 ? "mensagem volta" : "mensagens voltam"} para a fila, a partir de ${dataHora(r.a_partir_de)}`;
  });
  const mover = () => executar("mover", async () => {
    const r = await waApi<{ movidos: number; ja_estavam: number; fora_da_etapa: number }>(`/disparos/${id}`, "PATCH", { acao: "mover_recebidos", stage_id: etapaId });
    const resto = [r.ja_estavam ? `${numero(r.ja_estavam)} já estavam lá` : "", r.fora_da_etapa ? `${numero(r.fora_da_etapa)} já tinham saído da etapa do disparo` : ""].filter(Boolean).join(", ");
    return `${numero(r.movidos)} ${r.movidos === 1 ? "lead movido" : "leads movidos"}${resto ? ` (${resto})` : ""}`;
  });

  if (!dados) return <div className="mt-4 border-t border-[var(--border)] pt-4 text-xs text-[var(--muted-foreground)]">{erro ?? "Carregando o que aconteceu…"}</div>;
  const f = dados.funil;
  const esperando = f.na_fila + f.aguardando_aprovacao;
  const partes = [
    { rotulo: "Lidas", n: f.lidas, cor: "#22c55e" },
    { rotulo: "Entregues", n: f.entregues - f.lidas, cor: "#3b82f6" },
    { rotulo: "Enviadas, sem confirmação", n: f.enviadas - f.entregues, cor: "#64748b" },
    { rotulo: "Na fila", n: esperando, cor: "#eab308" },
    { rotulo: "Não chegaram", n: f.falhas + f.puladas, cor: "#ef4444" },
  ].filter((p) => p.n > 0);

  return (
    <div className="mt-4 space-y-4 border-t border-[var(--border)] pt-4">
      {/* Para onde foi cada mensagem */}
      <div>
        <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={partes.map((p) => `${p.rotulo}: ${p.n}`).join(", ")}>
          {partes.map((p) => <span key={p.rotulo} title={`${p.rotulo}: ${numero(p.n)}`} style={{ flexGrow: p.n, background: p.cor }} />)}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {partes.map((p) => (
            <span key={p.rotulo} className="inline-flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
              <span className="h-2 w-2 rounded-full" style={{ background: p.cor }} /> {p.rotulo} <strong className="tabular-nums text-[var(--text-title)]">{numero(p.n)}</strong> · {pct(p.n, f.total)}
            </span>
          ))}
        </div>
        {esperando > 0 && dados.proxima_saida && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]"><CalendarClock size={13} /> {numero(esperando)} na fila. A próxima sai em {dataHora(dados.proxima_saida)}.</p>
        )}
      </div>

      {/* Quem recebeu */}
      {f.enviadas > 0 && (
        <div className="rounded-2xl p-3.5" style={{ boxShadow: "inset 2px 0 0 #22c55e, inset 0 0 0 1px var(--border)" }}>
          <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-title)]"><CircleCheck size={14} style={{ color: "#22c55e" }} /> {numero(f.enviadas)} {f.enviadas === 1 ? "lead foi abordado" : "leads foram abordados"}</p>
          <p className="mt-0.5 text-[11px] leading-4 text-[var(--muted-foreground)]">{numero(f.respondidas)} já {f.respondidas === 1 ? "respondeu" : "responderam"}. Dá para avançar todos de etapa de uma vez.</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <select aria-label="Etapa de destino" value={etapaId} onChange={(e) => setEtapaId(e.target.value)} className={`${inputClass} !h-8 w-full sm:w-64`}>
              <option value="">Mover para a etapa…</option>
              {destinos.map((p) => (
                <optgroup key={p.id} label={p.nome}>{p.etapas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</optgroup>
              ))}
            </select>
            <Botao icone={<ArrowRightLeft size={13} />} disabled={!etapaId || Boolean(ocupado)} carregando={ocupado === "mover"} onClick={() => void mover()}>Mover quem recebeu</Botao>
          </div>
        </div>
      )}

      {/* Quem não recebeu, por causa */}
      {grupos.length === 0 ? (
        f.total > 0 && esperando === 0 && <p className="text-xs text-[var(--muted-foreground)]">Nenhuma falha: todas as mensagens saíram.</p>
      ) : (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Não chegaram: {numero(dados.falhas.length)}</p>
          {grupos.map(([tipo, lista]) => {
            const e = lista[0].falha;
            const v = VISUAL[tipo];
            const Icone = v.icone;
            const expandido = aberto === tipo;
            return (
              <div key={tipo} className="rounded-2xl p-3.5" style={{ boxShadow: `inset 2px 0 0 ${v.cor}, inset 0 0 0 1px var(--border)` }}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-title)]"><Icone size={14} style={{ color: v.cor }} /> {e.titulo} <span className="rounded-full px-2 py-0.5 text-[11px] tabular-nums" style={{ background: `color-mix(in srgb, ${v.cor} 18%, transparent)` }}>{numero(lista.length)}</span></p>
                    <p className="mt-1 text-xs leading-5 text-[var(--muted-foreground)]">{e.explicacao}</p>
                    <p className="mt-1 text-xs leading-5 text-[var(--text-title)]"><strong>O que fazer:</strong> {e.o_que_fazer}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {e.reenviar !== "nao" && (
                      <>
                        <Botao icone={<CalendarClock size={13} />} disabled={Boolean(ocupado)} carregando={ocupado === `${tipo}:amanha`} onClick={() => void reenviar(tipo, "amanha")}>Tentar amanhã às 9h</Botao>
                        {e.reenviar === "agora" && <Botao icone={<RotateCw size={13} />} disabled={Boolean(ocupado)} carregando={ocupado === `${tipo}:agora`} onClick={() => void reenviar(tipo, "agora")}>Tentar agora</Botao>}
                      </>
                    )}
                    <Botao variante="fantasma" onClick={() => setAberto(expandido ? null : tipo)}>{expandido ? "Ocultar leads" : "Ver leads"}</Botao>
                  </div>
                </div>
                {expandido && (
                  <ul className="mt-3 max-h-64 divide-y divide-[var(--border)] overflow-y-auto border-t border-[var(--border)]">
                    {lista.map((l) => (
                      <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                        <span className="min-w-0">
                          <span className="font-semibold text-[var(--text-title)]">{l.nome || "Sem nome"}</span>
                          <span className="ml-2 tabular-nums text-[var(--muted-foreground)]">{telefone(l.phone)}</span>
                          {tipo === "outra" || tipo === "pulada" ? <span className="block text-[11px] text-[var(--muted-foreground)]">{l.motivo}</span> : null}
                        </span>
                        <span className="flex gap-1.5">
                          {l.contato_id && <Botao variante="fantasma" href={`/whatsapp?aba=conversas&contato=${l.contato_id}`} icone={<MessageSquare size={12} />}>Conversa</Botao>}
                          {l.lead_id && <Botao variante="fantasma" href={`/crm?lead=${l.lead_id}`}>Lead no CRM</Botao>}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
