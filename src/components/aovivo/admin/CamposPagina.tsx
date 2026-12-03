"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { getSupabaseClient } from "@/lib/supabase";
import { aoVivoApi } from "./api";

/** Banner horizontal da página de inscrição (envio direto ao Storage). */
export function BannerUpload({ eventoId, valor, onChange }: { eventoId: string; valor: string | null; onChange: (url: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Envie uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("A imagem pode ter até 8 MB.");
      return;
    }
    setEnviando(true);
    try {
      const p = await aoVivoApi<{ bucket: string; path: string; token: string; publicUrl: string }>(`/${eventoId}/upload`, "POST", { nome: file.name });
      const { error } = await getSupabaseClient().storage.from(p.bucket).uploadToSignedUrl(p.path, p.token, file, { contentType: file.type, upsert: false });
      if (error) throw new Error(error.message);
      onChange(p.publicUrl);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no envio");
    } finally {
      setEnviando(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <div className="group relative aspect-[3/1] w-full overflow-hidden rounded-xl border border-dashed border-[var(--border)] bg-[var(--hover)]">
        {valor ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={valor} alt="" className="h-full w-full object-cover" />
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[var(--muted-foreground)] transition hover:text-[var(--text-title)]">
            {enviando ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
            <span className="text-xs">{enviando ? "Enviando…" : "Banner horizontal (1500 × 500 px)"}</span>
          </button>
        )}
        {valor && (
          <div className="absolute inset-x-2 bottom-2 flex gap-1.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
            <button type="button" onClick={() => input.current?.click()} className="flex-1 rounded-lg bg-black/70 px-2 py-1.5 text-[11px] font-semibold text-white backdrop-blur">
              {enviando ? "Enviando…" : "Trocar"}
            </button>
            <button type="button" onClick={() => onChange(null)} className="rounded-lg bg-black/70 px-2 py-1.5 text-white backdrop-blur" aria-label="Remover banner">
              <Trash2 size={13} />
            </button>
          </div>
        )}
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => void enviar(e.target.files?.[0])} />
      </div>
    </div>
  );
}

/** Lista de benefícios (bullet points) da página de inscrição. */
export function ListaBeneficios({ valor, onChange }: { valor: string[]; onChange: (v: string[]) => void }) {
  const [novo, setNovo] = useState("");
  const adicionar = () => {
    const t = novo.trim();
    if (!t || valor.length >= 10) return;
    onChange([...valor, t]);
    setNovo("");
  };
  return (
    <div className="space-y-1.5">
      <AnimatePresence initial={false}>
        {valor.map((b, i) => (
          <motion.div key={`${i}-${b.slice(0, 8)}`} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="group flex items-center gap-2">
            <Check size={15} className="shrink-0 text-emerald-400" />
            <input
              aria-label={`Benefício ${i + 1}`}
              className="h-9 min-w-0 flex-1 rounded-lg bg-transparent px-1 text-sm text-[var(--text-title)] outline-none focus:bg-[var(--hover)]"
              value={b}
              maxLength={160}
              onChange={(e) => onChange(valor.map((x, j) => (j === i ? e.target.value : x)))}
            />
            <button type="button" aria-label="Remover" onClick={() => onChange(valor.filter((_, j) => j !== i))} className="rounded-md p-1 text-[var(--muted-foreground)] opacity-60 hover:text-red-400 group-hover:opacity-100">
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
      {valor.length < 10 && (
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--border)] px-2 focus-within:border-[var(--text-title)]">
          <Plus size={15} className="shrink-0 text-[var(--muted-foreground)]" />
          <input
            aria-label="Novo benefício"
            className="h-9 min-w-0 flex-1 bg-transparent text-sm text-[var(--text-title)] outline-none placeholder:text-[var(--muted-foreground)]"
            placeholder="Escreva um benefício e aperte Enter"
            value={novo}
            maxLength={160}
            onChange={(e) => setNovo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                adicionar();
              }
            }}
            onBlur={adicionar}
          />
        </div>
      )}
    </div>
  );
}
