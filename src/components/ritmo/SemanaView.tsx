"use client";

// A aba Semana: o que já foi postado, o que está marcado e o que falta, dia a dia, com o andar da semana em 3D ao lado.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eye, Heart, Loader2, MessageCircle, Play, Plus } from "lucide-react";
import { semanaDe, type Pauta, type TipoPauta } from "@/lib/ritmo/regras";
import { inicioDaSemana, PECAS, pecasDe } from "@/lib/ritmo/torre";
import { quando } from "./api";
import "./torre/torre.css";

type Andar = { solta(): void; dados: (estados: number[], extra: boolean) => void; pulsa: (i: number) => void; pinta: () => void; mede: () => void; vai: () => void };
type Semana = { w: number; s: number; x: number[] };
type Torre = { semanas: Semana[]; n: number; vaga: { w: number; k: number } | null; comentarios: number };
export type PostNumeros = { t: string; tipo: "reel" | "carrossel" | "foto"; curtidas: number; comentarios: number; views: number; legenda: string | null; link: string | null };
type Item = { id: string; tipo: TipoPauta; titulo: string; st: "pronta" | "gravada" | "publicada"; em: Date | null; link: string | null; met?: { curtidas: number; comentarios: number; views: number }; pautaId?: string; ig: boolean };

const PART = PECAS.map((q) => q.nome);
const FUSO = { timeZone: "America/Fortaleza" } as const;
const DIA = 86_400_000;
const dm = (d: Date) => d.toLocaleDateString("pt-BR", { ...FUSO, day: "numeric", month: "long" });
const diaKey = (d: Date) => d.toLocaleDateString("en-CA", FUSO);
const hora = (d: Date) => { const [h, m] = d.toLocaleTimeString("pt-BR", { ...FUSO, hour: "2-digit", minute: "2-digit" }).split(":"); return `${Number(h)}h${m === "00" ? "" : m}`; };
const fmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1).replace(".", ",")} mil` : String(n));
const pl = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;
const SEM = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const PASSO = { pronta: 2, gravada: 3, publicada: 4 } as const;

export function SemanaView({ pautas, posts, onAbrir, onGravar, onCanteiro, onNova }: { pautas: Pauta[]; posts: PostNumeros[]; onAbrir: (id: string) => void; onGravar: (p: Pauta) => void; onCanteiro: () => void; onNova: () => void }) {
  const [torre, setTorre] = useState<Torre | null>(null);
  const [falhou, setFalhou] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const rots = useRef<HTMLDivElement>(null);
  const andar = useRef<Andar | null>(null);

  const carregar = useCallback(async () => {
    setFalhou(false);
    try { const r = await fetch("/api/ritmo/torre"); if (!r.ok) throw new Error(); setTorre((await r.json()) as Torre); }
    catch { setFalhou(true); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  useEffect(() => {
    const canvas = cv.current;
    if (!canvas || andar.current) return;
    let vivo = true, obs: MutationObserver | null = null;
    void import("./torre/cena.js").then((m) => {
      if (!vivo || !cv.current) return;
      const o = (m as { fazAndar: (c: HTMLCanvasElement, ui: unknown) => unknown }).fazAndar(cv.current, { escuro: () => !document.documentElement.classList.contains("light"), ativo: () => true, rots: rots.current, rotulos: PART.flatMap((p) => [p, ""]) }) as Andar;
      andar.current = o; o.mede();
      obs = new MutationObserver(() => o.pinta());
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    });
    return () => { vivo = false; obs?.disconnect(); andar.current?.solta(); andar.current = null; };
  }, []);

  const agora = new Date();
  const { inicio, fim } = semanaDe(agora);
  const n = torre?.n ?? 0;
  const f = torre && n >= 1 && n <= 52 ? torre.semanas[n - 1] : null;
  const sextos = f ? f.x.map((e) => (f.s === 7 ? 7 : e)) : [0, 0, 0, 0, 0, 0];
  const estados = pecasDe(sextos);
  const extra = f?.s === 6;
  useEffect(() => { if (torre && andar.current) andar.current.dados(sextos, !!extra); }, [torre]); // eslint-disable-line react-hooks/exhaustive-deps

  // As peças da semana: pautas publicadas ou marcadas para esta semana, mais posts feitos direto no Instagram.
  const dentro = (d: Date | null) => !!d && d >= inicio && d < fim;
  const itens = useMemo<Item[]>(() => {
    const porLink = new Map(posts.filter((p) => p.link).map((p) => [p.link as string, p]));
    const lista: Item[] = [];
    const ligados = new Set<string>();
    for (const p of pautas) {
      if (p.tipo === "stories") continue;
      const em = p.status === "publicada" ? (p.publicada_em ? new Date(p.publicada_em) : null) : p.status === "pronta" || p.status === "gravada" ? (p.publicar_em ? new Date(p.publicar_em) : null) : null;
      if (p.status === "publicada" ? !dentro(em) : !(p.status === "pronta" || p.status === "gravada") || (em && !dentro(em))) continue;
      const ig = p.ig_permalink ? porLink.get(p.ig_permalink) : undefined;
      if (p.ig_permalink) ligados.add(p.ig_permalink);
      lista.push({ id: p.id, pautaId: p.id, tipo: p.tipo, titulo: p.titulo, st: p.status as Item["st"], em, link: p.ig_permalink, met: ig ? { curtidas: ig.curtidas, comentarios: ig.comentarios, views: ig.views } : undefined, ig: false });
    }
    for (const q of posts) {
      if (q.tipo === "foto" || (q.link && ligados.has(q.link))) continue;
      const em = new Date(q.t);
      if (!dentro(em)) continue;
      lista.push({ id: `ig-${q.link ?? q.t}`, tipo: q.tipo, titulo: (q.legenda ?? "").split("\n")[0].slice(0, 70) || (q.tipo === "reel" ? "Reel no Instagram" : "Carrossel no Instagram"), st: "publicada", em, link: q.link, met: { curtidas: q.curtidas, comentarios: q.comentarios, views: q.views }, ig: true });
    }
    return lista.sort((a, b) => (a.em?.getTime() ?? 9e15) - (b.em?.getTime() ?? 9e15));
  }, [pautas, posts, inicio.getTime(), fim.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps

  const noAr = itens.filter((i) => i.st === "publicada");
  const reelsAr = noAr.filter((i) => i.tipo === "reel").length, carAr = noAr.filter((i) => i.tipo === "carrossel").length;
  const faltam = [Math.max(0, 2 - reelsAr), Math.max(0, 1 - carAr)];
  const bateu = faltam[0] === 0 && faltam[1] === 0;
  const views = noAr.reduce((s, i) => s + (i.met?.views ?? 0), 0);
  const hoje = diaKey(agora), domingo = SEM[(new Date(agora.toLocaleString("en-US", FUSO)).getDay() + 6) % 7] === "dom";
  const dias = Array.from({ length: 7 }, (_, i) => new Date(inicio.getTime() + i * DIA));
  const semDia = itens.filter((i) => !i.em);

  // Próxima semana: o que já está marcado e as vagas que faltam.
  const prox = pautas.filter((p) => (p.status === "pronta" || p.status === "gravada") && p.publicar_em && new Date(p.publicar_em) >= fim && new Date(p.publicar_em) < new Date(fim.getTime() + 7 * DIA));
  const vagasProx = [["reel", 2], ["carrossel", 1]].flatMap(([t, m]) => Array.from({ length: Math.max(0, (m as number) - prox.filter((p) => p.tipo === t).length) }, () => t as TipoPauta));
  const proxIni = fim, proxFim = new Date(fim.getTime() + 6 * DIA);

  const frase = !f ? (n === 0 ? "A fundação está pronta. O 1º andar começa com o primeiro post." : "2027 completo.") :
    bateu ? (extra || noAr.length > 3 ? "Meta batida e terraço aberto." : domingo ? "Meta batida. O andar acende à meia-noite." : "Meta batida. O que vier agora é terraço.") :
    "Até domingo: " + [faltam[0] ? pl(faltam[0], "reel", "reels") : "", faltam[1] ? pl(faltam[1], "carrossel", "carrosséis") : ""].filter(Boolean).join(" e ") + ".";

  const linha = (i: Item) => (
    <div key={i.id} className={`sm-item${i.pautaId ? " toca" : ""}`} role={i.pautaId ? "button" : undefined} tabIndex={i.pautaId ? 0 : undefined} onClick={() => i.pautaId && onAbrir(i.pautaId)} onKeyDown={(e) => { if (i.pautaId && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onAbrir(i.pautaId); } }}>
      <i className={`sm-ic ${i.tipo}`}>{i.tipo === "reel" ? "R" : i.tipo === "frase" ? "F" : "C"}</i>
      <div className="min-w-0">
        <b>{i.titulo}</b>
        <small>{i.st === "publicada" ? `No ar ${i.em ? quando(i.em.toISOString()).toLowerCase() : ""}` : i.st === "gravada" ? `Gravada · postar ${i.em ? quando(i.em.toISOString()).toLowerCase() : "sem dia"}` : `Na fila · ${i.em ? quando(i.em.toISOString()).toLowerCase() : "sem dia"}`}{i.ig ? " · direto no Instagram" : ""}{i.met ? <span className="sm-met"><Heart size={11} />{fmt(i.met.curtidas)}<MessageCircle size={11} />{fmt(i.met.comentarios)}{i.met.views > 0 && <><Eye size={11} />{fmt(i.met.views)}</>}</span> : null}</small>
      </div>
      <span className="sm-passos" title="Ideia · Na fila · Gravada · No ar" aria-label={`Passo ${PASSO[i.st]} de 4`}>{[1, 2, 3, 4].map((p) => <i key={p} className={p <= PASSO[i.st] ? (PASSO[i.st] === 4 ? "on" : "meio") : ""} />)}</span>
    </div>
  );

  return (
    <div className="rt-cores sm2">
      <div className="sm2-esq">
      <section className="rt-cartao sm2-cal" aria-label="A semana dia a dia">
        <header className="sm2-cab">
          <div>
            <h2>{f ? `${f.w}º andar · ${dm(inicio)} a ${dm(new Date(fim.getTime() - DIA))}` : n === 0 ? "Antes do 1º andar" : "Ano fechado"}</h2>
            <p className="rt-suave">{frase}</p>
          </div>
          <span className={`rt-tag ${bateu ? "ok" : noAr.length ? "warn" : ""}`}>{bateu ? "META BATIDA" : `${noAr.length} DE 3`}</span>
        </header>
        <div className="sm2-dias">
          {dias.map((d, k) => {
            const key = diaKey(d), passado = key < hoje, ehHoje = key === hoje;
            const doDia = itens.filter((i) => i.em && diaKey(i.em) === key);
            return (
              <div key={key} className={`sm2-dia${ehHoje ? " hoje" : passado ? " passado" : ""}`}>
                <h4><span>{SEM[k]}</span><b>{d.toLocaleDateString("pt-BR", { ...FUSO, day: "numeric" })}</b>{ehHoje && <em>hoje</em>}</h4>
                <div className="sm2-evs">
                  {doDia.map((i) => (
                    <button key={i.id} type="button" className={`sm2-ev ${i.tipo} ${i.st}`} onClick={() => (i.pautaId ? onAbrir(i.pautaId) : i.link && window.open(i.link, "_blank", "noopener"))}>
                      <b>{i.titulo}</b>
                      <small>{i.st === "publicada" ? `${i.tipo} · ${i.em ? hora(i.em) : ""}${i.met?.views ? ` · ${fmt(i.met.views)} views` : ""}` : i.st === "gravada" ? `${i.tipo} · gravada · ${i.em ? hora(i.em) : ""}` : `${i.tipo} · na fila · ${i.em ? hora(i.em) : ""}`}</small>
                    </button>
                  ))}
                  {ehHoje && !bateu && <button type="button" className="sm2-ev vaga" onClick={onCanteiro}><Plus size={13} />vaga livre<small>{faltam[0] ? pl(faltam[0], "reel", "reels") : ""}{faltam[0] && faltam[1] ? " e " : ""}{faltam[1] ? pl(faltam[1], "carrossel", "carrosséis") : ""} até domingo</small></button>}
                  {!doDia.length && !ehHoje && <span className="sm2-nada">{passado ? "—" : ""}</span>}
                </div>
              </div>
            );
          })}
        </div>
        {semDia.length > 0 && <p className="sm2-semdia">Sem dia marcado: {semDia.map((i) => <button key={i.id} type="button" className="rt-link" onClick={() => i.pautaId && onAbrir(i.pautaId)}>{i.titulo}</button>)}. Marque o dia na carta pra aparecer no calendário.</p>}
        <div className="sm2-kpis">
          <div className="sm2-kpi"><b>{noAr.length} <span>/ 3</span></b><small>{noAr.length > 3 ? `posts no ar · ${noAr.length - 3} acima da meta` : "posts no ar na semana"}</small></div>
          <div className="sm2-kpi"><b>{torre ? torre.comentarios : "–"}</b><small>comentários na semana (gente na praça)</small></div>
          <div className="sm2-kpi"><b>{fmt(views)}</b><small>views dos posts da semana</small></div>
        </div>
      </section>
        <section className="rt-cartao sm2-lista" aria-label="Selecionadas e no ar">
          <header className="sm2-cab"><h2>Selecionadas e no ar</h2><small className="rt-suave">status de cada peça</small></header>
          {itens.length === 0 && <p className="rt-suave sm2-nada-l">Nada selecionado pra esta semana ainda. <button type="button" className="rt-link" onClick={onCanteiro}>Escolher no canteiro</button></p>}
          {itens.map(linha)}
        </section>

      </div>

      <div className="sm2-lado">
        <section className="rt-cartao sm-pla sm2-pla" aria-label="O andar da semana em 3D">
          <canvas ref={cv} className="sm-canvas" aria-label="O andar da semana em 3D, dividido em três peças" />
          <div ref={rots} className="sm-rots" aria-hidden />
          {!torre && <div className="tv-carregando">{falhou ? <button type="button" className="rt-b" onClick={() => void carregar()}>Tentar de novo</button> : <Loader2 className="animate-spin text-[var(--muted-foreground)]" />}</div>}
          <header className="sm-cab"><p className="tv-k">O andar desta semana</p><h2>{extra ? "Terraço com jardim" : noAr.length >= 3 ? "Andar aceso" : `${Math.min(3, noAr.length)} de 3 peças no ar`}</h2></header>
          <div className="sm2-pecas">{PART.map((p, i) => <button key={p} type="button" className={`sm2-peca s${estados[i] === 4 ? 5 : estados[i]}`} onClick={() => andar.current?.pulsa(i * 2)}>{p}</button>)}</div>
        </section>

        <section className="rt-cartao sm2-lista" aria-label="Próxima semana">
          <header className="sm2-cab"><h2>Próxima semana</h2><small className="rt-suave">{f ? `${f.w + 1}º andar · ` : ""}{dm(proxIni)} a {dm(proxFim)}</small></header>
          {prox.map((p) => (
            <div key={p.id} className="sm-item toca" role="button" tabIndex={0} onClick={() => onAbrir(p.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onAbrir(p.id); } }}>
              <i className={`sm-ic ${p.tipo}`}>{p.tipo === "reel" ? "R" : p.tipo === "frase" ? "F" : "C"}</i>
              <div className="min-w-0"><b>{p.titulo}</b><small>{p.status === "gravada" ? "Gravada" : "Na fila"} · postar {quando(p.publicar_em).toLowerCase()}{p.segundos ? ` · ${p.segundos} s` : ""}</small></div>
              {p.status === "pronta" && p.tipo === "reel" ? <button type="button" className="rt-b p s" onClick={(e) => { e.stopPropagation(); onGravar(p); }}><Play size={14} />Gravar</button> : <span />}
            </div>
          ))}
          {vagasProx.map((t, k) => (
            <div key={`${t}${k}`} className="sm-item vaga">
              <i className="sm-ic">{t === "reel" ? "R" : "C"}</i>
              <div className="min-w-0"><b>{t === "reel" ? `Reel ${prox.filter((p) => p.tipo === "reel").length + k + 1} sem pauta` : "Carrossel sem pauta"}</b><small>A rodada de segunda traz 8 ideias às 6h45</small></div>
              <button type="button" className="rt-b s" onClick={onNova}>Criar</button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
