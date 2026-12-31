"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Bell, CalendarCheck, Filter, Loader2 } from "lucide-react";
import { useUsers } from "@/hooks/useUsers";
import type { AppointmentCalendar, UpdateAppointmentCalendar } from "@/types/appointments";

interface Pipeline { id: string; name: string }
interface Stage { id: string; name: string; pipeline_id: string; order_index?: number }

const CORES = ["#1d7fd6", "#7c3aed", "#db2777", "#0d9488", "#ea580c", "#16a34a", "#0f172a", "#ca8a04"];
const corDe = (id: string) => CORES[id.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % CORES.length];
const iniciais = (n: string) => n.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

export function Avatar({ nome, id, url, tamanho = 34 }: { nome: string; id: string; url?: string | null; tamanho?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (url) return <img src={url} alt="" className="ag-av" style={{ width: tamanho, height: tamanho }} />;
  return <span className="ag-av" style={{ width: tamanho, height: tamanho, background: corDe(id), fontSize: tamanho * .36 }}>{iniciais(nome)}</span>;
}

/** Responsável da agenda (aviso + lead no CRM) e pipeline/etapa de entrada. */
export function ResponsavelCrmSecao({ calendar, onSave }: { calendar: AppointmentCalendar; onSave: (p: UpdateAppointmentCalendar) => Promise<boolean> }) {
  const { profiles, isLoading: carregandoPessoas } = useUsers();
  const pessoas = useMemo(() => profiles.filter((p) => p.auth_user_id && p.is_active), [profiles]);
  const [resp, setResp] = useState<string | null>(calendar.settings?.responsavel?.profile_id ?? null);
  const [lead, setLead] = useState(calendar.settings?.responsavel?.lead !== false);
  const [pipelineId, setPipelineId] = useState(calendar.settings?.crm?.pipeline_id ?? "");
  const [stageId, setStageId] = useState(calendar.settings?.crm?.stage_id ?? "");
  const [crmLigado, setCrmLigado] = useState(calendar.settings?.crm?.enabled ?? false);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setResp(calendar.settings?.responsavel?.profile_id ?? null);
    setLead(calendar.settings?.responsavel?.lead !== false);
    setPipelineId(calendar.settings?.crm?.pipeline_id ?? "");
    setStageId(calendar.settings?.crm?.stage_id ?? "");
    setCrmLigado(calendar.settings?.crm?.enabled ?? false);
  }, [calendar]);

  useEffect(() => { fetch("/api/crm/pipelines").then((r) => r.json()).then((d: { pipelines?: Pipeline[] }) => setPipelines(d.pipelines ?? [])).catch(() => {}); }, []);
  useEffect(() => {
    if (!pipelineId) { setStages([]); return; }
    fetch(`/api/crm/pipelines/${pipelineId}/stages`).then((r) => r.json())
      .then((d: { stages?: Stage[] }) => setStages([...(d.stages ?? [])].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))))
      .catch(() => setStages([]));
  }, [pipelineId]);

  const salvo = calendar.settings;
  const mudou = resp !== (salvo?.responsavel?.profile_id ?? null) || lead !== (salvo?.responsavel?.lead !== false)
    || pipelineId !== (salvo?.crm?.pipeline_id ?? "") || stageId !== (salvo?.crm?.stage_id ?? "") || crmLigado !== (salvo?.crm?.enabled ?? false);

  const pessoa = pessoas.find((p) => p.id === resp) ?? null;
  const pipeline = pipelines.find((p) => p.id === pipelineId) ?? null;
  const etapa = stages.find((s) => s.id === stageId) ?? null;

  const salvar = async () => {
    setSalvando(true);
    await onSave({ settings: {
      responsavel: { profile_id: resp, lead },
      crm: { enabled: crmLigado && !!stageId, pipeline_id: pipelineId || null, stage_id: stageId || null },
    } });
    setSalvando(false);
  };

  return (
    <div className="ag-sec">
      <div><h3>Responsável e CRM</h3><p className="ag-intro">Quem atende essa agenda e para onde vai quem marcar.</p></div>

      <div className="ag-campo">
        <label>Responsável pela agenda</label>
        {carregandoPessoas ? <Loader2 size={18} className="animate-spin ag-mut" /> : (
          <div className="ag-pessoas">
            <button type="button" className={`ag-pessoa${!resp ? " on" : ""}`} onClick={() => setResp(null)}>
              <span className="ag-av ag-av-vazio" style={{ width: 34, height: 34 }}>—</span><span><b>Sem responsável</b><small>Só você recebe</small></span>
            </button>
            {pessoas.map((p) => (
              <button key={p.id} type="button" className={`ag-pessoa${resp === p.id ? " on" : ""}`} onClick={() => setResp(p.id)}>
                <Avatar nome={p.full_name} id={p.id} url={p.avatar_url} /><span><b>{p.full_name}</b><small>{p.job_title || "Equipe"}</small></span>
              </button>
            ))}
          </div>
        )}
        <small className="ag-dica">O responsável recebe o aviso no celular quando alguém marca e aparece na página como “com {pessoa?.full_name.split(" ")[0] ?? "Fulano"}”.</small>
      </div>

      {resp && (
        <button type="button" className="ag-linha" onClick={() => setLead((v) => !v)} aria-pressed={lead}>
          <span className="min-w-0"><b>O lead fica com {pessoa?.full_name.split(" ")[0] ?? "o responsável"} no CRM</b><small>Vale para lead novo e para lead que ainda não tem responsável.</small></span>
          <span className={`ag-sw${lead ? " on" : ""}`} aria-hidden />
        </button>
      )}

      <button type="button" className="ag-linha" onClick={() => setCrmLigado((v) => !v)} aria-pressed={crmLigado}>
        <span className="min-w-0"><b>Levar quem marcar para o CRM</b><small>Cria o lead (ou move, se já existir) na etapa escolhida.</small></span>
        <span className={`ag-sw${crmLigado ? " on" : ""}`} aria-hidden />
      </button>

      {crmLigado && (
        <div className="ag-duas">
          <div className="ag-campo">
            <label>Pipeline</label>
            <select className="ag-in" value={pipelineId} onChange={(e) => { setPipelineId(e.target.value); setStageId(""); }}>
              <option value="">Escolha a pipeline</option>
              {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="ag-campo">
            <label>Etapa de entrada</label>
            {!pipelineId ? <p className="ag-dica">Escolha a pipeline primeiro.</p> : (
              <div className="ag-etapas">{stages.map((s) => <button key={s.id} type="button" className={`ag-etapa${stageId === s.id ? " on" : ""}`} onClick={() => setStageId(s.id)}>{s.name}</button>)}</div>
            )}
          </div>
        </div>
      )}

      <div className="ag-fluxo">
        <span className="ag-no"><CalendarCheck size={15} />Agendou</span>
        <ArrowRight size={14} className="ag-mut" />
        <span className="ag-no"><Filter size={15} />{crmLigado && pipeline && etapa ? `${pipeline.name} › ${etapa.name}` : "Fora do CRM"}</span>
        <ArrowRight size={14} className="ag-mut" />
        <span className="ag-no"><Bell size={15} />{pessoa ? `${pessoa.full_name} recebe o aviso` : "Você recebe o aviso"}</span>
      </div>

      <div className="ag-acoes-fim">
        <button type="button" className="ag-b ag-b-p" disabled={!mudou || salvando || (crmLigado && !stageId)} onClick={() => void salvar()}>
          {salvando && <Loader2 size={15} className="animate-spin" />}{crmLigado && !stageId ? "Escolha a etapa" : "Salvar"}
        </button>
      </div>
    </div>
  );
}
