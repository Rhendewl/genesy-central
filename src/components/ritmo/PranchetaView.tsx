"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Loader2, NotebookPen, PencilLine, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { faixaDoReel, palavrasDe, PALAVRAS_POR_SEGUNDO, prontaPraFila, type ParteDaPlanta, type Planta } from "@/lib/ritmo/prancheta";
import type { Pauta } from "@/lib/ritmo/regras";
import "./prancheta.css";

const NOME = { reel: "Reel", carrossel: "Carrossel", frase: "Frase" } as const;
type Tipo = keyof typeof NOME;
interface Aberta { planta: Planta; partes: ParteDaPlanta[]; textos: string[]; headline: string }

/** O vidro do editor (backdrop-filter) prende os filhos "fixed" ao próprio scroll: a cápsula e o botão
 *  saem dele. No celular a cápsula vai pro topo fixo, ao lado do nome do módulo; no computador, embaixo à esquerda. */
function useAlvoDaCapsula() {
  const [alvo, setAlvo] = useState<{ el: HTMLElement; topo: boolean } | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const achar = () => { const slot = mq.matches ? document.getElementById("topo-celular-slot") : null; setAlvo(slot ? { el: slot, topo: true } : { el: document.body, topo: false }); };
    achar();
    mq.addEventListener("change", achar);
    return () => mq.removeEventListener("change", achar);
  }, []);
  return alvo;
}
const Fora = ({ children }: { children: ReactNode }) => {
  const [pronto, setPronto] = useState(false);
  useEffect(() => setPronto(true), []);
  return pronto ? createPortal(children, document.body) : null;
};

const pedir = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const r = await fetch(url, { cache: "no-store", ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? "Não foi possível concluir");
  return j as T;
};
const diaDaVaga = (iso: string | null) => (iso ? new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Fortaleza" }).format(new Date(iso)) : "sem dia marcado");

function renumerar(partes: ParteDaPlanta[], tipo: Tipo): ParteDaPlanta[] {
  if (tipo !== "carrossel") return partes;
  return partes.map((p, i) => ({ ...p, sub: `slide ${i + 1}${i === partes.length - 1 ? " · CTA" : ""}` }));
}

export function PranchetaView({ pautas, abrirPauta, onAberta, onFila }: { pautas: Pauta[]; abrirPauta: string | null; onAberta: () => void; onFila: (p: Pauta, verKanban: boolean) => void }) {
  const [plantas, setPlantas] = useState<Planta[] | null>(null);
  const [semTabela, setSemTabela] = useState(false);
  const [filtro, setFiltro] = useState<"todos" | Tipo>("todos");
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<"" | "salvando" | "salvo">("");
  const [enviando, setEnviando] = useState(false);
  const [feita, setFeita] = useState<Pauta | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const carregar = useCallback(async () => {
    try { const j = await pedir<{ plantas: Planta[]; semTabela?: boolean }>("/api/ritmo/plantas"); setPlantas(j.plantas); setSemTabela(Boolean(j.semTabela)); }
    catch (e) { setPlantas([]); toast.error(e instanceof Error ? e.message : "Não foi possível carregar a prancheta"); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const abrir = useCallback((pl: Planta) => {
    const partes = renumerar(pl.rascunho?.partes?.length ? pl.rascunho.partes : pl.partes, pl.tipo);
    setAberta({ planta: pl, partes, textos: partes.map((_, i) => pl.rascunho?.textos?.[i] ?? ""), headline: pl.rascunho?.headline || pl.headline });
    setSalvo(pl.rascunho ? "salvo" : "");
  }, []);

  const reescrever = useCallback(async (id: string) => {
    setAbrindo(id);
    try { const j = await pedir<{ planta: Planta }>("/api/ritmo/plantas", { method: "POST", body: JSON.stringify({ pauta_id: id }) }); abrir(j.planta); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível abrir"); }
    finally { setAbrindo(null); }
  }, [abrir]);

  useEffect(() => { if (abrirPauta) { void reescrever(abrirPauta); onAberta(); } }, [abrirPauta, reescrever, onAberta]);

  // Rascunho salvo sozinho, um pouco depois de parar de digitar.
  const salvar = useCallback((a: Aberta) => {
    if (timer.current) clearTimeout(timer.current);
    setSalvo("salvando");
    timer.current = setTimeout(async () => {
      try {
        await pedir(`/api/ritmo/plantas/${a.planta.id}`, { method: "PATCH", body: JSON.stringify({ rascunho: { headline: a.headline, textos: a.textos, partes: a.partes } }) });
        setSalvo("salvo");
        setPlantas((l) => l?.map((x) => (x.id === a.planta.id ? { ...x, rascunho: { headline: a.headline, textos: a.textos, partes: a.partes } } : x)) ?? l);
      } catch { setSalvo(""); }
    }, 900);
  }, []);
  const mudar = (fn: (a: Aberta) => Aberta) => setAberta((a) => { if (!a) return a; const n = fn(a); salvar(n); return n; });

  const fechar = () => { setAberta(null); void carregar(); };
  useEffect(() => {
    if (!aberta) return;
    const t = (e: KeyboardEvent) => { if (e.key === "Escape" && !feita) fechar(); };
    window.addEventListener("keydown", t);
    document.documentElement.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", t); document.documentElement.style.overflow = ""; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta?.planta.id, feita]);

  const maisSlide = () => mudar((a) => {
    const fim = a.partes.length - 1;
    const partes = [...a.partes]; const textos = [...a.textos];
    partes.splice(fim, 0, { rot: "Slide extra", guia: "Aprofunde um ponto, traga um exemplo seu ou uma objeção que você ouve. Termine puxando o próximo.", novo: true });
    textos.splice(fim, 0, "");
    setTimeout(() => document.getElementById(`pr-t${fim}`)?.focus(), 60);
    return { ...a, partes: renumerar(partes, a.planta.tipo), textos };
  });
  const tirar = (i: number) => mudar((a) => ({ ...a, partes: renumerar(a.partes.filter((_, j) => j !== i), a.planta.tipo), textos: a.textos.filter((_, j) => j !== i) }));

  const paraFila = async () => {
    if (!aberta) return;
    setEnviando(true);
    try {
      if (timer.current) clearTimeout(timer.current);
      const j = await pedir<{ pauta: Pauta }>(`/api/ritmo/plantas/${aberta.planta.id}/fila`, { method: "POST", body: JSON.stringify({ headline: aberta.headline, textos: aberta.textos }) });
      setFeita(j.pauta);
      setPlantas((l) => l?.filter((x) => x.id !== aberta.planta.id) ?? l);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível adicionar"); }
    finally { setEnviando(false); }
  };

  const caixotes = useMemo(() => pautas.filter((p) => p.status === "sugerida" && p.tipo !== "stories"), [pautas]);
  const novas = (plantas ?? []).filter((p) => p.origem === "claude");
  const passa = (t: string) => filtro === "todos" || t === filtro;

  return (
    <div className="pr">
      <div className="pr-intro"><h2>Prancheta</h2><p>Ideias em planta, só com headline e tese. Escolha uma e escreva com as suas palavras; quando terminar, ela entra na fila.</p></div>
      <div className="rt-barra">
        {(["todos", "reel", "carrossel", "frase"] as const).map((t) => <button key={t} type="button" className={`rt-chip${filtro === t ? " on" : ""}`} aria-pressed={filtro === t} onClick={() => setFiltro(t)}>{t === "todos" ? "Todas" : t === "reel" ? "Reels" : t === "carrossel" ? "Carrosséis" : "Frases"}</button>)}
      </div>

      <div className="pr-sec"><h3>Plantas novas</h3><small>{plantas ? `${novas.filter((p) => passa(p.tipo)).length} ideias` : ""}</small></div>
      {!plantas ? <div className="pr-vazio"><Loader2 className="animate-spin" /></div>
        : novas.filter((p) => passa(p.tipo)).length === 0 ? <div className="pr-vazio rt-cartao"><PencilLine size={22} /><b>{semTabela ? "A Prancheta ainda está sendo instalada." : "Nenhuma planta nova por enquanto."}</b><span>A rodada de segunda, 6h45, traz 6 plantas novas: 3 reels, 2 carrosséis e 1 frase.</span></div>
        : <div className="pr-grade">{novas.filter((p) => passa(p.tipo)).map((p) => (
          <button key={p.id} type="button" className={`pr-planta ${p.tipo}`} onClick={() => abrir(p)}>
            <span className="pr-tipo">{NOME[p.tipo]}{p.rascunho ? <em>rascunho</em> : null}</span>
            <b>{p.headline}</b><span className="pr-tese">{p.tese}</span>
            <span className="pr-ir">{p.rascunho ? "Continuar escrevendo" : "Escrever com minhas palavras"}<small>{p.tipo === "carrossel" ? `${p.partes.length} slides` : p.tipo === "reel" ? `${p.partes.length} partes` : "frase e legenda"}</small></span>
          </button>))}</div>}

      <div className="pr-sec"><h3>Dos caixotes</h3><small>ideias já escritas, pra você dizer do seu jeito</small></div>
      {caixotes.filter((p) => passa(p.tipo)).length === 0 ? <p className="rt-suave pr-nota">Nenhuma ideia no canteiro agora.</p>
        : <div className="pr-grade">{caixotes.filter((p) => passa(p.tipo)).map((p) => {
          const rasc = plantas?.find((x) => x.origem === "caixote" && x.pauta_id === p.id && x.rascunho);
          return (
            <button key={p.id} type="button" className={`pr-planta cx ${p.tipo}`} onClick={() => void reescrever(p.id)} disabled={abrindo === p.id}>
              <span className="pr-tipo">{NOME[p.tipo as Tipo]}<em className="cx">do canteiro</em>{rasc ? <em>rascunho</em> : null}</span>
              <b>{p.titulo}</b><span className="pr-tese">{p.porque}</span>
              <span className="pr-ir">{abrindo === p.id ? <Loader2 size={15} className="animate-spin" /> : rasc ? "Continuar reescrevendo" : "Reescrever do meu jeito"}</span>
            </button>);
        })}</div>}

      <AnimatePresence>
        {aberta && <Editor key={aberta.planta.id} a={aberta} salvo={salvo} enviando={enviando} onFechar={fechar} onMudar={mudar} onMais={maisSlide} onTirar={tirar} onFila={() => void paraFila()} />}
      </AnimatePresence>
      <AnimatePresence>
        {feita && aberta && (
          <motion.div className="rt-sobre" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.section className="rt-cartao pr-feita" role="dialog" aria-modal="true" aria-label="Pauta na fila" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}>
              <h3>Entrou na fila</h3>
              <p>“{feita.titulo}” ficou pra {diaDaVaga(feita.publicar_em)}. O que você escreveu virou o roteiro{feita.tipo === "reel" ? " do teleprompter" : ""}.</p>
              <div className="pr-kb" aria-hidden="true">
                {["No canteiro", "Na fila", "Gravadas", "No ar"].map((c, i) => <div key={c}><h4>{c}</h4>{i === 1 ? <motion.span className={`pr-kn ${feita.tipo}`} initial={{ y: -36, rotate: -6, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.15 }}>{feita.titulo}</motion.span> : null}<i /><i /></div>)}
              </div>
              <div className="pr-bts">
                <button type="button" className="rt-b" onClick={() => { const p = feita; setFeita(null); setAberta(null); void carregar(); onFila(p, false); }}>Escrever outra</button>
                <button type="button" className="rt-b p" onClick={() => { const p = feita; setFeita(null); setAberta(null); onFila(p, true); }}>Ver no Kanban</button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Editor({ a, salvo, enviando, onFechar, onMudar, onMais, onTirar, onFila }: { a: Aberta; salvo: string; enviando: boolean; onFechar: () => void; onMudar: (fn: (a: Aberta) => Aberta) => void; onMais: () => void; onTirar: (i: number) => void; onFila: () => void }) {
  const { planta: pl, partes, textos } = a;
  const cx = pl.origem === "caixote";
  const hl = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const h = hl.current; if (h) { h.style.height = "auto"; h.style.height = `${h.scrollHeight}px`; } }, [a.headline]);
  const total = textos.reduce((s, t) => s + palavrasDe(t), 0);
  const seg = Math.round(total / PALAVRAS_POR_SEGUNDO);
  const cheios = textos.filter((t) => t.trim()).length;
  let valor: string, legenda: string, frac: number, cor = "#34c477";
  if (pl.tipo === "reel") {
    const f = faixaDoReel(seg);
    valor = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`;
    legenda = f === "vazio" ? "tempo do vídeo" : f === "curto" ? "curto · ideal 30 a 45 s" : f === "ok" ? `no ponto · ${total} palavras` : `longo · corte ${Math.ceil(total - 45 * PALAVRAS_POR_SEGUNDO)} palavras`;
    frac = Math.min(1, seg / 45); cor = f === "longo" ? "#ff6f59" : f === "curto" ? "#e0a23a" : "#34c477";
  } else if (pl.tipo === "carrossel") {
    valor = `${cheios}/${partes.length}`; legenda = `slides · ${total} palavras`; frac = cheios / partes.length;
  } else {
    const n = palavrasDe(textos[0] ?? ""); valor = `${n}/20`; legenda = "palavras na frase"; frac = Math.min(1, n / 20); cor = n > 20 ? "#ff6f59" : "#e0a23a";
  }
  const escreve = (i: number, v: string) => onMudar((x) => ({ ...x, textos: x.textos.map((t, j) => (j === i ? v : t)) }));
  const usarCta = (i: number, c: string) => onMudar((x) => ({ ...x, textos: x.textos.map((t, j) => (j === i ? (t.trim() ? `${t.trim()} ${c}` : c) : t)) }));
  const ultimo = partes.length - 1;
  const alvo = useAlvoDaCapsula();
  const capsula = (
    <div className={`pr-cap${alvo?.topo ? " no-topo" : ""}`} aria-live="polite" title={`${valor} ${legenda}`}>
      <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" className="f" /><circle cx="18" cy="18" r="15" className="v" style={{ strokeDashoffset: 94.25 * (1 - frac), stroke: cor }} transform="rotate(-90 18 18)" /></svg>
      <div><b>{valor}</b><small>{legenda}</small></div>
    </div>
  );

  return (<>
    <motion.div className="pr-ed" role="dialog" aria-modal="true" aria-label={`Escrever: ${a.headline}`} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
      <div className="pr-ed-w">
        <div className="pr-ed-top">
          <button type="button" className="rt-b s" onClick={onFechar}><ArrowLeft size={15} />Prancheta</button>
          <span className="pr-salvo">{salvo === "salvando" ? "Salvando…" : salvo === "salvo" ? "Rascunho salvo" : ""}</span>
          <span className={`pr-tipo ${pl.tipo}`}>{NOME[pl.tipo]}{cx ? " · do canteiro" : ""}</span>
        </div>
        <textarea ref={hl} className="pr-hl" rows={1} value={a.headline} aria-label="Headline" onChange={(e) => onMudar((x) => ({ ...x, headline: e.target.value }))} />
        {pl.tese && <div className="pr-tesebox"><b>{cx ? "POR QUE AGORA" : "TESE"}</b><span>{pl.tese}</span></div>}
        <div className="pr-cols" aria-hidden="true"><span>{cx ? "Como estava" : "O que abordar e como"}</span><span>Com as suas palavras</span></div>
        {partes.map((p, i) => {
          const n = palavrasDe(textos[i] ?? "");
          const ctaAqui = i === ultimo && pl.ctas.length > 0 && pl.tipo !== "frase";
          return (
            <section key={`${i}-${p.rot}`} className="pr-parte rt-cartao">
              <div className="pr-guia">
                <div className="pr-rot">{p.rot}{p.sub ? <em>{p.sub}</em> : null}</div>
                {cx ? <div className="pr-antes">{p.antes || "—"}</div> : <p>{p.guia}</p>}
                {ctaAqui && <div className="pr-ctas">{pl.ctas.map((c) => <button key={c} type="button" onClick={() => usarCta(i, c)}>{c}</button>)}</div>}
              </div>
              <div className="pr-campo">
                <textarea id={`pr-t${i}`} value={textos[i] ?? ""} onChange={(e) => escreve(i, e.target.value)} aria-label={`${p.rot}: com as suas palavras`}
                  placeholder={pl.tipo === "frase" ? (i === 0 ? "Escreva a sua frase" : "Escreva a legenda") : pl.tipo === "carrossel" ? "O texto deste slide, do seu jeito" : "Como você diria isso gravando"} />
                <div className="pr-meta">
                  <span>{n ? (pl.tipo === "reel" ? `${n} palavras · ≈ ${Math.round(n / PALAVRAS_POR_SEGUNDO)} s` : pl.tipo === "frase" && i === 0 ? `${n} de 20 palavras` : `${n} palavras${pl.tipo === "carrossel" && n > 40 ? " · longo pra um slide" : ""}`) : ""}</span>
                  {p.novo && <button type="button" onClick={() => onTirar(i)}><X size={13} />Tirar este slide</button>}
                </div>
                {pl.tipo === "frase" && i === 0 && <blockquote className="rt-caderno pr-caderno"><p>{textos[0] || "Sua frase aparece aqui, no caderno."}</p></blockquote>}
              </div>
            </section>
          );
        })}
        {pl.tipo === "carrossel" && <button type="button" className="pr-mais" onClick={onMais}><Plus size={17} />Adicionar slide</button>}
      </div>
    </motion.div>
    {alvo && createPortal(capsula, alvo.el)}
    <Fora><div className="pr-base"><button type="button" className="rt-b p" disabled={enviando || !prontaPraFila(pl.tipo, textos)} onClick={onFila}>{enviando ? <Loader2 size={16} className="animate-spin" /> : <NotebookPen size={16} />}Adicionar à fila</button></div></Fora>
  </>);
}
