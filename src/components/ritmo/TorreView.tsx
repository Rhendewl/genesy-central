"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, Info, Loader2, Package, Play, Plus, Truck } from "lucide-react";
import { domingoEmRisco, inicioDaSemana, PECAS, pecasDe, resumoDoAno, type SemanaTorre, type Trofeu, type Vaga } from "@/lib/ritmo/torre";
import { faltas, META, type Pauta } from "@/lib/ritmo/regras";
import { quando, ritmoApi, type Dados } from "./api";
import { fazTorre } from "./torre/cena.js";
import { fazCanteiro } from "./torre/canteiro.js";
import "./torre/torre.css";

export interface TorreDados { semanas: SemanaTorre[]; n: number; vaga: Vaga | null; comentarios: number; trofeus: Trofeu[] }

const PART = PECAS.map((q) => q.nome);
export const ESTADOS: Array<[string, string]> = [["Vazio", "Semana que ainda vem"], ["Ideia", "Ponto de luz: pauta sem data"], ["Planejado", "Contorno azul: tem dia marcado"], ["Pronto", "Vidro claro: gravado e editado"], ["No ar", "Vidro aceso: publicado"], ["Meta batida", "Andar inteiro aceso"], ["Acima da meta", "Terraço com jardim"], ["Semana perdida", "Andar técnico, escuro"]];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const dm = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", day: "numeric", month: "short" }).replace(".", "").replace(" de ", " de ");
const fimDa = (w: number) => new Date(inicioDaSemana(w).getTime() + 6 * 86_400_000);
const pl = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;
/** A próxima rodada do agente: segunda, 6h45, relógio de Fortaleza. */
function proximaEntrega(agora = new Date()): Date {
  const f = new Date(agora.toLocaleString("en-US", { timeZone: "America/Fortaleza" })), dif = agora.getTime() - f.getTime();
  for (let i = 0; i < 8; i++) { const q = new Date(f.getFullYear(), f.getMonth(), f.getDate() + i, 6, 45, 0, 0); if (q.getDay() === 1 && q.getTime() > f.getTime()) return new Date(q.getTime() + dif); }
  return agora;
}
const relogio = (ms: number) => { const h = Math.floor(ms / 36e5), m = Math.floor((ms % 36e5) / 6e4), sg = Math.floor((ms % 6e4) / 1e3); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${String(m).padStart(2, "0")}m ${String(sg).padStart(2, "0")}s`; };

interface Cena { solta(): void; foto?(w: number, h: number): string | null; canteiro(d: { pautas: Pauta[]; rodada: Dados["rodada"] }): void; focoCanteiro?(v: boolean): void; mede(): void; janela?(t: number, b: number): void; vai(): void; pinta(): void; dados(d: unknown): void; olha(w: number): void; filtra(k: number): void; zoom(v: boolean): void; ceu(h: number, ch: number, rap?: boolean): void; encaixa(w: number, k: number, meio: () => void, fim: () => void): void; perto?: boolean }

export interface PecaNova { tipo: Pauta["tipo"]; vez: number }

export function TorreView({ dados, destaque, pecaNova, onAbrirPauta, onAbrirIdeia, onAdiantar, onGravar, topo, onAvisos, onNova }: { topo?: React.ReactNode; onAvisos?: () => void; onNova?: () => void; dados: Dados; destaque: Pauta | null; pecaNova?: PecaNova | null; onAbrirPauta: () => void; onAbrirIdeia: (id: string) => void; onAdiantar: () => void; onGravar: () => void }) {
  const [torre, setTorre] = useState<TorreDados | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [sel, setSel] = useState(0); // 0 = cartão do andar fechado
  const [legenda, setLegenda] = useState(false);
  const [foco, setFoco] = useState(-1);
  const [perto, setPerto] = useState(false);
  const [focoCanteiro, setFocoCanteiro] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const pino = useRef<HTMLButtonElement>(null);
  const timer = useRef<HTMLDivElement>(null);
  const [falta, setFaltaMs] = useState(() => proximaEntrega().getTime() - Date.now());
  useEffect(() => { const t = setInterval(() => setFaltaMs(proximaEntrega().getTime() - Date.now()), 1000); return () => clearInterval(t); }, []);
  const cena = useRef<Cena | null>(null);
  const palco = useRef<HTMLDivElement>(null);
  const missao = useRef<HTMLElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const antes = useRef<TorreDados | null>(null);
  const encaixada = useRef(0); // a última peça nova já animada (pecaNova.vez)
  const vivo = useRef({ cartao: false, leg: false, perto: false, abre: onAbrirPauta, abreIdeia: onAbrirIdeia, adianta: onAdiantar });
  vivo.current.abre = onAbrirPauta; vivo.current.abreIdeia = onAbrirIdeia; vivo.current.adianta = onAdiantar;

  const carregar = useCallback(async () => {
    try { setTorre(await ritmoApi<TorreDados>("/torre")); setFalhou(false); }
    catch { setFalhou(true); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar, dados]);

  // A cena 3D nasce uma vez e vive no canvas.
  useEffect(() => {
    const canvas = cv.current;
    if (!canvas || cena.current) return;
    const ui = {
      escuro: () => !document.documentElement.classList.contains("light"),
      ativo: () => true,
      livre: () => !vivo.current.cartao && !vivo.current.leg,
      aoTocar: (w: number, ehVaga: boolean) => { if (ehVaga) vivo.current.abre(); else { setSel(w); setLegenda(false); } },
      pino: pino.current,
      bas: null,
    };
    const o = fazTorre(canvas, ui) as unknown as Cena;
    // O canteiro de ideias mora na mesma cena: caixotes, caminhão, timer e o botão de adiantar.
    fazCanteiro(o, {
      cv: canvas,
      timer: timer.current,
      hora: null,
      aoAbrir: (id: string) => vivo.current.abreIdeia(id),
      aoAdiantar: () => vivo.current.adianta(),
      apresentou: (id: string) => { void ritmoApi(`/rodadas/${id}`, "PATCH").catch(() => undefined); },
      livre: () => !vivo.current.cartao && !vivo.current.leg && !vivo.current.perto,
      aoFocar: (v: boolean) => setFocoCanteiro(v),
    });
    cena.current = o;
    const d0 = new Date();
    o.ceu(d0.getHours() + d0.getMinutes() / 60, 0, true);
    (o as unknown as { chao?: (t: string) => void }).chao?.("ruas");
    o.mede();
    canvas.dataset.pronta = ""; // já cobre o painel: o vidro de trás para de desfocar (torre.css)
    const tema = new MutationObserver(() => o.pinta());
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => { tema.disconnect(); cena.current = null; o.solta(); };
  }, []);

  // Os dados reais entram na cena; peça nova no ar chega pela grua.
  useEffect(() => {
    const o = cena.current;
    if (!o || !torre) return;
    const n = torre.n, atual = n >= 1 && n <= 52 ? torre.semanas[n - 1] : null;
    const c = dados.contagem;
    const bateu = c.reel >= META.reel && c.carrossel >= META.carrossel;
    const partes = torre.semanas.reduce((s, f) => s + (f.w < n ? Math.min(3, (f.p?.[0] ?? 0) + (f.p?.[1] ?? 0)) : f.w === n ? pecasDe(f.x).filter((k) => k === 4).length : 0), 0);
    const d = {
      semanas: torre.semanas, n, vaga: torre.vaga,
      obra: dados.pautas.some((p) => p.status === "pronta" || p.status === "gravada") || [atual, n < 52 ? torre.semanas[n] : null].some((f) => f && f.x.some((k) => k === 2 || k === 3)),
      pessoas: n === 0 ? 0 : Math.min(64, torre.comentarios + (bateu ? 14 : 0)),
      praca: n > 52 ? 1 : Math.max(0.6, Math.min(1, (2 + partes) / 15)), // a praça já nasce arborizada; os posts completam
    };
    const velho = antes.current;
    antes.current = torre;
    const vx = velho && velho.n === n && atual ? velho.semanas[n - 1].x : null;
    let nova = vx ? atual!.x.findIndex((k, i) => k === 4 && vx[i] !== 4) : -1;
    let anterior = velho?.semanas ?? null;
    // Postou em outra aba: a peça já chega no ar; a grua encaixa a última da categoria dela.
    if (nova < 0 && pecaNova && pecaNova.vez !== encaixada.current && atual) {
      const faixa = pecaNova.tipo === "reel" ? [0, 1, 2, 3] : pecaNova.tipo === "carrossel" ? [4, 5] : [];
      const k = [...faixa].reverse().find((i) => atual.x[i] === 4);
      if (k != null) { nova = k; const x = [...atual.x]; x[k] = 2; x[k ^ 1] = 2; anterior = torre.semanas.map((f) => (f.w === n ? { ...f, x } : f)); }
    }
    if (pecaNova) encaixada.current = pecaNova.vez;
    if (nova >= 0 && anterior) { o.dados({ ...d, semanas: anterior }); o.encaixa(n, nova, () => o.dados(d), () => undefined); }
    else o.dados(d);
    o.canteiro({ pautas: dados.pautas, rodada: dados.rodada });
  }, [torre, dados, pecaNova]);

  // Foto da torre pro card do Início: quando o progresso muda, a cena tira uma (de dia ou de noite, pela hora) e guarda.
  useEffect(() => {
    if (!torre || !cena.current?.foto) return;
    const h = new Date().getHours(), periodo = h >= 6 && h < 18 ? "dia" : "noite";
    const chave = JSON.stringify(["v7", torre.n, torre.semanas.slice(0, Math.min(52, torre.n + 1)).map((s) => [s.s, s.x.join("")])]);
    const k = `rt-foto-${periodo}`;
    try { if (localStorage.getItem(k) === chave) return; } catch { /* sem armazenamento: tira de novo */ }
    const t = setTimeout(async () => {
      if (document.hidden) return;
      const imagem = cena.current?.foto?.(886, 476);
      if (!imagem) return;
      try {
        const r = await fetch("/api/ritmo/foto", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ periodo, imagem }) });
        if (r.ok) localStorage.setItem(k, chave);
      } catch { /* tenta na próxima visita */ }
    }, 7000);
    return () => clearTimeout(t);
  }, [torre]);

  // Céu com a hora real do aparelho; no domingo com peça faltando, o tempo fecha.
  useEffect(() => {
    const o = cena.current;
    if (!o || !torre) return;
    const poe = (rap?: boolean) => {
      const d = new Date();
      o.ceu(d.getHours() + d.getMinutes() / 60, domingoEmRisco(new Date(), dados.contagem, torre.n) ? 0.45 : 0, rap);
    };
    poe(true);
    const t = setInterval(() => poe(), 60_000);
    return () => clearInterval(t);
  }, [torre, dados]);

  useEffect(() => { vivo.current.cartao = sel > 0; cena.current?.olha(sel > 0 ? sel : Math.min(Math.max(torre?.n ?? 1, 1), 52)); }, [sel, torre]);
  useEffect(() => { vivo.current.leg = legenda; cena.current?.pinta(); }, [legenda]);
  // Celular: a torre se enquadra no espaço livre entre a missão (em cima) e os botões (embaixo).
  useEffect(() => {
    const ajusta = () => {
      const o = cena.current, pal = palco.current;
      if (!o?.janela || !pal) return;
      if (window.innerWidth >= 768) { o.janela(0, 0); return; }
      const P = pal.getBoundingClientRect(), m = missao.current?.getBoundingClientRect(), b = base.current?.getBoundingClientRect();
      if (!P.height) return;
      o.janela(m ? Math.max(0, m.bottom - 38 - P.top) / P.height : 0, b ? Math.max(0, P.bottom - b.top + 10) / P.height : 0);
    };
    ajusta();
    const ro = new ResizeObserver(ajusta);
    [palco.current, missao.current, base.current].forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [torre]);
  useEffect(() => { vivo.current.perto = perto; }, [perto]);
  useEffect(() => { cena.current?.filtra(foco); }, [foco]);

  const n = torre?.n ?? 0;
  const caixotes = dados.pautas.filter((p) => p.status === "sugerida").length;
  const atual = torre && n >= 1 && n <= 52 ? torre.semanas[n - 1] : null;
  const faltam = faltas(dados.contagem);
  const resumo = torre ? resumoDoAno(torre.semanas, n) : null;
  const acesas = torre ? torre.semanas.filter((f) => f.w < n && (f.s === 5 || f.s === 6)).length : 0;
  const fechadaBateu = !faltam.length;
  const conta = (() => { const c = Array(8).fill(0) as number[]; torre?.semanas.forEach((f) => { if (f.s > 4) c[Math.min(f.s, 7)]++; else pecasDe(f.x).forEach((k) => { if (k) c[k]++; }); }); return c; })();

  const msK = n === 0 ? "A fundação está pronta" : n > 52 ? "2027 completo" : `${n}º andar, de ${dm(inicioDaSemana(n))} a ${dm(fimDa(n))}`;
  const msT = n > 52 ? `${acesas} andares acesos` : fechadaBateu ? "Meta batida" : `${faltam[0]?.startsWith("1 ") ? "Falta" : "Faltam"} ${faltam[0]} até domingo`;
  const msD = n === 0 ? "O 1º andar começa na segunda, sobre as 3 semanas cumpridas de 2026. Grave agora e chegue com a gaveta cheia."
    : n > 52 ? "O prédio está pronto."
    : fechadaBateu ? (() => { const fila = dados.pautas.filter((p) => p.status === "pronta" || p.status === "gravada"); const prox = fila.filter((p) => p.publicar_em && new Date(p.publicar_em) >= fimDa(n)); return `As 3 peças estão no ar. O ${n + 1}º andar começa segunda${prox.length ? `: ${pl(prox.length, "pauta já marcada", "pautas já marcadas")} (${prox.slice(0, 2).map((p) => quando(p.publicar_em).toLowerCase()).join(", ")})` : fila.length ? `, com ${pl(fila.length, "pauta na fila", "pautas na fila")} sem dia marcado` : " — a fila está vazia, escolha no canteiro"}.`; })()
    : (faltam.length > 1 ? `Depois, ${faltam.slice(1).join(" e ")}. ` : "") + (destaque
      ? destaque.status === "gravada" ? `${destaque.titulo} já está no gatilho: é só postar.` : `Pauta pronta: ${destaque.titulo}${destaque.segundos ? `, ${destaque.segundos} segundos` : ""}.`
      : "Sem pauta na fila. Peça ideias ou crie uma.");

  const semanaDe = (w: number) => { const a = inicioDaSemana(w).getTime(), b = a + 7 * 86_400_000; return (p: Pauta) => { const t = p.status === "publicada" ? p.publicada_em : p.publicar_em; return !!t && Date.parse(t) >= a && Date.parse(t) < b; }; };
  const daSemana = (w: number) => dados.pautas.filter((p) => (p.tipo === "reel" || p.tipo === "carrossel") && p.status !== "descartada" && p.status !== "sugerida" && semanaDe(w)(p)).sort((a, b) => (a.publicada_em ?? a.publicar_em ?? "").localeCompare(b.publicada_em ?? b.publicar_em ?? ""));
  const pecaPauta = (i: number): Pauta | null => { if (n < 1 || n > 52) return null; const l = daSemana(n); const reels = l.filter((p) => p.tipo === "reel"), cars = l.filter((p) => p.tipo === "carrossel"); return (i < 2 ? reels[i] : cars[0]) ?? null; };
  const f = sel > 0 && torre ? torre.semanas[sel - 1] : null;
  const pautasDoAndar = f ? daSemana(f.w) : [];
  const corDa = (k: number, fs: SemanaTorre) => (fs.s === 7 && fs.p ? (k < Math.min(2, fs.p[0]) || (k === 2 && fs.p[1] > 0) ? 4 : 7) : pecasDe(fs.x)[k]);
  const tx = f ? { 0: "Sem nada marcado. Comece por uma ideia.", 1: "Já tem ideias. Falta marcar os dias.", 2: "Planejada. Faltam roteiros e gravação.", 3: "Gravada. Falta publicar.", 4: `Em construção. ${pecasDe(f.x).filter((k) => k === 4).length} de 3 peças já estão no ar.`, 5: "Meta batida. Andar aceso.", 6: "Acima da meta. Ganhou terraço com jardim.", 7: "Meta não batida. Virou andar técnico." }[Math.min(f.s, 7)] : "";

  const meses = useMemo(() => {
    const grupos: Array<{ m: string; n: number }> = [];
    for (let w = 1; w <= 52; w++) {
      const m = MESES[new Date(inicioDaSemana(w).getTime() - 10_800_000).getUTCMonth()];
      if (grupos.at(-1)?.m === m) grupos[grupos.length - 1].n++; else grupos.push({ m, n: 1 });
    }
    return grupos;
  }, []);

  return (
    <div className="tv rt-cores">
      <div ref={palco} className="rt-cartao tv-palco">
        <canvas ref={cv} data-vidro-fonte="1" className="tv-canvas" aria-label="A torre: 52 semanas, um andar por semana" />
        {!torre && <div className="tv-carregando">{falhou ? <button type="button" className="rt-b" onClick={() => void carregar()}>Tentar de novo</button> : <Loader2 className="animate-spin text-[var(--muted-foreground)]" />}</div>}
        {topo && <div className="tv-topo">{topo}</div>}
        {torre && <section ref={missao} className="tv-missao" aria-live="polite">
          <p className="tv-k">{msK}</p>
          <h2>{msT}</h2>
          <p className="tv-d">{msD}</p>
          {n <= 52 && atual && <div className="tv-pecas2">{pecasDe(atual.x).map((e, i) => { const q = pecaPauta(i); return (
            <button key={i} type="button" className="tv-peca" title={q ? q.titulo : `${PART[i]}: ${ESTADOS[e][0]}`} onClick={() => (q ? onAbrirIdeia(q.id) : onAbrirPauta())}>
              <i className={`am s${e === 4 ? 5 : e}`} aria-hidden /><span>{PART[i]}</span><small>{e === 4 ? "no ar" : e === 3 ? "gravada" : e === 2 ? "na fila" : e === 1 ? "ideia" : "vazia"}</small>
            </button>); })}</div>}
          {n >= 1 && n <= 52 && resumo && <p className="tv-ano"><b>{n}º de 52 andares</b> · fundação de 3 semanas · sequência: <b>{pl(resumo.seq, "semana", "semanas")}</b> na meta{resumo.rec > resumo.seq ? ` (recorde ${resumo.rec})` : ""}</p>}
          {caixotes > 0 && <p className="tv-prox"><Truck size={14} aria-hidden />{pl(caixotes, "caixote", "caixotes")} no canteiro{dados.rodada?.entregue_em ? ` · rodada de ${dm(new Date(dados.rodada.entregue_em))}` : ""} · toque num caixote pra abrir</p>}
          {n <= 52 && destaque && !fechadaBateu && (
            <button type="button" className="rt-b p tv-gravar" onClick={onGravar}>
              {destaque.tipo === "reel" && destaque.status === "pronta" && <Play size={16} />}
              {destaque.tipo === "reel" ? (destaque.status === "gravada" ? "Postar o reel" : "Gravar agora") : destaque.tipo === "carrossel" ? "Abrir o carrossel" : "Abrir os stories"}
            </button>
          )}
        </section>}
        <div ref={timer} className="tv-timer" aria-live="off">
          <svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="7" /><circle cx="50" cy="50" r="44" fill="none" stroke="url(#tv-rosca)" strokeWidth="7" strokeLinecap="round" strokeDasharray={2 * Math.PI * 44} strokeDashoffset={2 * Math.PI * 44 * (1 - Math.min(1, Math.max(0, 1 - falta / (7 * 86_400_000))))} transform="rotate(-90 50 50)" /><defs><linearGradient id="tv-rosca" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#27a3ff" /><stop offset="1" stopColor="#6cbdff" /></linearGradient></defs></svg>
          <div className="tv-timer-m"><span>Próxima entrega</span><b>{relogio(Math.max(0, falta))}</b><small>segunda, 6h45</small></div>
          <button type="button" className="rt-b p" disabled={!dados.rodada || !(dados.reserva > 0)} title={dados.reserva > 0 ? undefined : "A reserva chega com a rodada de segunda"} onClick={onAdiantar}><Truck size={15} />{dados.reserva > 0 ? `Adiantar entrega (${dados.reserva})` : "Sem reserva até segunda"}</button>
        </div>
        <button ref={pino} type="button" className="tv-pino" onClick={() => onAbrirPauta()} title="Abrir a pauta">
          {destaque ? <>{destaque.tipo === "carrossel" ? "Preparando: " : "Gravando: "}<b>{destaque.titulo}</b></> : "Você, sem pauta na fila"}
        </button>
        {/* Celular: sino · ação principal · +, espelhados, acima da faixa das 52 semanas. */}
        {torre && <div ref={base} className="tv-base-m">
          {caixotes > 0
            ? <button type="button" className="tv-ent-m" onClick={() => { setFocoCanteiro(true); cena.current?.focoCanteiro?.(true); }}><Package size={14} aria-hidden /><span>{pl(caixotes, "caixote", "caixotes")} no canteiro</span><b>Ver</b></button>
            : <div className="tv-ent-m"><svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="12" /><circle cx="50" cy="50" r="40" fill="none" stroke="#4aa3ff" strokeWidth="12" strokeLinecap="round" strokeDasharray={2 * Math.PI * 40} strokeDashoffset={2 * Math.PI * 40 * (1 - Math.min(1, Math.max(0, 1 - falta / (7 * 86_400_000))))} transform="rotate(-90 50 50)" /></svg><span>Próxima entrega <b>{relogio(Math.max(0, falta))}</b></span>{dados.reserva > 0 && dados.rodada && <button type="button" onClick={onAdiantar}><Truck size={13} aria-hidden />Adiantar</button>}</div>}
          <div className="tv-base-l">
          {onAvisos ? <button type="button" className="rt-b tv-redondo" aria-label="Avisos no celular" onClick={onAvisos}><Bell size={18} /></button> : <span className="tv-redondo" aria-hidden />}
          {n <= 52 && destaque && !fechadaBateu
            ? <button type="button" className="rt-b p tv-base-acao" onClick={onGravar}>{destaque.tipo === "reel" && destaque.status === "pronta" && <Play size={16} />}{destaque.tipo === "reel" ? (destaque.status === "gravada" ? "Postar o reel" : "Gravar agora") : destaque.tipo === "carrossel" ? "Abrir o carrossel" : "Abrir a pauta"}</button>
            : <button type="button" className="rt-b tv-base-acao" onClick={onAbrirPauta}>Ver as pautas</button>}
          {onNova ? <button type="button" className="rt-b tv-redondo" aria-label="Nova pauta" onClick={onNova}><Plus size={19} /></button> : <span className="tv-redondo" aria-hidden />}
          </div>
        </div>}
        <div className="tv-botoes">
          <button type="button" className="rt-b tv-info" aria-pressed={legenda} aria-label="Legenda" title="Legenda" onClick={() => { setLegenda((v) => !v); setSel(0); }}><Info size={17} /></button>
          <button type="button" className="rt-b tv-info" aria-pressed={focoCanteiro} aria-label="Ver o canteiro" title="Girar até o canteiro" onClick={() => { const v = !focoCanteiro; setFocoCanteiro(v); if (v && perto) { setPerto(false); cena.current?.zoom(false); } cena.current?.focoCanteiro?.(v); }}><Package size={17} /></button>
          <button type="button" className="rt-b" onClick={() => { const v = !perto; setPerto(v); if (v && focoCanteiro) { setFocoCanteiro(false); cena.current?.focoCanteiro?.(false); } cena.current?.zoom(v); }}>{perto ? "Ver tudo" : "Aproximar"}</button>
        </div>
        {legenda && (
          <div className="rt-cartao tv-leg" role="group" aria-label="Legenda da torre">
            {ESTADOS.slice(1).map(([nome, desc], i) => (
              <button key={nome} type="button" aria-pressed={foco === i + 1} onClick={() => setFoco((v) => (v === i + 1 ? -1 : i + 1))}>
                <i className={`am s${i + 1}`} /><span>{nome}<small>{desc}</small></span><b>{conta[i + 1] ?? 0}</b>
              </button>
            ))}
          </div>
        )}
        {f && (
          <div className="rt-cartao tv-andar" role="dialog" aria-label={`${f.w}º andar`}>
            <p className="tv-k">{f.w}º andar, de {dm(inicioDaSemana(f.w))} a {dm(fimDa(f.w))}</p>
            <h3>{f.w === n ? "Semana em curso" : f.s === 4 ? "No ar" : ESTADOS[Math.min(f.s, 7)][0]}</h3>
            <div className="tv-pecas" aria-hidden>{PART.map((_, i) => { const e = corDa(i, f); return <i key={i} className={`am s${e === 4 ? 5 : e}`} title={`${PART[i]}: ${ESTADOS[e][0]}`} />; })}</div>
            <p className="rt-suave">{tx}</p>
            {f.p && <p className="rt-suave tv-k">{pl(f.p[0], "reel", "reels")} e {pl(f.p[1], "carrossel", "carrosséis")}</p>}
            {pautasDoAndar.length > 0 && <ul className="tv-andar-l">{pautasDoAndar.slice(0, 4).map((p) => <li key={p.id}><button type="button" onClick={() => onAbrirIdeia(p.id)}><i className={`sm-ic ${p.tipo}`}>{p.tipo === "reel" ? "R" : "C"}</i><span>{p.titulo}</span><small>{p.status === "publicada" ? "no ar" : p.status === "gravada" ? "gravada" : "na fila"}</small></button></li>)}</ul>}
            {f.w === Math.max(n, 1) && n <= 52 && (
              <div className="tv-vida">
                <p><b>{pl(torre?.comentarios ?? 0, "comentário", "comentários")}</b><span>{n === 0 ? "A praça enche quando os posts começam" : "Cada comentário da semana traz uma pessoa pra praça"}</span></p>
                <p><b>{atual?.x.some((k) => k === 2 || k === 3) ? "Obra andando" : n === 0 ? "A equipe chega na segunda" : "Obra parada"}</b><span>{atual?.x.some((k) => k === 2 || k === 3) ? "Tem post pronto ou planejado" : n === 0 ? "A fundação está feita" : "Marque um post e a equipe volta"}</span></p>
              </div>
            )}
            <button type="button" className="rt-b tv-fecha" onClick={() => setSel(0)}>Fechar</button>
          </div>
        )}
      </div>
      {torre && <div className="rt-cartao tv-faixa" aria-label="As 52 semanas da torre">
        <div className="tv-fx">
          {torre.semanas.map((s) => (
            <button key={s.w} type="button" aria-pressed={s.w === sel} data-atual={s.w === n || undefined} aria-label={`Semana ${s.w}: ${ESTADOS[Math.min(s.s, 7)][0]}`} title={`${s.w}º andar · ${dm(inicioDaSemana(s.w))}: ${ESTADOS[Math.min(s.s, 7)][0]}${s.p ? ` · ${pl(s.p[0], "reel", "reels")} e ${pl(s.p[1], "carrossel", "carrosséis")}` : s.w === n ? ` · ${pecasDe(s.x).filter((k) => k === 4).length} de 3 no ar` : ""}`} onClick={() => { setSel(s.w); setLegenda(false); }}>
              <i className={`s${Math.min(s.s, 7)}`} />
            </button>
          ))}
        </div>
        <div className="tv-meses" aria-hidden>{meses.map((m, i) => <span key={i} style={{ flexGrow: m.n }}>{m.n > 1 ? m.m : ""}</span>)}</div>
        <div className="tv-fx-leg" aria-hidden><span><i className="s5" />meta</span><span><i className="s6" />terraço</span><span><i className="s4" />em curso</span><span><i className="s7" />perdida</span><span><i className="s0" />por vir</span></div>
      </div>}
    </div>
  );
}
