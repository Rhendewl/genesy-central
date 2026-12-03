"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2 } from "lucide-react";
import { corDoNome, iniciais } from "./api";

/** Cartão do módulo, com título e descrição curta. */
export function Bloco({
  titulo,
  descricao,
  acao,
  children,
  className = "",
}: {
  titulo?: string;
  descricao?: string;
  acao?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={`lc-card rounded-2xl p-5 sm:p-6 ${className}`}
    >
      {(titulo || acao) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {titulo && <h2 className="text-[15px] font-semibold text-[var(--text-title)]">{titulo}</h2>}
            {descricao && <p className="mt-0.5 text-xs leading-5 text-[var(--muted-foreground)]">{descricao}</p>}
          </div>
          {acao}
        </div>
      )}
      {children}
    </motion.section>
  );
}

/** Botões lado a lado para escolher uma opção. */
export function Segmentos<T extends string>({ valor, opcoes, onChange }: { valor: T; opcoes: { valor: T; rotulo: React.ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[var(--hover)] p-1">
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <button
            key={o.valor}
            type="button"
            onClick={() => onChange(o.valor)}
            className="relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
            style={{ color: ativo ? "var(--text-title)" : "var(--muted-foreground)" }}
          >
            {ativo && <motion.span layoutId={`seg-${opcoes.map((x) => x.valor).join("")}`} className="absolute inset-0 rounded-lg bg-[var(--background)] shadow-sm" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
            <span className="relative">{o.rotulo}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Avatar({ nome, foto, tamanho = 28 }: { nome: string; foto?: string | null; tamanho?: number }) {
  if (foto) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={foto} alt="" className="shrink-0 rounded-full object-cover" style={{ width: tamanho, height: tamanho }} />;
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.38, background: corDoNome(nome) }}
      aria-hidden="true"
    >
      {iniciais(nome)}
    </span>
  );
}

/** "Salvando…" / "Salvo" no topo da página. */
export function IndicadorSalvo({ estado }: { estado: "parado" | "salvando" | "salvo" | "erro" }) {
  if (estado === "parado") return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
      {estado === "salvando" ? <Loader2 size={13} className="animate-spin" /> : estado === "salvo" ? <Check size={13} className="text-emerald-400" /> : null}
      {estado === "salvando" ? "Salvando…" : estado === "salvo" ? "Salvo" : "Não salvou"}
    </span>
  );
}

/** Prévia do vídeo (MP4 ou HLS) com controles, para conferir o link e marcar tempos. */
export function PreviaVideo({
  url,
  onDuracao,
  onTempo,
  onBusca,
  videoRef,
  className = "",
}: {
  url: string;
  onDuracao?: (s: number) => void;
  onTempo?: (s: number) => void;
  /** Quando a pessoa arrasta a barra do próprio vídeo. */
  onBusca?: (s: number) => void;
  videoRef?: React.RefObject<HTMLVideoElement>;
  className?: string;
}) {
  const interno = useRef<HTMLVideoElement>(null);
  const ref = videoRef ?? interno;
  const [falhou, setFalhou] = useState(false);
  const ehHls = /\.m3u8(\?|$)/i.test(url);

  useEffect(() => {
    setFalhou(false);
    const el = ref.current;
    if (!el || !url || !ehHls) return;
    // Navegador que toca HLS sozinho (Safari, Chrome recente): basta o link.
    if (el.canPlayType("application/vnd.apple.mpegurl")) {
      el.src = url;
      return;
    }
    let destruir: (() => void) | null = null;
    let cancelado = false;
    void import("hls.js").then(({ default: Hls }) => {
      if (cancelado || !Hls.isSupported()) return;
      const hls = new Hls();
      hls.loadSource(url);
      hls.attachMedia(el);
      destruir = () => hls.destroy();
    });
    return () => {
      cancelado = true;
      destruir?.();
    };
  }, [url, ehHls, ref]);

  if (!url) {
    return <div className={`flex aspect-video items-center justify-center rounded-xl bg-[var(--hover)] text-xs text-[var(--muted-foreground)] ${className}`}>Cole o link do vídeo</div>;
  }
  return (
    <div className={`space-y-2 ${className}`}>
      <video
        ref={ref}
        key={url}
        src={ehHls ? undefined : url}
        controls
        playsInline
        preload="metadata"
        className="aspect-video w-full rounded-xl bg-black"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) onDuracao?.(Math.round(d));
        }}
        onTimeUpdate={(e) => onTempo?.(e.currentTarget.currentTime)}
        onSeeking={(e) => {
          onTempo?.(e.currentTarget.currentTime);
          onBusca?.(e.currentTarget.currentTime);
        }}
        onSeeked={(e) => onTempo?.(e.currentTarget.currentTime)}
        onError={() => setFalhou(true)}
      />
      {falhou && <p className="text-[11px] text-amber-500">Não consegui abrir esse link. Use o link direto do arquivo MP4 ou da playlist .m3u8.</p>}
    </div>
  );
}

/** Interruptor com rótulo e descrição, linha inteira clicável. */
export function LinhaOpcao({ titulo, descricao, ligado, onChange, desativado }: { titulo: string; descricao?: string; ligado: boolean; onChange: (v: boolean) => void; desativado?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      disabled={desativado}
      onClick={() => onChange(!ligado)}
      className="flex w-full items-center justify-between gap-4 rounded-xl px-3 py-2.5 text-left transition hover:bg-[var(--hover)] disabled:opacity-50"
    >
      <span className="min-w-0">
        <span className="block text-sm text-[var(--text-title)]">{titulo}</span>
        {descricao && <span className="block text-[11px] leading-4 text-[var(--muted-foreground)]">{descricao}</span>}
      </span>
      <span
        aria-hidden="true"
        className="relative h-6 w-11 shrink-0 rounded-full border transition-colors duration-200"
        style={{ background: ligado ? "#10b981" : "rgba(127,127,127,.18)", borderColor: ligado ? "#10b981" : "var(--border)" }}
      >
        <motion.span
          className="absolute top-[2px] h-[18px] w-[18px] rounded-full bg-white shadow"
          animate={{ left: ligado ? 22 : 2 }}
          transition={{ type: "spring", stiffness: 600, damping: 35 }}
        />
      </span>
    </button>
  );
}
