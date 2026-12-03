"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarPlus, ChevronDown, Clock, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { partesLocais, rotuloSessao } from "@/lib/aovivo/agenda";
import { aoVivoApi, duracaoTexto, situacaoSessao, type SessaoNumeros } from "./api";
import { Roda } from "./Roda";
import { Bloco } from "./ui";

const HORAS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTOS = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));
const DURACOES = Array.from({ length: 17 }, (_, i) => 10 + i * 5); // 10 min a 1h30
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function primeiraMaiuscula(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function rotuloDuracao(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
}

function somarMinutos(hora: string, minutos: number) {
  const [h, m] = hora.split(":").map(Number);
  const total = h * 60 + m + minutos;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Próximos 21 dias (Fortaleza), para escolher o dia num toque. */
function proximosDias() {
  const hoje = partesLocais(new Date()).data;
  return Array.from({ length: 21 }, (_, i) => {
    const d = new Date(Date.parse(`${hoje}T12:00:00-03:00`) + i * 86400_000);
    const data = partesLocais(d).data;
    return { data, topo: i === 0 ? "Hoje" : i === 1 ? "Amanhã" : SEMANA[new Date(`${data}T12:00:00Z`).getUTCDay()], dia: data.slice(8, 10), mes: data.slice(5, 7) };
  });
}

interface Rascunho {
  data: string;
  hora: string;
  minuto: string;
  duracao: number;
}

function duracaoPadrao(duracaoSeg: number) {
  const min = Math.ceil((duracaoSeg || 3600) / 300) * 5;
  return Math.min(90, Math.max(10, min));
}

function Editor({ inicial, salvando, onSalvar, onCancelar }: { inicial: Rascunho; salvando: boolean; onSalvar: (r: Rascunho) => void; onCancelar: () => void }) {
  const [r, setR] = useState(inicial);
  const dias = useMemo(proximosDias, []);
  const termino = somarMinutos(`${r.hora}:${r.minuto}`, r.duracao);
  const diaForaDaLista = !dias.some((d) => d.data === r.data);

  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
      <div className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--hover)] p-4">
        <div>
          <p className="mb-2 text-xs font-medium text-[var(--muted-foreground)]">Dia</p>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {diaForaDaLista && (
              <span className="flex w-14 shrink-0 flex-col items-center rounded-xl border border-[var(--text-title)] bg-[var(--hover)] py-2 text-[var(--text-title)]">
                <span className="text-[10px]">Data</span>
                <span className="text-base font-semibold tabular-nums">{r.data.slice(8, 10)}</span>
                <span className="text-[10px] opacity-70">{r.data.slice(5, 7)}</span>
              </span>
            )}
            {dias.map((d) => {
              const ativo = d.data === r.data;
              return (
                <button
                  key={d.data}
                  type="button"
                  onClick={() => setR({ ...r, data: d.data })}
                  className="flex w-14 shrink-0 flex-col items-center rounded-xl border py-2 transition"
                  style={{ borderColor: ativo ? "var(--text-title)" : "var(--border)", background: ativo ? "var(--hover)" : "transparent", color: ativo ? "var(--text-title)" : "var(--muted-foreground)" }}
                >
                  <span className="text-[10px]">{d.topo}</span>
                  <span className="text-base font-semibold tabular-nums">{d.dia}</span>
                  <span className="text-[10px] opacity-70">{d.mes}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="mb-2 text-xs font-medium text-[var(--muted-foreground)]">Começa às</p>
            <div className="flex items-center gap-1">
              <Roda rotulo="Hora de início" itens={HORAS} valor={r.hora} onChange={(hora) => setR({ ...r, hora })} />
              <span className="text-xl font-semibold text-[var(--text-title)]">:</span>
              <Roda rotulo="Minuto de início" itens={MINUTOS} valor={MINUTOS.includes(r.minuto) ? r.minuto : "00"} onChange={(minuto) => setR({ ...r, minuto })} />
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-[var(--muted-foreground)]">Duração</p>
            <Roda rotulo="Duração" itens={DURACOES} valor={r.duracao} onChange={(duracao) => setR({ ...r, duracao })} formatar={rotuloDuracao} largura={96} />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-xs text-[var(--muted-foreground)]">Termina por volta de</p>
            <p className="text-3xl font-bold tabular-nums tracking-tight text-[var(--text-title)]">{termino}</p>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancelar} className="lc-btn px-3 py-1.5 text-xs">
            Cancelar
          </button>
          <button type="button" disabled={salvando} onClick={() => onSalvar(r)} className="rounded-xl bg-[var(--text-title)] px-4 py-1.5 text-xs font-semibold text-[var(--background)] transition hover:opacity-90 disabled:opacity-50">
            {salvando ? "Salvando…" : "Salvar transmissão"}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function Linha({
s,
agora,
aberto,
setAberto,
salvando,
rascunhoDe,
salvar,
excluir,
}: {
s: SessaoNumeros;
agora: number;
aberto: string | null;
setAberto: (v: string | null) => void;
salvando: boolean;
rascunhoDe: (s: SessaoNumeros) => Rascunho;
salvar: (r: Rascunho, id: string | null) => Promise<void>;
excluir: (id: string) => Promise<void>;
}) {
  const sit = situacaoSessao(s.inicio, s.fim, agora);
  const passada = sit.rotulo === "Encerrada";
  const ini = partesLocais(s.inicio);
  const fim = partesLocais(s.fim);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] px-3 py-2.5 transition hover:bg-[var(--hover)]" style={{ opacity: passada ? 0.6 : 1 }}>
        <button type="button" disabled={passada} onClick={() => setAberto(aberto === s.id ? null : s.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Clock size={15} className="shrink-0 text-[var(--muted-foreground)]" />
          <span className="min-w-0">
            <span className="block text-sm font-medium text-[var(--text-title)]">{primeiraMaiuscula(rotuloSessao(s.inicio, agora))}</span>
            <span className="block text-xs tabular-nums text-[var(--muted-foreground)]">
              {ini.hora} → {fim.hora} · {duracaoTexto(Date.parse(s.fim) - Date.parse(s.inicio))}
            </span>
          </span>
        </button>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: sit.cor }}>
          <span className={`h-1.5 w-1.5 rounded-full ${sit.rotulo === "No ar" ? "animate-pulse" : ""}`} style={{ background: sit.cor }} />
          {sit.rotulo}
        </span>
        <span className="inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)]" title="Inscritos">
          <Users size={13} /> {s.inscritos}
        </span>
        <button
          type="button"
          aria-label="Excluir transmissão"
          title={s.inscritos ? "Já tem inscritos: mude o horário em vez de excluir" : "Excluir"}
          disabled={s.inscritos > 0}
          onClick={() => void excluir(s.id)}
          className="rounded-lg p-1.5 text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-red-400 disabled:opacity-30"
        >
          <Trash2 size={14} />
        </button>
      </div>
      <AnimatePresence>{aberto === s.id && <Editor inicial={rascunhoDe(s)} salvando={salvando} onSalvar={(r) => void salvar(r, s.id)} onCancelar={() => setAberto(null)} />}</AnimatePresence>
    </div>
  );
}


export function SessoesEditor({ eventoId, sessoes, duracaoSeg, onMudou }: { eventoId: string; sessoes: SessaoNumeros[]; duracaoSeg: number; onMudou: () => void }) {
  const [aberto, setAberto] = useState<string | "nova" | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [verPassadas, setVerPassadas] = useState(false);
  const agora = Date.now();
  const futuras = sessoes.filter((s) => Date.parse(s.fim) > agora);
  const passadas = sessoes.filter((s) => Date.parse(s.fim) <= agora).reverse();

  function rascunhoNovo(): Rascunho {
    const ultima = futuras.at(-1);
    const base = ultima ? partesLocais(new Date(Date.parse(ultima.inicio) + 86400_000)) : partesLocais(new Date(agora + 86400_000));
    const [h, m] = (ultima ? base.hora : "20:00").split(":");
    return { data: base.data, hora: h, minuto: String(Math.round(Number(m) / 5) * 5 % 60).padStart(2, "0"), duracao: duracaoPadrao(duracaoSeg) };
  }

  function rascunhoDe(s: SessaoNumeros): Rascunho {
    const ini = partesLocais(s.inicio);
    const [h, m] = ini.hora.split(":");
    const min = Math.round((Date.parse(s.fim) - Date.parse(s.inicio)) / 60000);
    return { data: ini.data, hora: h, minuto: m, duracao: Math.min(90, Math.max(10, Math.round(min / 5) * 5)) };
  }

  async function salvar(r: Rascunho, id: string | null) {
    setSalvando(true);
    try {
      const inicio = `${r.hora}:${r.minuto}`;
      const corpo = { data: r.data, inicio, fim: somarMinutos(inicio, r.duracao) };
      if (id) await aoVivoApi(`/${eventoId}/sessoes/${id}`, "PATCH", corpo);
      else await aoVivoApi(`/${eventoId}/sessoes`, "POST", corpo);
      setAberto(null);
      onMudou();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir(id: string) {
    try {
      await aoVivoApi(`/${eventoId}/sessoes/${id}`, "DELETE");
      onMudou();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir");
    }
  }

  return (
    <Bloco
      titulo="Quando vai ao ar"
      descricao="Escolha o dia, a hora de início e a duração. Quem se inscreve entra sempre na próxima transmissão."
      acao={
        aberto !== "nova" && (
          <button type="button" onClick={() => setAberto("nova")} className="lc-btn inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-xs">
            <CalendarPlus size={14} /> Adicionar
          </button>
        )
      }
    >
      <div className="space-y-2">
        <AnimatePresence>{aberto === "nova" && <Editor key="nova" inicial={rascunhoNovo()} salvando={salvando} onSalvar={(r) => void salvar(r, null)} onCancelar={() => setAberto(null)} />}</AnimatePresence>
        {futuras.map((s) => (
          <Linha key={s.id} s={s} agora={agora} aberto={aberto} setAberto={setAberto} salvando={salvando} rascunhoDe={rascunhoDe} salvar={salvar} excluir={excluir} />
        ))}
        {futuras.length === 0 && aberto !== "nova" && (
          <button
            type="button"
            onClick={() => setAberto("nova")}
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
                  <Linha key={s.id} s={s} agora={agora} aberto={aberto} setAberto={setAberto} salvando={salvando} rascunhoDe={rascunhoDe} salvar={salvar} excluir={excluir} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Bloco>
  );
}
