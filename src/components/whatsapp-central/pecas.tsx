"use client";

import { useRef, useState, type ReactNode } from "react";
import { Check, FileText, Loader2, Paperclip, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Brilho, Contorno } from "@/components/lp/admin/ui";
import { textareaClass } from "@/components/membros/admin/shared";
import { MAX_CORPO, VARIAVEIS, renderizar } from "@/lib/whatsapp-central/rules";
import type { WaMidia } from "@/lib/whatsapp-central/types";
import { enviarArquivo, type Opcao } from "./api";

export const VERDE = "#25d366";

/** Cartão de vidro no padrão da plataforma: contorno em gradiente e brilho no canto. */
export function Cartao({ cor = "#94a3b8", brilho = 0.22, className = "", cheio = false, children }: { cor?: string; brilho?: number; className?: string; /** Ocupa toda a altura da coluna, com ou sem conteúdo (o que passar disso rola por dentro). */ cheio?: boolean; children: ReactNode }) {
  // Classes que arrumam os filhos (flex, gap, space-y...) só funcionam nos filhos diretos, e
  // os filhos diretos do cartão são o contorno e o brilho (absolutos) mais um bloco único de
  // conteúdo. No cartão elas não arrumavam nada, e a margem do space-y ainda empurrava o
  // brilho para fora da borda. Por isso vão para o bloco do conteúdo; o resto fica no cartão.
  const classes = className.split(/\s+/).filter(Boolean);
  const ehEspaco = (c: string) => /^(?:[a-z0-9-]+:)*(?:-?space-[xy]-|gap-|items-|justify-|content-|place-|grid-cols-|grid-rows-|flex-(?:col|row|wrap|nowrap)|(?:flex|inline-flex|grid)$)/.test(c);
  return (
    <div className={`glass-folder-card relative rounded-[22px] border ${cheio ? "h-full min-h-0" : ""} ${classes.filter((c) => !ehEspaco(c)).join(" ")}`}>
      <Contorno cor={cor} />
      {brilho > 0 && <Brilho cor={cor} canto="topo-direita" opacidade={brilho} />}
      <div className={`relative ${cheio ? "h-full min-h-0" : ""} ${classes.filter(ehEspaco).join(" ")}`}>{children}</div>
    </div>
  );
}

const TONS = {
  verde: { cor: "#6ee7b7", fundo: "rgba(6,78,59,.5)", borda: "rgba(52,211,153,.45)" },
  ambar: { cor: "#fcd34d", fundo: "rgba(120,53,15,.45)", borda: "rgba(245,158,11,.45)" },
  vermelho: { cor: "#fca5a5", fundo: "rgba(127,29,29,.45)", borda: "rgba(239,68,68,.45)" },
  azul: { cor: "#93c5fd", fundo: "rgba(30,58,138,.45)", borda: "rgba(96,165,250,.45)" },
  neutro: { cor: "var(--muted-foreground)", fundo: "color-mix(in srgb, var(--text-title) 7%, transparent)", borda: "color-mix(in srgb, var(--text-title) 14%, transparent)" },
} as const;
export type Tom = keyof typeof TONS;

export function Etiqueta({ tom = "neutro", children, className = "" }: { tom?: Tom; children: ReactNode; className?: string }) {
  const t = TONS[tom];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${className}`} style={{ color: t.cor, background: t.fundo, boxShadow: `inset 0 0 0 1px ${t.borda}` }}>
      {children}
    </span>
  );
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <Cartao cor={VERDE} brilho={0.18} className="flex flex-col items-center gap-2 p-10 text-center">
      <p className="text-base font-semibold text-[var(--text-title)]">{titulo}</p>
      <p className="mx-auto max-w-md text-xs leading-5 text-[var(--muted-foreground)]">{texto}</p>
      {acao && <div className="mt-2 flex justify-center">{acao}</div>}
    </Cartao>
  );
}

/** Texto livre, variáveis e anexo: a mesma caixa em disparos, automações, modelos e conversas. */
export function Compositor({ corpo, midia, onCorpo, onMidia, linhas = 5, placeholder = "Escreva a mensagem", onEnviar, onTecla }: { corpo: string; midia: WaMidia; onCorpo: (v: string) => void; onMidia: (m: WaMidia) => void; linhas?: number; placeholder?: string; /** Com isto, Enter envia e Shift+Enter pula linha (conversa). Sem isto, Enter pula linha (disparo, automação, modelo). */ onEnviar?: () => void; /** Recebe a tecla antes de tudo; devolver true diz que já foi tratada (menu de respostas rápidas). */ onTecla?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [enviando, setEnviando] = useState(false);

  async function anexar(file: File | undefined) {
    if (!file) return;
    setEnviando(true);
    try {
      onMidia(await enviarArquivo(file));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível anexar");
    } finally {
      setEnviando(false);
      if (input.current) input.current.value = "";
    }
  }

  function inserir(variavel: string) {
    const el = area.current;
    const inicio = el?.selectionStart ?? corpo.length;
    const fim = el?.selectionEnd ?? corpo.length;
    onCorpo((corpo.slice(0, inicio) + variavel + corpo.slice(fim)).slice(0, MAX_CORPO));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(inicio + variavel.length, inicio + variavel.length);
    });
  }

  return (
    <div className="space-y-2">
      <textarea ref={area} value={corpo} onChange={(e) => onCorpo(e.target.value.slice(0, MAX_CORPO))} rows={linhas} placeholder={placeholder} aria-label="Mensagem"
        onKeyDown={onEnviar || onTecla ? (e) => {
          if (onTecla?.(e)) return;
          if (!onEnviar) return;
          // isComposing: Enter que confirma acento ou sugestão do teclado não envia.
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onEnviar();
        } : undefined} className={`${textareaClass} w-full`} style={{ minHeight: linhas * 24 + 20 }} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={enviando} className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[var(--text-title)] transition hover:brightness-125 disabled:opacity-50" style={{ background: "color-mix(in srgb, var(--text-title) 8%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--text-title) 14%, transparent)" }}>
          {enviando ? <Loader2 size={13} className="animate-spin" /> : <Paperclip size={13} />}
          {midia.midia_url ? "Trocar anexo" : "Anexar foto ou arquivo"}
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" className="hidden" onChange={(e) => void anexar(e.target.files?.[0])} />
        {midia.midia_url && (
          <Etiqueta tom="verde">
            <FileText size={11} />
            <span className="max-w-[180px] truncate">{midia.midia_nome ?? "Arquivo"}</span>
            <button type="button" aria-label="Remover anexo" onClick={() => onMidia({ midia_tipo: null, midia_url: null, midia_nome: null })} className="ml-0.5 rounded-full p-0.5 hover:bg-white/10">
              <X size={11} />
            </button>
          </Etiqueta>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
          Variáveis:
          {VARIAVEIS.map((v) => (
            <button key={v} type="button" onClick={() => inserir(v)} className="rounded-full px-2 py-0.5 font-mono text-[11px] text-[var(--text-title)] transition hover:brightness-125" style={{ background: "color-mix(in srgb, var(--text-title) 8%, transparent)" }}>
              {v}
            </button>
          ))}
          <span className="tabular-nums">{corpo.length}/{MAX_CORPO}</span>
        </span>
      </div>
    </div>
  );
}

/** Como a mensagem aparece no WhatsApp de quem recebe (variáveis já trocadas por um exemplo). */
export function PreviaWhatsapp({ corpo, midia, exemplo = { nome: "Marina", perfil: "Corretor" } }: { corpo: string; midia: WaMidia; exemplo?: { nome: string; perfil: string } }) {
  const texto = renderizar(corpo, exemplo);
  return (
    <div className="rounded-2xl p-4" style={{ background: "#0b141a" }}>
      <div className="max-w-[300px] rounded-[4px_12px_12px_12px] px-3 py-2.5 text-[13px] leading-[1.45] text-[#e9edef]" style={{ background: "#1f2c34" }}>
        {midia.midia_url &&
          (midia.midia_tipo === "imagem" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={midia.midia_url} alt="" className="mb-2 max-h-48 w-full rounded-lg object-cover" />
          ) : (
            <div className="mb-2 flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs" style={{ background: "#17232b" }}>
              <FileText size={14} />
              <span className="truncate">{midia.midia_nome ?? "Arquivo"}</span>
            </div>
          ))}
        <p className="whitespace-pre-wrap break-words">{texto || <span className="opacity-50">A mensagem aparece aqui</span>}</p>
      </div>
    </div>
  );
}

/** Filtro de várias escolhas: as marcadas viram etiquetas; "Adicionar" abre a lista. */
export function SeletorMultiplo({ rotulo, opcoes, valor, onChange, vazio = "Qualquer" }: { rotulo: string; opcoes: Opcao[]; valor: string[]; onChange: (v: string[]) => void; vazio?: string }) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const nome = (id: string) => opcoes.find((o) => o.id === id)?.nome ?? "Removido";
  const visiveis = opcoes.filter((o) => o.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const alternar = (id: string) => onChange(valor.includes(id) ? valor.filter((v) => v !== id) : [...valor, id]);
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-xs font-semibold text-[var(--text-title)]">{rotulo}</span>
      <div className="lc-form-control flex min-h-10 flex-wrap items-center gap-1.5 rounded-xl px-2 py-1.5">
        {valor.length === 0 && <span className="px-1 text-sm text-[var(--muted-foreground)]">{vazio}</span>}
        {valor.map((id) => (
          <Etiqueta key={id} tom="verde">
            <span className="max-w-[160px] truncate">{nome(id)}</span>
            <button type="button" aria-label={`Remover ${nome(id)}`} onClick={() => alternar(id)} className="rounded-full p-0.5 hover:bg-white/10">
              <X size={10} />
            </button>
          </Etiqueta>
        ))}
        <button type="button" onClick={() => setAberto((a) => !a)} aria-expanded={aberto} className="ml-auto inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-semibold text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]">
          {aberto ? <Check size={11} /> : <Plus size={11} />}
          {aberto ? "Pronto" : "Escolher"}
        </button>
      </div>
      {aberto && (
        <div className="lc-form-control mt-1.5 rounded-xl p-2">
          {opcoes.length > 8 && <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" aria-label={`Buscar em ${rotulo}`} className="mb-2 h-8 w-full rounded-lg bg-transparent px-2 text-xs outline-none ring-1 ring-[var(--border)]" />}
          <div className="max-h-48 space-y-0.5 overflow-y-auto">
            {visiveis.length === 0 && <p className="px-2 py-3 text-center text-xs text-[var(--muted-foreground)]">Nada por aqui</p>}
            {visiveis.map((o) => (
              <label key={o.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--hover)]">
                <input type="checkbox" checked={valor.includes(o.id)} onChange={() => alternar(o.id)} className="h-3.5 w-3.5 accent-emerald-500" />
                <span className="min-w-0 flex-1 truncate text-[var(--text-title)]">{o.nome}</span>
                {o.total != null && <span className="tabular-nums text-[var(--muted-foreground)]">{o.total}</span>}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
