"use client";

import { useEffect, useState } from "react";
import {createPortal} from "react-dom";
import {useModalOpen} from "@/hooks/useModalOpen";
import { X, Loader2 } from "lucide-react";
import type { CrmStage, CrmStageMetricType, CrmStageKind, UpdateCrmStage } from "@/types/crm";

// ── Color palette ──────────────────────────────────────────────────────────────

const COLORS = [
  "#4a8fd4", "#6366f1", "#22c55e", "#10b981",
  "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6",
  "#06b6d4", "#f97316", "#7d99ad", "#a855f7",
];

// ── Toggle row ────────────────────────────────────────────────────────────────

function ToggleRow({
  label, description, checked, onChange,
}: {
  label:       string;
  description: string;
  checked:     boolean;
  onChange:    (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3" style={{ borderBottom: "1px solid var(--border-card)" }}>
      <div>
        <p className="text-xs font-medium" style={{ color: "var(--text-title)" }}>{label}</p>
        <p className="text-[11px] mt-0.5" style={{ color: "var(--muted-foreground)" }}>{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative flex-shrink-0 w-9 h-5 rounded-full transition-colors"
        style={{ background: checked ? "var(--primary)" : "var(--border-card-hover)" }}
      >
        <span
          className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform"
          style={{ transform: checked ? "translateX(16px)" : "translateX(0)" }}
        />
      </button>
    </div>
  );
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  open:  boolean;
  stage: CrmStage | null;   // null = create mode
  onClose: () => void;
  onSave:  (data: UpdateCrmStage & { name: string }) => Promise<boolean>;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function StageFormModal({ open, stage, onClose, onSave }: Props) {
  const [name,               setName]               = useState("");
  const [description,        setDescription]        = useState("");
  const [color,              setColor]              = useState(COLORS[0]);
  const [isActive,           setIsActive]           = useState(true);
  const [requireNote,        setRequireNote]        = useState(false);
  const [requireAttachment,  setRequireAttachment]  = useState(false);
  const [allowFreeMove,      setAllowFreeMove]      = useState(true);
  const [allowEdit,          setAllowEdit]          = useState(true);
  const [isWon,              setIsWon]              = useState(false);
  const [isLost,             setIsLost]             = useState(false);
  const [metricType,         setMetricType]         = useState<CrmStageMetricType | "">("");
  const [stageKind,          setStageKind]          = useState<CrmStageKind | "">("");
  const [saving,             setSaving]             = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(stage?.name ?? "");
    setDescription(stage?.description ?? "");
    setColor(stage?.color ?? COLORS[0]);
    setIsActive(stage?.is_active ?? true);
    setRequireNote(stage?.require_note ?? false);
    setRequireAttachment(stage?.require_attachment ?? false);
    setAllowFreeMove(stage?.allow_free_move ?? true);
    setAllowEdit(stage?.allow_edit ?? true);
    setIsWon(stage?.is_won ?? false);
    setIsLost(stage?.is_lost ?? false);
    setMetricType(stage?.metric_type ?? "");
    setStageKind(stage?.stage_kind ?? "");
  }, [open, stage]);

  useModalOpen(open);
  useEffect(()=>{if(!open)return;const previous=document.body.style.overflow;document.body.style.overflow="hidden";const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!saving)onClose();};document.addEventListener("keydown",escape);return()=>{document.body.style.overflow=previous;document.removeEventListener("keydown",escape);};},[open,saving,onClose]);
  if (!open || typeof document === "undefined") return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const ok = await onSave({
        name:               name.trim(),
        description:        description.trim() || null,
        color,
        is_active:          isActive,
        require_note:       requireNote,
        require_attachment: requireAttachment,
        allow_free_move:    allowFreeMove,
        allow_edit:         allowEdit,
        is_won:             isWon,
        is_lost:            isLost,
        metric_type:        metricType || null,
        stage_kind:         stageKind || null,
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="lc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.60)" }}
      onClick={e => { if (e.target === e.currentTarget && !saving) onClose(); }}
    >
      <div
        role="dialog" aria-modal="true" aria-labelledby="stage-form-title"
        className="flex h-[650px] max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl"
        style={{ background: "var(--card)", border: "1px solid var(--border)" }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 flex-shrink-0"
          style={{ borderBottom: "1px solid var(--border)" }}
        >
          <p id="stage-form-title" className="text-base font-semibold" style={{ color: "var(--text-title)" }}>
            {stage ? "Editar Etapa" : "Nova Etapa"}
          </p>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Fechar etapa"
            className="p-1 rounded-lg hover:bg-[var(--hover)] transition-colors"
            style={{ color: "var(--muted-foreground)" }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-5">
            {/* Name */}
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-title)" }}>
                Nome <span style={{ color: "var(--primary)" }}>*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Ex: Em Negociação"
                maxLength={80}
                required
                autoFocus
                className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                style={{
                  background: "var(--hover)",
                  border: "1px solid var(--border)",
                  color: "var(--text-title)",
                }}
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-title)" }}>
                Descrição
              </label>
              <input
                type="text"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Descrição opcional…"
                className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                style={{
                  background: "var(--hover)",
                  border: "1px solid var(--border)",
                  color: "var(--text-title)",
                }}
              />
            </div>

            {/* Color */}
            <div>
              <label className="block text-xs font-medium mb-2" style={{ color: "var(--text-title)" }}>
                Cor
              </label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className="w-7 h-7 rounded-lg transition-all"
                    style={{
                      background: c,
                      outline: color === c ? `2px solid ${c}` : "none",
                      outlineOffset: "2px",
                      opacity: color === c ? 1 : 0.5,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Settings */}
            <div>
              <p className="text-xs font-semibold mb-1" style={{ color: "var(--muted-foreground)" }}>
                CONFIGURAÇÕES
              </p>
              <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--border)" }}>
                <div className="px-4">
                  <ToggleRow
                    label="Etapa ativa"
                    description="Etapas inativas ficam ocultas no kanban"
                    checked={isActive}
                    onChange={setIsActive}
                  />
                  <ToggleRow
                    label="Exige observação"
                    description="Lead só pode entrar nesta etapa com uma nota"
                    checked={requireNote}
                    onChange={setRequireNote}
                  />
                  <ToggleRow
                    label="Exige anexo"
                    description="Lead só pode entrar nesta etapa com um arquivo"
                    checked={requireAttachment}
                    onChange={setRequireAttachment}
                  />
                  <ToggleRow
                    label="Mover livremente"
                    description="Permite mover leads para qualquer etapa"
                    checked={allowFreeMove}
                    onChange={setAllowFreeMove}
                  />
                  <ToggleRow
                    label="Permite edição"
                    description="Leads nesta etapa podem ser editados"
                    checked={allowEdit}
                    onChange={setAllowEdit}
                  />
                </div>
              </div>
            </div>

            {/* Venda ganha/perdida — usado pelo Workflow Engine (Automações) */}
            <div>
              <p className="text-xs font-semibold mb-1" style={{ color: "var(--muted-foreground)" }}>
                MÉTRICAS DO CRM
              </p>
              <div className="rounded-xl p-4" style={{ border: "1px solid var(--border)" }}>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-title)" }}>
                  O que esta etapa contabiliza?
                </label>
                <select
                  value={metricType}
                  onChange={(event) => {
                    const value = event.target.value as CrmStageMetricType | "";
                    setMetricType(value);
                    if (value === "sale") { setIsWon(true); setIsLost(false); }
                    else if (value === "lost") { setIsLost(true); setIsWon(false); }
                    else { setIsWon(false); setIsLost(false); }
                  }}
                  className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                  style={{ background: "var(--hover)", border: "1px solid var(--border)", color: "var(--text-title)" }}
                >
                  <option value="">Nenhuma métrica</option>
                  <option value="qualified_lead">Lead qualificado</option>
                  <option value="meeting_scheduled">Reunião agendada</option>
                  <option value="meeting_held">Comparecimento / reunião realizada</option>
                  <option value="sale">Venda realizada</option>
                  <option value="lost">Venda perdida</option>
                </select>
                <p className="mt-2 text-[11px] leading-4" style={{ color: "var(--muted-foreground)" }}>
                  A métrica é contada quando o lead entra nesta etapa. O nome da etapa pode continuar personalizado.
                </p>
              </div>
            </div>

            {/* Como o Gideon lê a etapa — não dispara automações */}
            <div>
              <p className="text-xs font-semibold mb-1" style={{ color: "var(--muted-foreground)" }}>
                GIDEON
              </p>
              <div className="rounded-xl p-4" style={{ border: "1px solid var(--border)" }}>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-title)" }}>
                  Lead nesta etapa está…
                </label>
                <select
                  value={stageKind}
                  onChange={(event) => setStageKind(event.target.value as CrmStageKind | "")}
                  className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                  style={{ background: "var(--hover)", border: "1px solid var(--border)", color: "var(--text-title)" }}
                >
                  <option value="">Deixar o Gideon deduzir pelo nome</option>
                  <option value="andamento">Em andamento (o Gideon cobra se parar)</option>
                  <option value="espera">Em espera de propósito (contato futuro, nutrição)</option>
                  <option value="encerrada">Encerrado (perdido, desqualificado, sem perfil)</option>
                </select>
                <p className="mt-2 text-[11px] leading-4" style={{ color: "var(--muted-foreground)" }}>
                  Só muda os alertas e tarefas do Gideon. Etapas de venda ganha ou perdida já contam como encerradas.
                </p>
              </div>
            </div>

            {/* Venda ganha/perdida — usado pelo Workflow Engine (Automações) */}
            <div>
              <p className="text-xs font-semibold mb-1" style={{ color: "var(--muted-foreground)" }}>
                AUTOMAÇÕES
              </p>
              <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--border)" }}>
                <div className="px-4">
                  <ToggleRow
                    label="Marcar como Venda Ganha"
                    description="Leads que entrarem aqui disparam o gatilho “lead ganhou venda”"
                    checked={isWon}
                    onChange={v => { setIsWon(v); if (v) { setIsLost(false); setMetricType("sale"); } else if (metricType === "sale") setMetricType(""); }}
                  />
                  <ToggleRow
                    label="Marcar como Venda Perdida"
                    description="Leads que entrarem aqui disparam o gatilho “lead perdeu venda”"
                    checked={isLost}
                    onChange={v => { setIsLost(v); if (v) { setIsWon(false); setMetricType("lost"); } else if (metricType === "lost") setMetricType(""); }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div
            className="flex justify-end gap-2 px-5 py-4 flex-shrink-0"
            style={{ borderTop: "1px solid var(--border)" }}
          >
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg text-xs font-medium transition-all hover:opacity-80"
              style={{ border: "1px solid var(--border)", color: "var(--muted-foreground)" }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!name.trim() || saving}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium transition-all hover:opacity-90 disabled:opacity-40"
              style={{ background: "#b0b8c1", color: "#000000" }}
            >
              {saving && <Loader2 size={11} className="animate-spin" />}
              {saving ? "Salvando…" : stage ? "Salvar" : "Criar Etapa"}
            </button>
          </div>
        </form>
      </div>
    </div>, document.body
  );
}
