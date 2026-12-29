"use client";

// A aba Pautas como Kanban: uma coluna por status (No canteiro → Na fila → Gravadas → No ar).
// Arrastar entre colunas muda o status; tocar na carta abre os detalhes. No celular, uma coluna por vez, com deslize.
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarClock, Check, Eye, GalleryHorizontalEnd, Heart, MessageCircle, NotebookPen, Package, Play, Truck } from "lucide-react";
import { TIPOS, type Pauta, type StatusPauta } from "@/lib/ritmo/regras";
import { quando } from "./api";

export type Metrica = { curtidas: number; comentarios: number; views: number };
export type MetricasPorLink = Record<string, Metrica>;

export const COLUNAS: Array<{ st: StatusPauta; nome: string; dica: string }> = [
  { st: "sugerida", nome: "No canteiro", dica: "Ideias da rodada. Arraste pra fila ou toque pra ler." },
  { st: "pronta", nome: "Na fila", dica: "Com dia marcado. Grave no teleprompter." },
  { st: "gravada", nome: "Gravadas", dica: "Prontas pra postar. Programou no Instagram? Marque a hora e ela vai pro ar sozinha." },
  { st: "publicada", nome: "No ar", dica: "Acendem o andar. Números da conta." },
];
const ORDEM: StatusPauta[] = ["sugerida", "pronta", "gravada", "publicada"];
const ICONE = { reel: Play, carrossel: GalleryHorizontalEnd, stories: GalleryHorizontalEnd, frase: NotebookPen } as const;
const fmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1).replace(".", ",")} mil` : String(n));

export interface AcoesKanban {
  abrir: (id: string) => void;
  /** Abre a carta já no "quando vai ao ar". */
  data: (p: Pauta, programar?: boolean) => void;
  mover: (p: Pauta, para: StatusPauta) => void;
  gravar: (p: Pauta) => void;
  adiantar: () => void;
  canteiro: () => void;
}

/** Entre status: só os saltos que fazem sentido no fluxo (frente um passo, ou voltar). */
export function podeMover(de: StatusPauta, para: StatusPauta): boolean {
  if (de === para) return false;
  if (para === "descartada") return de !== "publicada";
  if (de === "descartada") return para === "pronta";
  const a = ORDEM.indexOf(de), b = ORDEM.indexOf(para);
  return b === a + 1 || b < a;
}

export function Kanban({ pautas, metricas, ocupado, acoes, filtro }: { pautas: Pauta[]; metricas: MetricasPorLink; ocupado: boolean; acoes: AcoesKanban; filtro: string }) {
  const semMovimento = useReducedMotion();
  const [arrastando, setArrastando] = useState<Pauta | null>(null);
  const [sobre, setSobre] = useState<StatusPauta | null>(null);
  const [coluna, setColuna] = useState<StatusPauta>(() => (pautas.some((p) => p.status === "sugerida") ? "sugerida" : "pronta"));
  const trilho = useRef<HTMLDivElement>(null);
  const q = filtro.trim().toLowerCase();
  const visiveis = pautas.filter((p) => !q || p.titulo.toLowerCase().includes(q) || (p.porque ?? "").toLowerCase().includes(q));

  // No celular o trilho desliza uma coluna por vez; o seletor acompanha e leva até ela.
  useEffect(() => {
    const t = trilho.current;
    if (!t) return;
    const onScroll = () => { const i = Math.round(t.scrollLeft / Math.max(1, t.clientWidth)); const c = COLUNAS[Math.min(COLUNAS.length - 1, Math.max(0, i))]; if (c) setColuna(c.st); };
    t.addEventListener("scroll", onScroll, { passive: true });
    return () => t.removeEventListener("scroll", onScroll);
  }, []);
  const irPara = (st: StatusPauta) => { setColuna(st); const t = trilho.current; if (t && t.scrollWidth > t.clientWidth + 8) t.scrollTo({ left: COLUNAS.findIndex((c) => c.st === st) * t.clientWidth, behavior: semMovimento ? "auto" : "smooth" }); };

  const soltar = (st: StatusPauta) => { if (arrastando && podeMover(arrastando.status, st)) acoes.mover(arrastando, st); setArrastando(null); setSobre(null); };

  const carta = (x: Pauta, i: number) => {
    const Icone = x.status === "publicada" ? Check : ICONE[x.tipo];
    const m = x.ig_permalink ? metricas[x.ig_permalink] : undefined;
    const pe = x.status === "sugerida" ? <><span className="rt-tag">Ideia nova</span><b>toque pra abrir</b></>
      : x.status === "pronta" ? <><button type="button" title="Mudar dia e hora" className={`rt-tag${x.publicar_em && quando(x.publicar_em).startsWith("Hoje") ? " hoje" : ""}`} onClick={(e) => { e.stopPropagation(); acoes.data(x); }}><CalendarClock size={11} />{x.publicar_em ? quando(x.publicar_em) : "Sem data"}</button>{x.segundos ? <b>{x.segundos} s</b> : null}</>
      : x.status === "gravada" && x.programada ? <><button type="button" title="Mudar dia e hora" className="rt-tag prog" onClick={(e) => { e.stopPropagation(); acoes.data(x); }}><CalendarClock size={11} />Programada</button><b>vai ao ar {x.publicar_em ? quando(x.publicar_em).toLowerCase() : ""}</b></>
      : x.status === "gravada" ? <><span className="rt-tag warn">Gravada</span><button type="button" className="rt-kdata" title="Mudar dia e hora" onClick={(e) => { e.stopPropagation(); acoes.data(x); }}>{x.publicar_em ? `postar ${quando(x.publicar_em).toLowerCase()}` : "marcar o dia"}</button></>
      : x.status === "publicada" ? <><span className="rt-tag ok">No ar</span><b>{quando(x.publicada_em)}</b></>
      : <><span className="rt-tag">Descartada</span><b>{x.motivo_descarte ?? ""}</b></>;
    const parar = (e: React.MouseEvent) => e.stopPropagation();
    return (
      <motion.div key={x.id} role="button" tabIndex={0} aria-haspopup="dialog"
        layoutId={semMovimento ? undefined : `pauta-${x.id}`}
        className={`rt-cartao rt-carta rt-kcarta ${x.tipo}${x.status === "descartada" ? " fria" : ""}${arrastando?.id === x.id ? " arr" : ""}`}
        initial={semMovimento ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: Math.min(i * 0.04, 0.3), type: "spring", stiffness: 380, damping: 30 }}
        whileHover={semMovimento ? undefined : { y: -3 }}
        draggable={x.status !== "descartada" && !ocupado}
        onDragStart={() => setArrastando(x)}
        onDragEnd={() => { setArrastando(null); setSobre(null); }}
        onClick={() => acoes.abrir(x.id)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); acoes.abrir(x.id); } }}>
        <span className="rt-carta-capa"><Icone size={15} /><b>{TIPOS[x.tipo].nome}</b>{x.segundos ? <small>{x.segundos}s</small> : null}</span>
        <b className="rt-carta-t">{x.titulo}</b>
        {x.porque && <small className="rt-carta-p">{x.porque}</small>}
        <span className="rt-carta-pe rt-kpe">{pe}</span>
        {m && <span className="rt-met"><span><Heart size={12} /><b>{fmt(m.curtidas)}</b></span><span><MessageCircle size={12} /><b>{fmt(m.comentarios)}</b></span>{m.views > 0 && <span><Eye size={12} /><b>{fmt(m.views)}</b></span>}</span>}
        {x.status !== "publicada" && x.status !== "descartada" && (
          <span className="rt-kacoes" onClick={parar}>
            {x.status === "sugerida" && <><button type="button" className="rt-b p s" disabled={ocupado} onClick={() => acoes.mover(x, "pronta")}><Check size={14} />Usar</button><button type="button" className="rt-b s" disabled={ocupado} onClick={() => acoes.abrir(x.id)}>Descartar</button></>}
            {x.status === "pronta" && <><button type="button" className="rt-b p s" onClick={() => acoes.gravar(x)}><Play size={14} />{x.tipo === "reel" ? "Gravar" : "Texto"}</button><button type="button" className="rt-b s" disabled={ocupado} onClick={() => acoes.mover(x, "gravada")}>{x.tipo === "reel" ? "Já gravei" : "Já está pronto"}</button></>}
            {x.status === "gravada" && !x.programada && <button type="button" className="rt-b s" onClick={() => acoes.data(x, true)}><CalendarClock size={14} />Programei</button>}
            {x.status === "gravada" && <button type="button" className="rt-b p s" disabled={ocupado} onClick={() => acoes.mover(x, "publicada")}><Check size={14} />Já postei</button>}
          </span>
        )}
      </motion.div>
    );
  };

  const descartadas = visiveis.filter((p) => p.status === "descartada").sort((a, b) => (b.publicada_em ?? b.publicar_em ?? "").localeCompare(a.publicada_em ?? a.publicar_em ?? ""));

  return (
    <div className="rt-kb-wrap">
      <div className="rt-kb-sel" role="tablist" aria-label="Colunas">
        {COLUNAS.map((c) => { const n = visiveis.filter((p) => p.status === c.st).length; return <button key={c.st} type="button" role="tab" aria-selected={coluna === c.st} className={`rt-chip${coluna === c.st ? " on" : ""}`} onClick={() => irPara(c.st)}>{c.nome}<span>{n}</span></button>; })}
      </div>
      <div ref={trilho} className="rt-kb">
        {COLUNAS.map((c) => {
          const lista = visiveis.filter((p) => p.status === c.st).slice().sort((a, b) => (c.st === "publicada" ? (b.publicada_em ?? "").localeCompare(a.publicada_em ?? "") : (a.publicar_em ?? "9").localeCompare(b.publicar_em ?? "9"))).slice(0, c.st === "publicada" ? 24 : 60);
          const alvo = arrastando ? podeMover(arrastando.status, c.st) : false;
          return (
            <section key={c.st} className={`rt-cartao rt-col${sobre === c.st && alvo ? " sobre" : ""}${arrastando && !alvo ? " nao" : ""}`} aria-label={c.nome}
              onDragOver={(e) => { if (alvo) { e.preventDefault(); setSobre(c.st); } }}
              onDragLeave={() => setSobre((s) => (s === c.st ? null : s))}
              onDrop={(e) => { e.preventDefault(); soltar(c.st); }}>
              <h3><b>{c.nome}</b><span>{lista.length}</span></h3>
              <p className="rt-col-dica">{c.dica}</p>
              <div className="rt-pilha">
                {lista.length === 0 && (c.st === "sugerida"
                  ? <div className="rt-vazio"><Package size={22} aria-hidden /><b>Canteiro vazio</b>Próxima entrega: segunda, 6h45.<div className="rt-kacoes"><button type="button" className="rt-b s" disabled={ocupado} onClick={acoes.adiantar}><Truck size={14} />Adiantar entrega</button><button type="button" className="rt-b s" onClick={acoes.canteiro}>Ver na Torre</button></div></div>
                  : <div className="rt-vazio">{c.st === "pronta" ? "Nada na fila. Use uma ideia do canteiro." : c.st === "gravada" ? "Nada gravado ainda." : "Nada no ar nesta semana."}</div>)}
                {lista.map(carta)}
              </div>
            </section>
          );
        })}
      </div>
      {descartadas.length > 0 && <details className="rt-grupo rt-desc"><summary className="cursor-pointer text-base font-semibold text-[var(--text-title)]">Descartadas ({descartadas.length}) <span className="rt-suave text-sm font-normal">· o agente aprende com o motivo</span></summary><div className="rt-mesa mini mt-3">{descartadas.slice(0, 40).map(carta)}</div></details>}
    </div>
  );
}
