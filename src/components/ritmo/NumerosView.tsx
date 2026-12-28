"use client";

// A aba Números: o que os últimos 84 dias de conteúdo renderam, comparado com os 84 anteriores, do post ao lead.
// Mesma linguagem visual do Início: cartões de vidro, azul em gradiente, contadores e barras.
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Loader2 } from "lucide-react";
import type { Pauta } from "@/lib/ritmo/regras";
import { Barra, Cartao, Contador, Rotulo, SUAVE, Titulo } from "@/components/inicio/base";
import { desenharFluxo } from "@/components/inicio/Graficos";
import "@/components/inicio/inicio.css";
import { LeituraView } from "./LeituraView";
import type { Leitura } from "@/lib/ritmo/leitura";
import "./numeros.css";

type Post = { t: string; tipo: "reel" | "carrossel" | "foto"; curtidas: number; comentarios: number; views: number; legenda: string | null; link: string | null };
type Leads = { contatos: number; vendas: number };
type Dados = { desde: string; antes?: string; conectado: boolean; posts: Post[]; leads: Leads & { antes?: Leads }; leitura?: Leitura };
type P = Post & { d: Date; total: number; pauta: Pauta | null };

const NOME = { reel: "Reel", carrossel: "Carrossel", foto: "Foto" } as const;
const COR = { reel: "var(--ini-coluna-hoje)", carrossel: "linear-gradient(0deg, var(--ini-verde-a), var(--ini-verde-b))", foto: "linear-gradient(0deg, #a86f12, #f5bd55)" } as const;
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const FUSO = { timeZone: "America/Fortaleza" } as const;
const dm = (d: Date) => `${d.toLocaleDateString("pt-BR", { ...FUSO, day: "numeric" })} de ${MES[Number(d.toLocaleDateString("en-US", { ...FUSO, month: "numeric" })) - 1]}`;
const F = (x: number) => x.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const K = (x: number) => (x >= 10_000 ? `${F(Math.round(x / 100) / 10)} mil` : F(x));
const pl = (x: number, a: string, b: string) => `${F(x)} ${x === 1 ? a : b}`;
const diaSem = (d: Date) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(d.toLocaleDateString("en-US", { ...FUSO, weekday: "short" }));
const horaDe = (d: Date) => Number(d.toLocaleTimeString("en-US", { ...FUSO, hour: "2-digit", hour12: false }).slice(0, 2)) % 24;
const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const FAIXAS: Array<[string, number, number]> = [["Manhã · 6–12h", 6, 12], ["Almoço · 12–15h", 12, 15], ["Tarde · 15–19h", 15, 19], ["Noite · 19–24h", 19, 24]];

function Delta({ a, b, inverso }: { a: number; b: number; inverso?: boolean }) {
  if (!b) return <span className="nm-delta neutro">sem base anterior</span>;
  const v = (a - b) / b, bom = inverso ? v <= 0 : v >= 0;
  if (Math.abs(v) < 0.005) return <span className="nm-delta neutro">igual ao período anterior</span>;
  return <span className="nm-delta" style={{ color: bom ? "var(--ini-ganho)" : "var(--ini-atraso)" }}>{v > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{F(Math.abs(v) * 100)}% vs. 84 dias antes</span>;
}
function Faisca({ v }: { v: number[] }) {
  const mx = Math.max(1, ...v), w = 84, h = 26, n = v.length;
  const pts = v.map((x, i) => `${(i / Math.max(1, n - 1)) * w},${h - (x / mx) * (h - 3) - 1.5}`).join(" ");
  return <svg className="nm-faisca" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden><polyline points={pts} fill="none" stroke="#27a3ff" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

export function NumerosView({ pautas, irPara }: { pautas: Pauta[]; irPara?: (t: "pautas" | "torre") => void }) {
  const id = useId().replace(/:/g, "");
  const parado = useReducedMotion();
  const [dados, setDados] = useState<Dados | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [ps, setPs] = useState(-1);
  const [metrica, setMetrica] = useState<"total" | "views">("total");

  const carregar = useCallback(async () => {
    setFalhou(false);
    try { const r = await fetch("/api/ritmo/numeros"); if (!r.ok) throw new Error(); setDados((await r.json()) as Dados); }
    catch { setFalhou(true); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const calc = useMemo(() => {
    if (!dados) return null;
    const desde = new Date(dados.desde), agora = new Date();
    const porLink = new Map(pautas.filter((p) => p.ig_permalink).map((p) => [p.ig_permalink as string, p]));
    const T: P[] = dados.posts.map((p) => ({ ...p, d: new Date(p.t), total: p.curtidas + p.comentarios, pauta: p.link ? porLink.get(p.link) ?? null : null }));
    const D = T.filter((x) => x.d >= desde), A = T.filter((x) => x.d < desde);
    const r = D.filter((x) => x.tipo === "reel"), c = D.filter((x) => x.tipo === "carrossel");
    const rA = A.filter((x) => x.tipo === "reel"), cA = A.filter((x) => x.tipo === "carrossel");
    const soma = (a: P[], k: "total" | "views" | "curtidas" | "comentarios") => a.reduce((s, x) => s + x[k], 0);
    const med = (a: P[], k: "total" | "views" = "total") => (a.length ? soma(a, k) / a.length : 0);
    const f = new Date(agora.toLocaleString("en-US", FUSO));
    const segLocal = new Date(f.getFullYear(), f.getMonth(), f.getDate() - ((f.getDay() + 6) % 7));
    const dif = agora.getTime() - f.getTime();
    const seg0 = new Date(segLocal.getTime() + dif - 11 * 7 * 86_400_000);
    const W = Array.from({ length: 12 }, (_, i) => { const a = new Date(seg0.getTime() + i * 7 * 86_400_000), b = new Date(a.getTime() + 7 * 86_400_000); return { a, l: T.filter((x) => x.d >= a && x.d < b), atual: i === 11 }; });
    const ds = DIAS.map((nome, i) => { const l = D.filter((x) => diaSem(x.d) === i); return { nome, q: l.length, m: med(l) }; });
    const fx = FAIXAS.map(([nome, a, b]) => { const l = D.filter((x) => { const h = horaDe(x.d); return h >= a && h < b; }); return { nome, q: l.length, m: med(l) }; });
    const top = [...D].sort((a, b) => b[metrica] - a[metrica]).slice(0, 3);
    const comPauta = D.filter((x) => x.pauta), semPauta = D.filter((x) => !x.pauta && x.tipo !== "foto");
    const mx = Math.max(1, ...D.map((x) => x[metrica]));
    return { D, A, r, c, rA, cA, soma, med, W, ds, fx, top, comPauta, semPauta, mx };
  }, [dados, pautas, metrica]);

  useEffect(() => { if (calc && ps < 0) setPs(calc.D.length - 1); }, [calc, ps]);

  if (!dados || !calc) return <div className="grid min-h-[40vh] place-items-center">{falhou ? <button type="button" className="rt-b" onClick={() => void carregar()}>Tentar de novo</button> : <Loader2 className="animate-spin text-[var(--muted-foreground)]" />}</div>;
  if (!dados.conectado) return <div className="rt-cores"><div className="rt-cartao p-6"><b>Sem conta do Instagram escolhida.</b><p className="rt-suave" style={{ marginTop: 4 }}>Abra os Avisos da Obra Digital e escolha a conta: os números passam a valer na hora.</p></div></div>;

  const { D, A, r, c, rA, cA, soma, med, W, ds, fx, top, comPauta, semPauta, mx } = calc;
  const p = ps >= 0 ? D[ps] : null;
  const views = soma(r, "views"), viewsA = soma(rA, "views");
  const inter = soma(D, "total"), interA = soma(A, "total");
  const leads = dados.leads, leadsA = dados.leads.antes;
  const semanal = (k: "total" | "views" | "n") => W.map((w) => (k === "n" ? w.l.length : soma(w.l, k)));
  const melhores = [...ds].filter((x) => x.q >= 2).sort((a, b) => b.m - a.m).slice(0, 2).map((x) => x.nome);
  const proxima = pautas.filter((q) => (q.status === "pronta" || q.status === "gravada") && q.publicar_em).sort((a, b) => (a.publicar_em ?? "").localeCompare(b.publicar_em ?? ""))[0];
  const diaProx = proxima?.publicar_em ? DIAS[diaSem(new Date(proxima.publicar_em))] : null;
  const funil = [
    { n: "Posts", v: D.length, s: `${r.length} reels · ${c.length} carrosséis` },
    { n: "Views", v: views, s: "só reels contam" },
    { n: "Interações", v: inter, s: `${F(soma(D, "curtidas"))} curtidas` },
    { n: "Comentários", v: soma(D, "comentarios"), s: `${F(D.length ? soma(D, "comentarios") / D.length : 0)} por post` },
    { n: "Leads", v: leads.contatos, s: "do Instagram, no CRM" },
    { n: "Vendas", v: leads.vendas, s: leads.contatos ? `${F((leads.vendas / leads.contatos) * 100)}% dos leads` : "—" },
  ];
  const { fluxo, fim } = desenharFluxo(funil.map((e) => e.v));
  const LARG = funil.length * 100;
  const Y = [1, 0.75, 0.5, 0.25];
  const dx = Math.max(1, ...ds.map((y) => y.m)), fxMax = Math.max(1, ...fx.map((y) => y.m));
  const tom = (a: number, b: number) => (!b || Math.abs((a - b) / b) < 0.005 ? "neutro" : a >= b ? "ok" : "mal");
  const kpi = (ordem: number, rotulo: string, valor: number, serie: number[] | null, delta: [number, number], sub: string, fmt?: (v: number) => string) => (
    <Cartao ordem={ordem} rotulo={rotulo} className={`nm-kpi tom-${tom(delta[0], delta[1])} p-5`}>
      <Rotulo>{rotulo}</Rotulo>
      <p className="nm-g"><Contador valor={valor} atraso={0.15 + ordem * 0.05} formatar={fmt} />{serie && <Faisca v={serie} />}</p>
      <Delta a={delta[0]} b={delta[1]} />
      <p className="nm-sub">{sub}</p>
    </Cartao>
  );

  return (
    <div className="nm inicio rt-cores">
      {dados?.leitura && <LeituraView leitura={dados.leitura} irPara={irPara} />}
      {dados?.leitura && (dados.leitura.semana || dados.leitura.achados.length > 0) && <p className="lt-sep nm-c12">Os números dos últimos 84 dias</p>}
      {kpi(0, "Posts em 84 dias", D.length, semanal("n"), [D.length, A.length], `${pl(r.length, "reel", "reels")}, ${pl(c.length, "carrossel", "carrosséis")}${D.length - r.length - c.length ? `, ${pl(D.length - r.length - c.length, "foto", "fotos")}` : ""}`)}
      {kpi(1, "Curtidas e comentários", inter, semanal("total"), [inter, interA], `${F(med(D))} por post · antes ${F(med(A))}`)}
      {kpi(2, "Média por reel", med(r), null, [med(r), med(rA)], med(c) > 0 ? `${F(med(r) / med(c))}× o carrossel (${F(med(c))})${cA.length ? ` · antes ${F(med(cA))}` : ""}` : "curtidas mais comentários", (v) => F(Math.round(v * 10) / 10))}
      {kpi(3, "Views de reels", views, semanal("views"), [views, viewsA], r.length ? `${K(views / r.length)} por reel` : "—", (v) => K(Math.round(v)))}

      <Cartao ordem={4} rotulo="Do post ao lead" className="nm-c12 ini-luz-azul p-5">
        <div className="nm-lin"><Titulo>Do post ao lead</Titulo><Rotulo>84 dias · leads são os contatos do CRM com origem no Instagram</Rotulo></div>
        <div className="nm-etapas">{funil.map((e, i) => <div key={e.n} className="min-w-0"><p className="nm-et-v"><Contador valor={e.v} atraso={0.3 + i * 0.08} formatar={(v) => K(Math.round(v))} /></p><p className="nm-et-n">{e.n}</p><p className="nm-et-s">{e.s}</p></div>)}</div>
        <svg viewBox={`0 0 ${LARG} 56`} preserveAspectRatio="none" className="nm-fluxo" role="img" aria-label={funil.map((e) => `${e.n}: ${e.v}`).join("; ")}>
          <defs>
            <linearGradient id={`${id}-f`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={LARG} y2="0"><stop offset="0%" stopColor="var(--ini-fluxo-a)" /><stop offset="38%" stopColor="#27a3ff" /><stop offset="100%" stopColor="#27a3ff" /></linearGradient>
            <clipPath id={`${id}-c`}><motion.rect x="0" y="0" height={56} initial={parado ? false : { width: 0 }} animate={{ width: LARG }} transition={{ duration: 1.1, delay: 0.3, ease: SUAVE }} /></clipPath>
          </defs>
          <line x1={fim} x2={LARG} y1={28} y2={28} stroke="var(--ini-texto-2)" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
          {fluxo && <path d={fluxo} fill={`url(#${id}-f)`} clipPath={`url(#${id}-c)`} />}
        </svg>
        <div className="nm-leads">
          <div className={`tom-${tom(leads.contatos, leadsA?.contatos ?? 0)}`}><p className="nm-g"><Contador valor={leads.contatos} atraso={0.5} /></p><Rotulo>{leads.contatos === 1 ? "lead do Instagram" : "leads do Instagram"}</Rotulo><Delta a={leads.contatos} b={leadsA?.contatos ?? 0} /></div>
          <div className={`tom-${tom(leads.vendas, leadsA?.vendas ?? 0)}`}><p className="nm-g"><Contador valor={leads.vendas} atraso={0.55} /></p><Rotulo>{leads.vendas === 1 ? "venda" : "vendas"}</Rotulo><Delta a={leads.vendas} b={leadsA?.vendas ?? 0} /></div>
          <div><p className="nm-g">{D.length && leads.contatos ? F(D.length / leads.contatos) : "—"}</p><Rotulo>posts por lead</Rotulo><span className="nm-delta" style={{ color: "var(--ini-texto-2)" }}>{leads.contatos ? "quanto menor, melhor" : "nenhum lead no período"}</span></div>
        </div>
      </Cartao>

      <Cartao ordem={5} rotulo="Cada post" className="nm-c12 p-5">
        <div className="nm-lin">
          <Titulo>Cada post, do mais antigo ao mais novo</Titulo>
          <div className="nm-ky">
            <span className="nm-tg" role="group" aria-label="Métrica"><button type="button" aria-pressed={metrica === "total"} onClick={() => setMetrica("total")}>Interações</button><button type="button" aria-pressed={metrica === "views"} onClick={() => setMetrica("views")}>Views</button></span>
            <span><i style={{ background: COR.reel }} />Reel</span><span><i style={{ background: COR.carrossel }} />Carrossel</span><span><i style={{ background: COR.foto }} />Foto</span>
          </div>
        </div>
        <div className="nm-grf">
          <div className="nm-eixo" aria-hidden>{Y.map((y) => <span key={y} style={{ bottom: `${y * 100}%` }}>{K(Math.round(mx * y))}</span>)}</div>
          <div className="nm-colunas">
            {Y.map((y) => <i key={y} className="nm-grade" style={{ bottom: `${y * 100}%` }} aria-hidden />)}
            {D.map((x, i) => (
              <button key={i} type="button" data-on={i === ps || undefined} data-top={top.includes(x) || undefined} aria-label={`${NOME[x.tipo]} de ${dm(x.d)}: ${x[metrica]}`} onClick={() => setPs(i)}>
                <motion.i style={{ height: `${Math.max(3, (x[metrica] / mx) * 100)}%`, background: COR[x.tipo], opacity: ps < 0 || i === ps || top.includes(x) ? 1 : 0.72 }} initial={parado ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.7, delay: 0.2 + i * 0.015, ease: SUAVE }} />
              </button>
            ))}
          </div>
        </div>
        {p && <p className="nm-det" aria-live="polite"><b>{NOME[p.tipo]} de {dm(p.d)}</b>{p.pauta && <span className="nm-tag">pauta da Obra Digital</span>}<span>{pl(p.curtidas, "curtida", "curtidas")}, {pl(p.comentarios, "comentário", "comentários")}{p.tipo === "reel" && p.views ? `, ${F(p.views)} views` : ""}</span>{p.legenda && <span className="nm-leg">“{p.legenda.split("\n")[0].slice(0, 80)}”</span>}{p.link && <a href={p.link} target="_blank" rel="noopener noreferrer">Abrir post</a>}</p>}
        <div className="nm-top">
          <Rotulo>Os 3 que mais renderam em {metrica === "total" ? "interações" : "views"}</Rotulo>
          {top.map((x, i) => <button key={i} type="button" className="nm-top-i" onClick={() => setPs(D.indexOf(x))}><i style={{ background: COR[x.tipo] }}>{i + 1}</i><span><b>{(x.pauta?.titulo ?? x.legenda ?? `${NOME[x.tipo]} de ${dm(x.d)}`).split("\n")[0].slice(0, 70)}</b><small>{NOME[x.tipo]} · {dm(x.d)} · {F(x.total)} interações{x.views ? ` · ${K(x.views)} views` : ""}{x.pauta ? " · pauta" : ""}</small></span></button>)}
        </div>
      </Cartao>

      <Cartao ordem={6} rotulo="Semanas e meta" className="nm-c6 p-5">
        <Titulo>Semanas e meta</Titulo>
        <Rotulo>Meta: 2 reels e 1 carrossel. As datas acesas bateram; a última é a semana em curso.</Rotulo>
        <div className="nm-sem">{W.map((w, i) => { const re = w.l.filter((x) => x.tipo === "reel").length, ca = w.l.filter((x) => x.tipo === "carrossel").length, ok = re > 1 && ca > 0; return <div key={i} className={`${ok ? "ok" : ""}${w.atual ? " atual" : ""}`} title={`${pl(re, "reel", "reels")} e ${pl(ca, "carrossel", "carrosséis")}`}><div>{w.l.map((x, j) => <motion.i key={j} style={{ background: COR[x.tipo] }} initial={parado ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, delay: 0.25 + i * 0.04 + j * 0.03, ease: SUAVE }} />)}</div><span>{w.a.toLocaleDateString("pt-BR", { ...FUSO, day: "numeric" })}<br />{MES[Number(w.a.toLocaleDateString("en-US", { ...FUSO, month: "numeric" })) - 1]}</span></div>; })}</div>
        <p className="nm-sub" style={{ marginTop: 10 }}>{W.filter((w) => w.l.filter((x) => x.tipo === "reel").length > 1 && w.l.some((x) => x.tipo === "carrossel")).length} de 12 semanas na meta · {r.length} reels para {c.length} carrosséis no período{c.length && r.length / c.length > 2.5 ? " — reel demais em relação a carrossel" : ""}.</p>
      </Cartao>

      <Cartao ordem={7} rotulo="Quando rende mais" className="nm-c6 p-5">
        <Titulo>Quando rende mais</Titulo>
        <Rotulo>Curtidas mais comentários por post. Dia com poucos posts é pista, não regra.</Rotulo>
        <div className="nm-barras">{ds.map((x, i) => <div key={x.nome}><span>{x.nome.slice(0, 3)} <em>({x.q})</em></span><Barra fracao={x.m / dx} atraso={0.2 + i * 0.05} altura={10} trilho /><b>{F(x.m)}</b></div>)}</div>
        <div className="nm-barras nm-barras2">{fx.map((x, i) => <div key={x.nome}><span>{x.nome} <em>({x.q})</em></span><Barra fracao={x.m / fxMax} atraso={0.5 + i * 0.05} altura={10} trilho /><b>{F(x.m)}</b></div>)}</div>
        {melhores.length > 0 && <p className="nm-dica">{melhores.length === 2 ? `Seus melhores dias: ${melhores[0]} e ${melhores[1]}.` : `Seu melhor dia: ${melhores[0]}.`}{diaProx ? ` A próxima da fila está marcada para ${diaProx}${melhores.includes(diaProx) ? " — bom dia." : "."}` : ""}</p>}
      </Cartao>

      <Cartao ordem={8} rotulo="Pautas × avulsos" className="nm-c12 p-5">
        <Titulo>Pautas da Obra Digital × posts avulsos</Titulo>
        <Rotulo>Média de curtidas mais comentários por post, nos 84 dias. Um post vira pauta quando foi publicado a partir de uma carta da fila.</Rotulo>
        <div className="nm-vs">
          <div><p className="nm-g">{comPauta.length ? F(med(comPauta)) : "—"}</p><Rotulo>{pl(comPauta.length, "post com pauta", "posts com pauta")}</Rotulo><Barra fracao={comPauta.length ? med(comPauta) / Math.max(1, med(comPauta), med(semPauta)) : 0} atraso={0.3} altura={10} trilho /></div>
          <div><p className="nm-g">{semPauta.length ? F(med(semPauta)) : "—"}</p><Rotulo>{pl(semPauta.length, "post avulso", "posts avulsos")}</Rotulo><Barra fracao={semPauta.length ? med(semPauta) / Math.max(1, med(comPauta), med(semPauta)) : 0} atraso={0.35} altura={10} trilho fundo="var(--ini-coluna)" /></div>
        </div>
        {comPauta.length < 3 && <p className="nm-sub">Ainda são poucas pautas publicadas pra comparar. A partir de 3, a leitura começa a valer.</p>}
      </Cartao>
    </div>
  );
}
