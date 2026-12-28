"use client";

// Passo "Depois que a mensagem sair" do disparo: três ações que se ligam e
// desligam, cada uma abrindo só o que precisa, e uma linha que conta o que vai
// acontecer com cada lead.
import { TimeInput } from "@/components/ui/TimeInput";
import { DateInput } from "@/components/ui/DateInput";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ArrowRightLeft, BellPlus, Check, Send, Tag, type LucideIcon } from "lucide-react";
import { inputClass } from "@/components/membros/admin/shared";
import type { WaDisparoAcoes } from "@/lib/whatsapp-central/types";
import type { Opcoes } from "./api";

const FUSO = "America/Fortaleza";
const diaLocal = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: FUSO });
const emDias = (n: number) => diaLocal(new Date(Date.now() + n * 86_400_000));
const ATALHOS = [
  { rotulo: "Amanhã 10h", dias: 1, hora: "10:00" },
  { rotulo: "Em 2 dias", dias: 2, hora: "10:00" },
  { rotulo: "Em 1 semana", dias: 7, hora: "10:00" },
];

type AcaoId = "mover" | "etiqueta" | "lembrete";
const ACOES: { id: AcaoId; titulo: string; texto: string; icone: LucideIcon; cor: string }[] = [
  { id: "mover", titulo: "Mover de etapa", texto: "O lead avança no funil do CRM", icone: ArrowRightLeft, cor: "#38bdf8" },
  { id: "etiqueta", titulo: "Adicionar etiqueta", texto: "Marca quem recebeu este disparo", icone: Tag, cor: "#a78bfa" },
  { id: "lembrete", titulo: "Criar lembrete", texto: "Avisa você da próxima abordagem", icone: BellPlus, cor: "#fbbf24" },
];

export function AcoesDoDisparo({ opcoes, pipelineIds, etapasFiltradas, inicio, onChange }: {
  opcoes: Opcoes | null;
  /** Pipelines escolhidos no filtro do disparo (vazio = todos). */
  pipelineIds: string[];
  etapasFiltradas: boolean;
  /** Quando o disparo começa: o lembrete precisa ser depois. */
  inicio: Date;
  onChange: (acoes: WaDisparoAcoes, problema: string | null, resumo: { etapa: string; lembrete: string }) => void;
}) {
  const [ligadas, setLigadas] = useState<Record<AcaoId, boolean>>({ mover: false, etiqueta: false, lembrete: false });
  const [etapaId, setEtapaId] = useState("");
  const [pipelineId, setPipelineId] = useState("");
  const [etiqueta, setEtiqueta] = useState("");
  const [titulo, setTitulo] = useState("");
  const [dia, setDia] = useState(() => emDias(1));
  const [hora, setHora] = useState("10:00");

  const destinos = useMemo(() => (opcoes?.pipelines ?? []).filter((p) => !pipelineIds.length || pipelineIds.includes(p.id)).map((p) => ({ ...p, etapas: p.etapas.filter((e) => !e.final) })).filter((p) => p.etapas.length), [opcoes, pipelineIds]);
  const etiquetas = useMemo(() => (pipelineIds.length ? Array.from(new Set((opcoes?.tags ?? []).filter((t) => pipelineIds.includes(t.pipeline_id ?? "")).map((t) => t.nome))).sort() : []), [opcoes, pipelineIds]);
  // Com mais de um pipeline possível, primeiro se escolhe o pipeline: mostrar as etapas de todos vira uma parede.
  const pipelineAtivo = destinos.length === 1 ? destinos[0] : destinos.find((p) => p.id === pipelineId) ?? null;
  const nomeDaEtapa = destinos.flatMap((p) => p.etapas).find((e) => e.id === etapaId)?.nome ?? "";
  const quando = new Date(`${dia}T${hora}:00-03:00`);
  const quandoLegivel = `${dia.split("-").reverse().slice(0, 2).join("/")} às ${hora}`;
  const inicioMs = inicio.getTime();

  const problema = ligadas.mover && !nomeDaEtapa ? "Escolha a etapa de destino"
    : ligadas.etiqueta && !etiqueta.trim() ? "Escolha ou escreva a etiqueta"
    : ligadas.lembrete && !titulo.trim() ? "Escreva o que o lembrete deve dizer"
    : ligadas.lembrete && !(quando.getTime() > inicioMs) ? "O lembrete precisa ser para depois do início do disparo"
    : null;

  useEffect(() => {
    onChange(
      {
        mover_para_stage_id: ligadas.mover && nomeDaEtapa ? etapaId : null,
        etiqueta: ligadas.etiqueta && etiqueta.trim() ? etiqueta.trim() : null,
        lembrete: ligadas.lembrete && titulo.trim() && Number.isFinite(quando.getTime()) ? { titulo: titulo.trim(), quando: quando.toISOString() } : null,
      },
      problema,
      { etapa: nomeDaEtapa, lembrete: quandoLegivel },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ligadas, etapaId, nomeDaEtapa, etiqueta, titulo, dia, hora, problema]);

  const alguma = ligadas.mover || ligadas.etiqueta || ligadas.lembrete;
  const passos = [
    ligadas.mover && { cor: ACOES[0].cor, icone: ArrowRightLeft, texto: nomeDaEtapa ? `Vai para ${nomeDaEtapa}` : "Vai para…" },
    ligadas.etiqueta && { cor: ACOES[1].cor, icone: Tag, texto: etiqueta.trim() ? `Ganha "${etiqueta.trim()}"` : "Ganha etiqueta…" },
    ligadas.lembrete && { cor: ACOES[2].cor, icone: BellPlus, texto: titulo.trim() ? `${titulo.trim()} · ${quandoLegivel}` : `Lembrete · ${quandoLegivel}` },
  ].filter(Boolean) as { cor: string; icone: LucideIcon; texto: string }[];

  return (
    <div className="space-y-3">
      <p className="text-xs leading-5 text-[var(--muted-foreground)]">Opcional. Escolha o que acontece no CRM com cada lead assim que a mensagem dele sair. Quem não recebe fica como está.</p>

      <div className="grid gap-2 sm:grid-cols-3">
        {ACOES.map((a) => {
          const on = ligadas[a.id];
          const Icone = a.icone;
          return (
            <button
              key={a.id}
              type="button"
              aria-pressed={on}
              onClick={() => setLigadas((l) => ({ ...l, [a.id]: !l[a.id] }))}
              className="group relative flex items-start gap-3 rounded-2xl p-3.5 text-left transition-all duration-200 hover:-translate-y-px"
              style={{
                background: on ? `linear-gradient(160deg, color-mix(in srgb, ${a.cor} 16%, transparent), color-mix(in srgb, ${a.cor} 4%, transparent))` : "var(--hover)",
                boxShadow: on ? `inset 0 0 0 1px color-mix(in srgb, ${a.cor} 55%, transparent), 0 10px 28px -18px ${a.cor}` : "inset 0 0 0 1px var(--border)",
              }}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${a.cor} ${on ? 26 : 12}%, transparent)`, color: a.cor }}>
                <Icone size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-[var(--text-title)]">{a.titulo}</span>
                <span className="mt-0.5 block text-[11px] leading-4 text-[var(--muted-foreground)]">{a.texto}</span>
              </span>
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors" style={on ? { background: a.cor, color: "#0b0f14" } : { boxShadow: "inset 0 0 0 1.5px var(--border)" }}>
                {on && <Check size={12} strokeWidth={3} />}
              </span>
            </button>
          );
        })}
      </div>

      <AnimatePresence initial={false}>
        {ligadas.mover && (
          <Bloco key="mover" cor={ACOES[0].cor} icone={ArrowRightLeft} titulo="Para qual etapa?" dica={etapasFiltradas ? "Só é movido quem ainda estiver na etapa filtrada quando a mensagem sair." : "As automações do CRM ligadas a essa etapa também rodam."}>
            {destinos.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {destinos.map((p) => <Pilula key={p.id} ativa={p.id === pipelineAtivo?.id} cor="#94a3b8" onClick={() => { setPipelineId(p.id); setEtapaId(""); }}>{p.nome}</Pilula>)}
              </div>
            )}
            {pipelineAtivo ? (
              <div className="flex flex-wrap gap-1.5">
                {pipelineAtivo.etapas.map((e) => <Pilula key={e.id} ativa={e.id === etapaId} cor={ACOES[0].cor} onClick={() => setEtapaId(e.id)}>{e.nome}</Pilula>)}
              </div>
            ) : destinos.length > 1 ? (
              <p className="text-xs text-[var(--muted-foreground)]">Escolha o pipeline para ver as etapas.</p>
            ) : null}
            {!destinos.length && <p className="text-xs text-[var(--muted-foreground)]">Carregando as etapas…</p>}
          </Bloco>
        )}
        {ligadas.etiqueta && (
          <Bloco key="etiqueta" cor={ACOES[1].cor} icone={Tag} titulo="Qual etiqueta?" dica="Se a etiqueta não existir no pipeline do lead, a plataforma cria.">
            {etiquetas.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {etiquetas.map((t) => <Pilula key={t} ativa={t === etiqueta.trim()} cor={ACOES[1].cor} onClick={() => setEtiqueta(t)}>{t}</Pilula>)}
              </div>
            )}
            <input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} placeholder="Ou escreva uma nova, ex.: Recebeu follow 01" maxLength={60} className={`${inputClass} w-full sm:max-w-sm`} />
          </Bloco>
        )}
        {ligadas.lembrete && (
          <Bloco key="lembrete" cor={ACOES[2].cor} icone={BellPlus} titulo="Lembrar de quê, e quando?" dica="Fica no cartão de cada lead, para você. No horário chega um aviso só, não um por lead, e nada vai para o Google Agenda.">
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Fazer follow 02" maxLength={160} className={`${inputClass} w-full`} />
            <div className="flex flex-wrap items-center gap-1.5">
              {ATALHOS.map((a) => <Pilula key={a.rotulo} ativa={dia === emDias(a.dias) && hora === a.hora} cor={ACOES[2].cor} onClick={() => { setDia(emDias(a.dias)); setHora(a.hora); }}>{a.rotulo}</Pilula>)}
              <DateInput aria-label="Dia do lembrete" value={dia} onChange={(e) => setDia(e.target.value)} className={`${inputClass} !min-h-8 !h-8 w-[160px]`} />
              <TimeInput aria-label="Hora do lembrete" value={hora} onChange={setHora} className={`${inputClass} !min-h-8 !h-8 w-[110px]`} />
            </div>
          </Bloco>
        )}
      </AnimatePresence>

      {alguma && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl px-3 py-2.5" style={{ background: "var(--hover)", boxShadow: "inset 0 0 0 1px var(--border)" }}>
          <Passo cor="#4ade80" icone={Send} texto="Mensagem sai" />
          {passos.map((p) => (
            <span key={p.texto} className="flex items-center gap-1.5">
              <ArrowRight size={12} className="text-[var(--muted-foreground)]" />
              <Passo {...p} />
            </span>
          ))}
        </div>
      )}
      {problema && <p className="text-xs font-medium" style={{ color: "#fbbf24" }}>{problema}.</p>}
    </div>
  );
}

function Bloco({ cor, icone: Icone, titulo, dica, children }: { cor: string; icone: LucideIcon; titulo: string; dica: string; children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2, ease: "easeOut" }} className="overflow-hidden">
      <div className="space-y-2.5 rounded-2xl p-3.5" style={{ boxShadow: `inset 2px 0 0 ${cor}, inset 0 0 0 1px var(--border)` }}>
        <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-title)]"><Icone size={14} style={{ color: cor }} /> {titulo}</p>
        {children}
        <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">{dica}</p>
      </div>
    </motion.div>
  );
}

function Pilula({ ativa, cor, onClick, children }: { ativa: boolean; cor: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={ativa}
      onClick={onClick}
      className="rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
      style={ativa ? { background: `color-mix(in srgb, ${cor} 22%, transparent)`, color: "var(--text-title)", boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${cor} 65%, transparent)` } : { color: "var(--muted-foreground)", boxShadow: "inset 0 0 0 1px var(--border)" }}
    >
      {children}
    </button>
  );
}

function Passo({ cor, icone: Icone, texto }: { cor: string; icone: LucideIcon; texto: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--text-title)]" style={{ background: `color-mix(in srgb, ${cor} 14%, transparent)` }}>
      <Icone size={11} style={{ color: cor }} /> <span className="truncate">{texto}</span>
    </span>
  );
}
