"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Bold, Check, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { alternarNegrito, semMarcas } from "@/lib/lp/rico";
import { LP_ICONES, type LpImagem } from "@/lib/lp/types";
import { LpIcone } from "@/components/lp/publico/icones";
import { enviarImagem, enviarImagens } from "./api";

export const campo = "lc-form-control h-10 w-full rounded-xl px-3 text-sm";

// Cada tipo de campo tem uma cor de etiqueta e um tamanho de letra que imitam
// o papel dele na página: o título é grande e forte, o apoio é médio, o resto é
// normal. Assim dois campos de texto nunca parecem a mesma coisa.
type Papel = "titulo" | "apoio" | "selo" | "botao" | "texto" | "pequeno";
const PAPEL: Record<Papel, { etiqueta: string; cor: string; classe: string }> = {
  titulo: { etiqueta: "Título", cor: "#f59e0b", classe: "text-[19px] font-bold leading-snug tracking-tight" },
  apoio: { etiqueta: "Apoio", cor: "#38bdf8", classe: "text-[15px] leading-relaxed" },
  selo: { etiqueta: "Selo", cor: "#a78bfa", classe: "text-sm font-semibold" },
  botao: { etiqueta: "Botão", cor: "#34d399", classe: "text-sm font-semibold" },
  texto: { etiqueta: "Texto", cor: "#94a3b8", classe: "text-sm leading-relaxed" },
  pequeno: { etiqueta: "Letra miúda", cor: "#94a3b8", classe: "text-xs leading-relaxed" },
};

export function Rotulo({ children, dica }: { children: React.ReactNode; dica?: string }) {
  return (
    <span className="mb-1.5 block text-xs font-medium text-[var(--text-title)]">
      {children}
      {dica && <span className="ml-1.5 font-normal text-[var(--muted-foreground)]">{dica}</span>}
    </span>
  );
}

/** Subtítulo que separa grupos de campos dentro de um bloco. */
export function Grupo({ titulo, dica, children }: { titulo: string; dica?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--hover)]/40 p-4">
      <div className="mb-3">
        <p className="text-[13px] font-semibold text-[var(--text-title)]">{titulo}</p>
        {dica && <p className="mt-0.5 text-[11px] leading-4 text-[var(--muted-foreground)]">{dica}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

/**
 * Campo de texto com etiqueta colorida do papel dele na página, tamanho de
 * letra proporcional e contador que avisa quando passa do que lê bem no celular.
 */
export function Texto({
  papel = "texto",
  rotulo,
  dica,
  valor,
  onChange,
  ideal,
  max,
  linhas,
  placeholder,
  negrito = false,
}: {
  /** Mostra o botão de negrito (o trecho selecionado fica entre **asteriscos**). */
  negrito?: boolean;
  papel?: Papel;
  rotulo: string;
  dica?: string;
  valor: string;
  onChange: (v: string) => void;
  ideal?: number;
  max: number;
  linhas?: number;
  placeholder?: string;
}) {
  const p = PAPEL[papel];
  // Os asteriscos do negrito não contam no tamanho.
  const tamanho = semMarcas(valor).length;
  const longo = ideal !== undefined && tamanho > ideal;
  const area = useRef<HTMLTextAreaElement>(null);
  const linha = useRef<HTMLInputElement>(null);
  function aplicarNegrito() {
    const el = area.current ?? linha.current;
    if (!el) return;
    const inicio = el.selectionStart ?? 0;
    const fim = el.selectionEnd ?? 0;
    if (inicio === fim) {
      el.focus();
      return;
    }
    const r = alternarNegrito(valor, inicio, fim);
    onChange(r.texto);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.inicio, r.fim);
    });
  }
  const atalho = (e: React.KeyboardEvent) => {
    if (negrito && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
      e.preventDefault();
      aplicarNegrito();
    }
  };
  // A caixa cresce com o texto (sem barra de rolagem dentro do campo).
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [valor, linhas]);
  const classe = `lc-form-control w-full rounded-xl px-3.5 text-[var(--text-title)] ${p.classe}`;
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ color: p.cor, background: `color-mix(in srgb, ${p.cor} 14%, transparent)` }}>
            {p.etiqueta}
          </span>
          <span className="truncate text-xs font-medium text-[var(--text-title)]">{rotulo}</span>
          {dica && <span className="hidden truncate text-[11px] text-[var(--muted-foreground)] sm:inline">{dica}</span>}
        </span>
        {ideal !== undefined && (
          <span className="shrink-0 text-[11px] tabular-nums" style={{ color: longo ? "#f59e0b" : "var(--muted-foreground)" }}>
            {longo ? `Longo para o celular · ${tamanho}/${ideal}` : `${tamanho}/${ideal}`}
          </span>
        )}
      </span>
      {negrito && (
        <span className="mb-1.5 flex items-center gap-2">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={aplicarNegrito}
            title="Negrito: selecione o trecho e clique (Ctrl/Cmd + B)"
            aria-label="Negrito no trecho selecionado"
            className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-[var(--text-title)] transition hover:brightness-125"
            style={{ background: "color-mix(in srgb, var(--text-title) 8%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--text-title) 14%, transparent)" }}
          >
            <Bold size={12} strokeWidth={3} /> Negrito
          </button>
          <span className="text-[11px] text-[var(--muted-foreground)]">Selecione o trecho (ex.: o preço) e clique. Fica entre **asteriscos**.</span>
        </span>
      )}
      {linhas ? (
        <textarea ref={area} onKeyDown={atalho} rows={linhas} className={`${classe} resize-none overflow-hidden py-2.5`} style={{ borderLeft: `3px solid ${p.cor}` }} value={valor} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input ref={linha} onKeyDown={atalho} className={`${classe} h-11`} style={{ borderLeft: `3px solid ${p.cor}` }} value={valor} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

/** Seletor de cor: amostras prontas, cor livre e (opcional) "igual a outra cor". */
export function CorCampo({
  rotulo,
  dica,
  valor,
  onChange,
  amostras,
  herda,
}: {
  rotulo: string;
  dica: string;
  /** "" = herdada (só quando `herda` existe). */
  valor: string;
  onChange: (v: string) => void;
  amostras: string[];
  herda?: { rotulo: string; cor: string };
}) {
  const efetiva = valor || herda?.cor || "#000000";
  const [hex, setHex] = useState(efetiva);
  useEffect(() => setHex(efetiva), [efetiva]);
  return (
    <div className="rounded-2xl border border-[var(--border)] p-3.5">
      <div className="flex items-center gap-3">
        <label className="relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-[var(--border)]" style={{ background: efetiva }} title="Escolher outra cor">
          <input type="color" aria-label={`Escolher ${rotulo.toLowerCase()}`} value={efetiva} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </label>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-[var(--text-title)]">{rotulo}</p>
          <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">{dica}</p>
        </div>
        <input
          aria-label={`Código da ${rotulo.toLowerCase()}`}
          className="lc-form-control h-9 w-[92px] shrink-0 rounded-lg px-2 text-center font-mono text-xs"
          value={hex}
          maxLength={7}
          onChange={(e) => {
            setHex(e.target.value);
            if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value.toLowerCase());
          }}
          onBlur={() => setHex(efetiva)}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {herda && (
          <button type="button" onClick={() => onChange("")} aria-pressed={!valor} className="inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition" style={{ borderColor: !valor ? "var(--text-title)" : "var(--border)", color: !valor ? "var(--text-title)" : "var(--muted-foreground)" }}>
            <span className="h-3 w-3 rounded-full" style={{ background: herda.cor }} />
            {herda.rotulo}
          </button>
        )}
        {amostras.map((a) => {
          const ativa = valor.toLowerCase() === a;
          return (
            <button key={a} type="button" onClick={() => onChange(a)} aria-label={`Usar ${a}`} aria-pressed={ativa} className="flex h-7 w-7 items-center justify-center rounded-full border transition hover:scale-110" style={{ background: a, borderColor: ativa ? "var(--text-title)" : "rgba(128,128,128,.35)", boxShadow: ativa ? "0 0 0 2px var(--background), 0 0 0 3.5px var(--text-title)" : "none" }}>
              {ativa && <Check size={12} color={a === "#ffffff" ? "#111" : "#fff"} strokeWidth={3} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Uma imagem (fundo, logomarca, mapa). Mostra a foto na hora, enquanto ainda sobe. */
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
  const [local, setLocal] = useState<string | null>(null);

  async function enviar(file: File | undefined) {
    if (!file) return;
    const temp = URL.createObjectURL(file);
    setLocal(temp);
    try {
      onChange(await enviarImagem(paginaId, file, max));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no envio");
    } finally {
      setLocal(null);
      URL.revokeObjectURL(temp);
      if (input.current) input.current.value = "";
    }
  }

  const mostrada = local ?? valor;
  return (
    <div
      className="group relative w-full overflow-hidden rounded-xl border border-dashed border-[var(--border)] bg-[var(--hover)]"
      style={{ aspectRatio: proporcao }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void enviar(e.dataTransfer.files?.[0]);
      }}
    >
      {mostrada ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mostrada} alt="" className={`h-full w-full ${contida ? "object-contain p-3" : "object-cover"}`} style={contida ? { background: "repeating-conic-gradient(#8882 0% 25%, transparent 0% 50%) 50% / 16px 16px" } : undefined} />
      ) : (
        <button type="button" onClick={() => input.current?.click()} className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center text-[var(--muted-foreground)] transition hover:text-[var(--text-title)]">
          <ImagePlus size={20} />
          <span className="text-xs">{texto}</span>
        </button>
      )}
      {local && (
        <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/45 text-xs font-semibold text-white">
          <Loader2 size={15} className="animate-spin" /> Enviando…
        </div>
      )}
      {valor && !local && (
        <div className="absolute inset-x-2 bottom-2 flex gap-1.5 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <button type="button" onClick={() => input.current?.click()} className="flex-1 rounded-lg bg-black/70 px-2 py-1.5 text-[11px] font-semibold text-white backdrop-blur">
            Trocar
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

/** Fotos de um carrossel: várias de uma vez (ou arrastando), ordem e legenda. */
export function GaleriaCampo({ paginaId, valor, onChange, limite }: { paginaId: string; valor: LpImagem[]; onChange: (v: LpImagem[]) => void; limite: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [subindo, setSubindo] = useState<string[]>([]);
  // A lista mais recente, para somar as fotos que terminam enquanto outras ainda sobem.
  const atual = useRef(valor);
  atual.current = valor;

  async function enviar(arquivos: FileList | null) {
    const lista = Array.from(arquivos ?? [])
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, limite - valor.length);
    if (!lista.length) return;
    const temps = lista.map((f) => URL.createObjectURL(f));
    setSubindo(temps);
    try {
      const urls = await enviarImagens(paginaId, lista, 1920, (i) => setSubindo((s) => s.filter((t) => t !== temps[i])));
      const novas = urls.filter((u): u is string => Boolean(u)).map((url) => ({ url, legenda: "" }));
      if (novas.length) onChange([...atual.current, ...novas]);
      const falhas = urls.length - novas.length;
      if (falhas) toast.error(falhas === 1 ? "Uma imagem não foi enviada." : `${falhas} imagens não foram enviadas.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no envio");
    } finally {
      setSubindo([]);
      temps.forEach((t) => URL.revokeObjectURL(t));
      if (input.current) input.current.value = "";
    }
  }

  function mover(i: number, passo: number) {
    const j = i + passo;
    if (j < 0 || j >= valor.length) return;
    const copia = [...valor];
    [copia[i], copia[j]] = [copia[j], copia[i]];
    onChange(copia);
  }

  return (
    <div
      className="grid grid-cols-2 gap-3 sm:grid-cols-3"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void enviar(e.dataTransfer.files);
      }}
    >
      {valor.map((img, i) => (
        <div key={img.url} className="space-y-1.5">
          <div className="relative aspect-[3/2] overflow-hidden rounded-lg bg-[var(--hover)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt="" className="h-full w-full object-cover" loading="lazy" />
            <span className="absolute left-1 top-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">{i + 1}</span>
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
      {subindo.map((t) => (
        <div key={t} className="relative aspect-[3/2] overflow-hidden rounded-lg bg-[var(--hover)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={t} alt="" className="h-full w-full object-cover opacity-60" />
          <div className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
            <Loader2 size={18} className="animate-spin" />
          </div>
        </div>
      ))}
      {valor.length + subindo.length < limite && (
        <button type="button" onClick={() => input.current?.click()} className="flex aspect-[3/2] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] px-2 text-center text-[var(--muted-foreground)] transition hover:border-[var(--text-title)] hover:text-[var(--text-title)]">
          <ImagePlus size={18} />
          <span className="text-xs">Adicionar fotos</span>
          <span className="text-[10px] opacity-70">ou arraste para cá</span>
        </button>
      )}
      <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void enviar(e.target.files)} />
    </div>
  );
}

/** Botão do ícone de um diferencial; abre a grade de ícones logo abaixo. */
export function IconeCampo({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className={aberto ? "col-span-full" : ""}>
      <button type="button" onClick={() => setAberto((a) => !a)} aria-expanded={aberto} title="Trocar ícone" className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-title)] transition hover:border-[var(--text-title)]">
        <LpIcone nome={valor} tamanho={22} />
      </button>
      {aberto && (
        <div className="mt-2 grid grid-cols-6 gap-1.5 rounded-xl border border-[var(--border)] p-2 sm:grid-cols-8">
          {Object.entries(LP_ICONES).map(([chave, nome]) => (
            <button
              key={chave}
              type="button"
              title={nome}
              aria-label={nome}
              aria-pressed={chave === valor}
              onClick={() => {
                onChange(chave);
                setAberto(false);
              }}
              className="flex aspect-square items-center justify-center rounded-lg text-[var(--text-title)] transition hover:bg-[var(--hover)]"
              style={{ background: chave === valor ? "var(--hover)" : undefined, outline: chave === valor ? "1.5px solid var(--text-title)" : undefined }}
            >
              <LpIcone nome={chave} tamanho={20} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Lista de linhas curtas (números, diferenciais, pontos, opções). */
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
          <span className="mt-2.5 w-4 shrink-0 text-center text-[11px] font-semibold tabular-nums text-[var(--muted-foreground)]">{i + 1}</span>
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
        <button type="button" onClick={() => onChange([...itens, novo()])} className="ml-6 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--muted-foreground)] transition hover:border-[var(--text-title)] hover:text-[var(--text-title)]">
          <Plus size={13} /> {adicionar}
        </button>
      )}
    </div>
  );
}
