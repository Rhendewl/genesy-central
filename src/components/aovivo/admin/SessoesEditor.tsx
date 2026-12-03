"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CalendarPlus, ChevronDown, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { partesLocais } from "@/lib/aovivo/agenda";
import { aoVivoApi, duracaoTexto, situacaoSessao, type SessaoNumeros } from "./api";
import { Bloco } from "./ui";

const campo = "lc-form-control h-10 rounded-xl px-3 text-sm";

function fimMs(data: string, inicio: string, fim: string): number | null {
  const a = Date.parse(`${data}T${inicio}:00-03:00`);
  let b = Date.parse(`${data}T${fim}:00-03:00`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (b <= a) b += 24 * 60 * 60 * 1000;
  return b - a;
}

function Linha({ eventoId, sessao, onMudou }: { eventoId: string; sessao: SessaoNumeros; onMudou: () => void }) {
  const ini = partesLocais(sessao.inicio);
  const fim = partesLocais(sessao.fim);
  const [data, setData] = useState(ini.data);
  const [inicio, setInicio] = useState(ini.hora);
  const [termino, setTermino] = useState(fim.hora);
  const primeira = useRef(true);
  const sit = situacaoSessao(sessao.inicio, sessao.fim);
  const passada = sit.rotulo === "Encerrada";

  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    if (!data || !inicio || !termino) return;
    const id = window.setTimeout(async () => {
      try {
        await aoVivoApi(`/${eventoId}/sessoes/${sessao.id}`, "PATCH", { data, inicio, fim: termino });
        onMudou();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Não foi possível salvar o horário");
      }
    }, 700);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, inicio, termino]);

  async function excluir() {
    try {
      await aoVivoApi(`/${eventoId}/sessoes/${sessao.id}`, "DELETE");
      onMudou();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir");
    }
  }

  const dur = fimMs(data, inicio, termino);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[var(--border)] p-2.5 sm:flex-nowrap"
      style={{ opacity: passada ? 0.6 : 1 }}
    >
      <input type="date" aria-label="Data" className={`${campo} w-[150px]`} value={data} disabled={passada} onChange={(e) => setData(e.target.value)} />
      <input type="time" aria-label="Começa às" className={`${campo} w-[104px]`} value={inicio} disabled={passada} onChange={(e) => setInicio(e.target.value)} />
      <ArrowRight size={14} className="shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
      <input type="time" aria-label="Termina às" className={`${campo} w-[104px]`} value={termino} disabled={passada} onChange={(e) => setTermino(e.target.value)} />
      <span className="min-w-[52px] text-xs text-[var(--muted-foreground)]">{dur ? duracaoTexto(dur) : ""}</span>
      <span className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: sit.cor }}>
        <span className={`h-1.5 w-1.5 rounded-full ${sit.rotulo === "No ar" ? "animate-pulse" : ""}`} style={{ background: sit.cor }} />
        {sit.rotulo}
      </span>
      <span className="inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)]" title="Inscritos">
        <Users size={13} /> {sessao.inscritos}
      </span>
      <button
        type="button"
        aria-label="Excluir transmissão"
        title={sessao.inscritos ? "Já tem inscritos: mude o horário em vez de excluir" : "Excluir"}
        disabled={sessao.inscritos > 0}
        onClick={() => void excluir()}
        className="rounded-lg p-2 text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-red-400 disabled:opacity-30"
      >
        <Trash2 size={15} />
      </button>
    </motion.div>
  );
}

export function SessoesEditor({ eventoId, sessoes, duracaoSeg, onMudou }: { eventoId: string; sessoes: SessaoNumeros[]; duracaoSeg: number; onMudou: () => void }) {
  const [verPassadas, setVerPassadas] = useState(false);
  const [criando, setCriando] = useState(false);
  const agora = Date.now();
  const futuras = sessoes.filter((s) => Date.parse(s.fim) > agora);
  const passadas = sessoes.filter((s) => Date.parse(s.fim) <= agora).reverse();

  async function adicionar() {
    setCriando(true);
    try {
      // Sugestão: um dia depois da última (ou amanhã), no mesmo horário, com a duração do vídeo.
      const base = futuras.at(-1) ? new Date(Date.parse(futuras.at(-1)!.inicio) + 24 * 3600_000) : new Date(agora + 24 * 3600_000);
      const p = partesLocais(base);
      const hora = futuras.at(-1) ? p.hora : "20:00";
      const minutos = Math.max(30, Math.ceil((duracaoSeg || 3600) / 300) * 5);
      const [h, m] = hora.split(":").map(Number);
      const total = h * 60 + m + minutos;
      const fim = `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
      await aoVivoApi(`/${eventoId}/sessoes`, "POST", { data: p.data, inicio: hora, fim });
      onMudou();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível adicionar");
    } finally {
      setCriando(false);
    }
  }

  return (
    <Bloco
      titulo="Quando vai ao ar"
      descricao="Dia, hora de início e de término. Quem se inscreve entra sempre na próxima transmissão."
      acao={
        <button type="button" onClick={() => void adicionar()} disabled={criando} className="lc-btn inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-xs">
          <CalendarPlus size={14} /> Adicionar
        </button>
      }
    >
      <div className="space-y-2">
        <AnimatePresence initial={false}>
          {futuras.map((s) => (
            <Linha key={s.id} eventoId={eventoId} sessao={s} onMudou={onMudou} />
          ))}
        </AnimatePresence>
        {futuras.length === 0 && (
          <button
            type="button"
            onClick={() => void adicionar()}
            className="flex w-full flex-col items-center gap-1 rounded-xl border border-dashed border-[var(--border)] py-6 text-sm text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)]"
          >
            <CalendarPlus size={18} />
            Nenhuma transmissão marcada. Clique para adicionar.
          </button>
        )}
        {passadas.length > 0 && (
          <div className="pt-2">
            <button type="button" onClick={() => setVerPassadas((v) => !v)} className="inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)] hover:text-[var(--text-title)]">
              <ChevronDown size={14} className={`transition ${verPassadas ? "rotate-180" : ""}`} />
              Já aconteceram ({passadas.length})
            </button>
            {verPassadas && (
              <div className="mt-2 space-y-2">
                {passadas.map((s) => (
                  <Linha key={s.id} eventoId={eventoId} sessao={s} onMudou={onMudou} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Bloco>
  );
}
