"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { getSupabaseClient } from "@/lib/supabase";

export async function adminApi<T = Record<string, unknown>>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/membros/admin${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(json.error ?? "Algo deu errado. Tente de novo.");
  return json;
}

/** Envia o arquivo direto ao Storage com URL assinada gerada pelo servidor. */
export async function uploadMembrosArquivo(file: File, destino: "capa" | "material") {
  const prepared = await adminApi<{ bucket: string; path: string; token: string; publicUrl: string | null }>("/upload", "POST", {
    destino,
    nome: file.name,
  });
  const { error } = await getSupabaseClient()
    .storage.from(prepared.bucket)
    .uploadToSignedUrl(prepared.path, prepared.token, file, { contentType: file.type || undefined, upsert: false });
  if (error) {
    const tooBig = /exceed|too large|payload|413|maximum/i.test(error.message);
    throw new Error(tooBig ? "Arquivo maior que o limite do servidor de arquivos." : error.message);
  }
  return { path: prepared.path, publicUrl: prepared.publicUrl };
}

export function AdminModal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = "max-w-2xl",
  variant = "modal",
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: string;
  /** "drawer" abre como painel na lateral direita, ocupando a altura toda. */
  variant?: "modal" | "drawer";
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className={
        variant === "drawer"
          ? "lc-modal-backdrop fixed inset-0 z-[70] flex justify-end"
          : "lc-modal-backdrop fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4"
      }
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={
          variant === "drawer"
            ? `lc-modal-panel flex h-dvh w-full ${width} flex-col overflow-hidden rounded-none text-[var(--text-title)] sm:rounded-l-2xl`
            : `lc-modal-panel flex max-h-[94dvh] w-full ${width} flex-col overflow-hidden rounded-t-2xl text-[var(--text-title)] sm:rounded-2xl`
        }
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--text-title)]">
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-[var(--text-title)]">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[11px] leading-4 text-[var(--muted-foreground)]">{hint}</span>}
    </label>
  );
}

export const inputClass = "lc-form-control h-10 rounded-xl px-3 text-sm";
export const textareaClass = "lc-form-control min-h-[120px] rounded-xl px-3 py-2.5 text-sm leading-6";

/** Upload de imagem (capa vertical 3:4 ou banner 16:9) com prévia. */
export function ImageUpload({
  value,
  onChange,
  aspect = "2 / 3",
  label,
  hint,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  aspect?: string;
  label: string;
  hint?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Envie uma imagem (JPG, PNG ou WebP).");
      return;
    }
    setEnviando(true);
    try {
      const { publicUrl } = await uploadMembrosArquivo(file, "capa");
      onChange(publicUrl);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha no envio");
    } finally {
      setEnviando(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <span className="mb-1.5 block text-xs font-semibold text-[var(--text-title)]">{label}</span>
      <div
        className="group relative w-full overflow-hidden rounded-xl border border-dashed border-[var(--border)] bg-[var(--hover)]"
        style={{ aspectRatio: aspect }}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-full w-full object-cover" />
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="flex h-full w-full flex-col items-center justify-center gap-2 text-[var(--muted-foreground)] transition hover:text-[var(--text-title)]">
            {enviando ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
            <span className="text-[11px]">{enviando ? "Enviando" : "Enviar imagem"}</span>
          </button>
        )}
        {value && (
          <div className="absolute inset-x-2 bottom-2 flex gap-1.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
            <button type="button" onClick={() => input.current?.click()} className="flex-1 rounded-lg bg-black/70 px-2 py-1.5 text-[11px] font-semibold text-white backdrop-blur">
              {enviando ? "Enviando…" : "Trocar"}
            </button>
            <button type="button" onClick={() => onChange(null)} className="rounded-lg bg-black/70 px-2 py-1.5 text-white backdrop-blur" aria-label="Remover imagem">
              <Trash2 size={13} />
            </button>
          </div>
        )}
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(event) => void enviar(event.target.files?.[0])} />
      </div>
      {hint && <span className="mt-1.5 block text-[11px] text-[var(--muted-foreground)]">{hint}</span>}
    </div>
  );
}

export function StatusChip({ publicado }: { publicado: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
      style={{
        borderColor: publicado ? "rgba(52,211,153,0.3)" : "var(--border)",
        color: publicado ? "#34d399" : "var(--muted-foreground)",
        background: publicado ? "rgba(52,211,153,0.08)" : "transparent",
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: publicado ? "#34d399" : "var(--muted-foreground)" }} />
      {publicado ? "Publicado" : "Rascunho"}
    </span>
  );
}
