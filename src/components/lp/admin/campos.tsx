"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { LpImagem } from "@/lib/lp/types";
import { enviarImagem } from "./api";

export const campo = "lc-form-control h-10 w-full rounded-xl px-3 text-sm";
export const areaTexto = "lc-form-control min-h-[84px] w-full rounded-xl px-3 py-2.5 text-sm leading-6";

export function Rotulo({ children, dica }: { children: React.ReactNode; dica?: string }) {
  return (
    <span className="mb-1.5 block text-xs font-medium text-[var(--muted-foreground)]">
      {children}
      {dica && <span className="ml-1 font-normal opacity-70">· {dica}</span>}
    </span>
  );
}

/** Campo de texto com contador: avisa quando o texto passa do tamanho que lê bem no celular. */
export function Texto({
  rotulo,
  dica,
  valor,
  onChange,
  ideal,
  max,
  linhas,
  placeholder,
}: {
  rotulo: string;
  dica?: string;
  valor: string;
  onChange: (v: string) => void;
  ideal?: number;
  max: number;
  linhas?: number;
  placeholder?: string;
}) {
  const longo = ideal !== undefined && valor.length > ideal;
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between gap-3 text-xs font-medium text-[var(--muted-foreground)]">
        <span>
          {rotulo}
          {dica && <span className="ml-1 font-normal opacity-70">· {dica}</span>}
        </span>
        {ideal !== undefined && (
          <span className="shrink-0 font-normal tabular-nums" style={{ color: longo ? "#f59e0b" : undefined }}>
            {longo ? `Longo para o celular (${valor.length}/${ideal})` : `${valor.length}/${ideal}`}
          </span>
        )}
      </span>
      {linhas ? (
        <textarea className={areaTexto} style={{ minHeight: linhas * 24 + 22 }} value={valor} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className={campo} value={valor} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

/** Uma imagem (fundo ou logomarca), com trocar e remover. */
export function ImagemCampo({
  paginaId,
  valor,
  onChange,
  proporcao,
  texto,
  max,
  contida = false,
}: {
  paginaId: string;
  valor: string | null;
  onChange: (url: string | null) => void;
  proporcao: string;
  texto: string;
  max: number;
  contida?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(file: File | undefined) {
    if (!file) return;
    setEnviando(true);
    try {
      onChange(await enviarImagem(paginaId, file, max));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no envio");
    } finally {
      setEnviando(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="group relative w-full overflow-hidden rounded-xl border border-dashed border-[var(--border)] bg-[var(--hover)]" style={{ aspectRatio: proporcao }}>
      {valor ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={valor} alt="" className={`h-full w-full ${contida ? "object-contain p-3" : "object-cover"}`} style={contida ? { background: "repeating-conic-gradient(#8882 0% 25%, transparent 0% 50%) 50% / 16px 16px" } : undefined} />
      ) : (
        <button type="button" onClick={() => input.current?.click()} className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center text-[var(--muted-foreground)] transition hover:text-[var(--text-title)]">
          {enviando ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
          <span className="text-xs">{enviando ? "Enviando…" : texto}</span>
        </button>
      )}
      {valor && (
        <div className="absolute inset-x-2 bottom-2 flex gap-1.5 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <button type="button" onClick={() => input.current?.click()} className="flex-1 rounded-lg bg-black/70 px-2 py-1.5 text-[11px] font-semibold text-white backdrop-blur">
            {enviando ? "Enviando…" : "Trocar"}
          </button>
          <button type="button" onClick={() => onChange(null)} className="rounded-lg bg-black/70 px-2 py-1.5 text-white backdrop-blur" aria-label="Remover imagem">
            <Trash2 size={13} />
          </button>
        </div>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="hidden" onChange={(e) => void enviar(e.target.files?.[0])} />
    </div>
  );
}

/** Imagens do carrossel: envia várias de uma vez, ordena e escreve a legenda. */
export function GaleriaCampo({ paginaId, valor, onChange, limite }: { paginaId: string; valor: LpImagem[]; onChange: (v: LpImagem[]) => void; limite: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(0);

  async function enviar(arquivos: FileList | null) {
    const lista = Array.from(arquivos ?? []).slice(0, limite - valor.length);
    if (!lista.length) return;
    setEnviando(lista.length);
    const novas: LpImagem[] = [];
    for (const file of lista) {
      try {
        novas.push({ url: await enviarImagem(paginaId, file, 2000), legenda: "" });
      } catch (e) {
        toast.error(`${file.name}: ${e instanceof Error ? e.message : "falha no envio"}`);
      }
      setEnviando((n) => n - 1);
    }
    setEnviando(0);
    if (novas.length) onChange([...valor, ...novas]);
    if (input.current) input.current.value = "";
  }

  function mover(i: number, passo: number) {
    const j = i + passo;
    if (j < 0 || j >= valor.length) return;
    const copia = [...valor];
    [copia[i], copia[j]] = [copia[j], copia[i]];
    onChange(copia);
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {valor.map((img, i) => (
        <div key={img.url} className="space-y-1.5">
          <div className="group relative aspect-[3/2] overflow-hidden rounded-lg bg-[var(--hover)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt="" className="h-full w-full object-cover" />
            <div className="absolute inset-x-1 bottom-1 flex justify-between gap-1">
              <span className="flex gap-1">
                <button type="button" disabled={i === 0} onClick={() => mover(i, -1)} className="rounded-md bg-black/70 p-1 text-white disabled:opacity-30" aria-label="Mover para antes">
                  <ArrowLeft size={12} />
                </button>
                <button type="button" disabled={i === valor.length - 1} onClick={() => mover(i, 1)} className="rounded-md bg-black/70 p-1 text-white disabled:opacity-30" aria-label="Mover para depois">
                  <ArrowRight size={12} />
                </button>
              </span>
              <button type="button" onClick={() => onChange(valor.filter((_, k) => k !== i))} className="rounded-md bg-black/70 p-1 text-white" aria-label="Remover imagem">
                <Trash2 size={12} />
              </button>
            </div>
          </div>
          <input className="lc-form-control h-8 w-full rounded-lg px-2 text-xs" value={img.legenda} maxLength={80} placeholder="Legenda (opcional)" onChange={(e) => onChange(valor.map((x, k) => (k === i ? { ...x, legenda: e.target.value } : x)))} />
        </div>
      ))}
      {valor.length < limite && (
        <button type="button" onClick={() => input.current?.click()} className="flex aspect-[3/2] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] text-[var(--muted-foreground)] transition hover:text-[var(--text-title)]">
          {enviando ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
          <span className="text-xs">{enviando ? `Enviando ${enviando}…` : "Adicionar imagens"}</span>
        </button>
      )}
      <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void enviar(e.target.files)} />
    </div>
  );
}

/** Lista de linhas com um ou dois campos curtos (números, benefícios, pontos). */
export function ListaCampos<T>({
  itens,
  onChange,
  novo,
  limite,
  adicionar,
  linha,
}: {
  itens: T[];
  onChange: (v: T[]) => void;
  novo: () => T;
  limite: number;
  adicionar: string;
  linha: (item: T, mudar: (parcial: Partial<T> | T) => void, indice: number) => React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      {itens.map((item, i) => (
        <div key={i} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {linha(
              item,
              (parcial) => onChange(itens.map((x, k) => (k === i ? (typeof parcial === "object" && parcial !== null && typeof x === "object" ? { ...x, ...parcial } : (parcial as T)) : x))),
              i,
            )}
          </div>
          <button type="button" onClick={() => onChange(itens.filter((_, k) => k !== i))} className="mt-1 rounded-lg p-2 text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)]" aria-label="Remover linha">
            <X size={14} />
          </button>
        </div>
      ))}
      {itens.length < limite && (
        <button type="button" onClick={() => onChange([...itens, novo()])} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--muted-foreground)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)]">
          <Plus size={13} /> {adicionar}
        </button>
      )}
    </div>
  );
}
