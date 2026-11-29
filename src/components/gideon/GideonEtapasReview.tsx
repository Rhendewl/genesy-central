"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Lock, X } from "lucide-react";
import { toast } from "sonner";

// ─────────────────────────────────────────────────────────────────────────────
// Revisão das etapas do CRM pelo Gideon
//
// Lista as etapas ativas de cada pipeline com a sugestão do Gideon (em
// andamento, em espera ou encerrada). A pessoa ajusta o que quiser e salva tudo
// de uma vez. Etapas de ganho e de perda ficam fixas como encerradas.
// ─────────────────────────────────────────────────────────────────────────────

type Tipo = "andamento" | "espera" | "encerrada";
interface Etapa { id: string; name: string; leads: number; fixa: boolean; revisada: boolean; tipo: Tipo }
interface Pipeline { id: string; name: string; etapas: Etapa[] }

const OPCOES: Array<{ tipo: Tipo; label: string }> = [
  { tipo: "andamento", label: "Andamento" },
  { tipo: "espera", label: "Espera" },
  { tipo: "encerrada", label: "Encerrada" },
];

export function GideonEtapasReview({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [pipelines, setPipelines] = useState<Pipeline[] | null>(null);
  const [tipos, setTipos] = useState<Record<string, Tipo>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPipelines(null);
    setError(null);
    fetch("/api/gideon/etapas", { cache: "no-store" })
      .then(async res => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error ?? "Não foi possível carregar as etapas");
        setPipelines(json.pipelines ?? []);
        const inicial: Record<string, Tipo> = {};
        for (const p of json.pipelines ?? []) for (const e of p.etapas) inicial[e.id] = e.tipo;
        setTipos(inicial);
      })
      .catch(err => setError(err instanceof Error ? err.message : "Não foi possível carregar as etapas"));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !saving) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, saving, onClose]);

  if (!open || typeof document === "undefined") return null;

  async function salvar() {
    if (!pipelines) return;
    const itens = pipelines.flatMap(p => p.etapas.filter(e => !e.fixa).map(e => ({ id: e.id, tipo: tipos[e.id] ?? e.tipo })));
    setSaving(true);
    try {
      const res = await fetch("/api/gideon/etapas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itens }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Não foi possível salvar");
      toast.success(`${json.salvas ?? itens.length} etapas revisadas`);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar");
    } finally {
      setSaving(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="gideon-etapas-titulo">
      <div className="lc-modal-backdrop absolute inset-0" style={{ background: "var(--dock-bg)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }} onClick={() => !saving && onClose()} />
      <div
        className="relative flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
        style={{
          background: "var(--bg-modal)",
          backdropFilter: "blur(24px) saturate(160%)",
          WebkitBackdropFilter: "blur(24px) saturate(160%)",
          border: "1px solid var(--border-modal)",
          boxShadow: "0 24px 64px var(--shadow-modal)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <div className="flex items-start gap-3 px-5 pb-3 pt-5">
          <div className="min-w-0 flex-1">
            <p id="gideon-etapas-titulo" className="text-base font-semibold" style={{ color: "var(--text-title)" }}>Como eu leio cada etapa</p>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--muted-foreground)" }}>
              Só cobro leads parados em etapas <strong>em andamento</strong>. Já deixei uma sugestão em cada uma; ajuste o que não bater e salve.
              Isto não muda automações nem as marcações de venda ganha ou perdida.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--hover)]" style={{ color: "var(--muted-foreground)" }}>
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
          {error ? (
            <p className="py-10 text-center text-sm" style={{ color: "var(--muted-foreground)" }}>{error}</p>
          ) : !pipelines ? (
            <div className="flex justify-center py-12" style={{ color: "var(--muted-foreground)" }}><Loader2 size={18} className="animate-spin" /></div>
          ) : (
            <div className="flex flex-col gap-5">
              {pipelines.map(p => (
                <section key={p.id} className="flex flex-col gap-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted-foreground)" }}>{p.name}</p>
                  {p.etapas.map(e => (
                    <div key={e.id} className="flex flex-wrap items-center gap-2 rounded-xl px-3 py-2" style={{ background: "var(--hover)" }}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm" style={{ color: "var(--text-title)" }}>{e.name}</p>
                        <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>
                          {e.leads} {e.leads === 1 ? "lead" : "leads"}{!e.revisada && !e.fixa ? " · sugestão" : ""}
                        </p>
                      </div>
                      {e.fixa ? (
                        <span className="flex items-center gap-1 text-xs" style={{ color: "var(--muted-foreground)" }}><Lock size={12} /> Ganho ou perda</span>
                      ) : (
                        <div role="radiogroup" aria-label={`Tipo da etapa ${e.name}`} className="flex rounded-lg p-0.5" style={{ border: "1px solid var(--glass-border)" }}>
                          {OPCOES.map(o => {
                            const ativo = (tipos[e.id] ?? e.tipo) === o.tipo;
                            return (
                              <button
                                key={o.tipo}
                                type="button"
                                role="radio"
                                aria-checked={ativo}
                                onClick={() => setTipos(prev => ({ ...prev, [e.id]: o.tipo }))}
                                className="min-h-8 rounded-md px-2.5 text-xs transition-colors"
                                style={{ background: ativo ? "var(--text-title)" : "transparent", color: ativo ? "var(--background)" : "var(--muted-foreground)" }}
                              >
                                {o.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </section>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-4" style={{ borderTop: "1px solid var(--glass-border)" }}>
          <button type="button" onClick={onClose} disabled={saving} className="min-h-10 rounded-xl px-4 text-sm" style={{ color: "var(--muted-foreground)" }}>Agora não</button>
          <button
            type="button"
            onClick={() => void salvar()}
            disabled={saving || !pipelines}
            className="flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
            style={{ background: "var(--text-title)", color: "var(--background)" }}
          >
            {saving && <Loader2 size={14} className="animate-spin" />} Salvar etapas
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
